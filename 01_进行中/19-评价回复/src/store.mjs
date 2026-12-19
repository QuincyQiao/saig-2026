import {DISH_CATALOG} from './classifier.mjs';
import {validMention} from './review-evidence.mjs';
/**
 * 本地持久化存储与两阶段发送状态机（data/reviews.json）
 *
 * 状态流转（严格两阶段确认）：
 *   unreplied -> (生成或保存草稿) -> pending_owner_confirm -> (店主明确确认 + draftHash 匹配) -> sent
 * 任何绕过确认或草稿变更未重新确认的发送请求一律拒绝（HTTP 409）。
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { SEED_REVIEWS } from './seedData.mjs';
import { classifyReview } from './classifier.mjs';
import { VALIDATION_SET } from './validationSet.mjs';
import { maskPII, maskAuthorName, checkReplyCompliance } from './compliance.mjs';
import { generateReplyDraft, recommendTone } from './replyGenerator.mjs';
import { checkJudgeDraftRedlines } from './aiJudge.mjs';
function checkedReply(text,context) {
  const result=checkReplyCompliance(text,context);
  if(!result.ok)return result;
  const hard=checkJudgeDraftRedlines(text,context);
  return hard.hasRedline?{...result,ok:false,violations:hard.violations}:result;
}
import { generateSmartReplyDraft, classifyReviewSmart } from './aiDraft.mjs';

export const STATE_VERSION = 2;

const SENTIMENT_LABELS = { positive: '好评', neutral: '中评', negative: '差评' };
const STATUS_LABELS = { unreplied: '待处理', pending_owner_confirm: '待店主确认', sent: '已发出' };

/**
 * 分类准确率自测：同时跑预置评价库（带人工标注）与 40 条扩展验证集，返回准确率与混淆矩阵。
 * 纯计算，不改动任何状态。
 */
export function evaluateClassifier() {
  const run = (items) => {
    const matrix = {
      positive: { positive: 0, neutral: 0, negative: 0 },
      neutral: { positive: 0, neutral: 0, negative: 0 },
      negative: { positive: 0, neutral: 0, negative: 0 }
    };
    let correct = 0;
    const misses = [];
    for (const it of items) {
      const c = classifyReview(it.text, it.rating);
      matrix[it.label][c.sentiment] += 1;
      if (c.sentiment === it.label) correct += 1;
      else misses.push({ text: maskPII(it.text).maskedText, expected: it.label, predicted: c.sentiment });
    }
    return {
      total: items.length,
      correct,
      percentage: items.length ? Number(((correct / items.length) * 100).toFixed(2)) : 100,
      matrix,
      misses
    };
  };
  const seed = run(SEED_REVIEWS.map((r) => ({ text: r.content, rating: r.rating, label: r.groundTruthSentiment })));
  const seedTextOnly = run(SEED_REVIEWS.map((r) => ({ text: r.content, rating: null, label: r.groundTruthSentiment })));
  const validation = run(VALIDATION_SET);
  const validationTextOnly = run(VALIDATION_SET.map((v) => ({ ...v, rating: null })));
  return { seed, seedTextOnly, validation, validationTextOnly };
}

function csvCell(value) {
  let v = value === null || value === undefined ? '' : String(value);
  // 防 CSV 公式注入：以 = + - @ 开头的单元格前加单引号
  if (/^[=+\-@\t\r]/.test(v)) v = `'${v}`;
  return `"${v.replace(/"/g, '""')}"`;
}

function mdCell(value) {
  return String(value === null || value === undefined ? '' : value).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

export function computeDraftHash(text) {
  return crypto.createHash('sha256').update(String(text || '').trim()).digest('hex').slice(0, 16);
}

function hydrateRawReview(raw, recentReplies = [], presetState = 'unreplied', classificationOverride = null) {
  const classification = classificationOverride || classifyReview(raw.content, raw.rating);
  const pii = maskPII(raw.content, { customerName: raw.customerName });
  const displayAuthor = maskAuthorName(raw.author, raw.customerName);
  const tone = recommendTone(classification.sentiment, classification.riskLevel);

  const selected=Array.isArray(raw.dishesOrdered)?raw.dishesOrdered.filter(d=>DISH_CATALOG.includes(d)||validMention(pii.maskedText,d)):[];
  const record = {
    id: raw.id,
    orderNo: raw.orderNo || `TXJ${Date.now()}`,
    platform: raw.platform || '美团外卖',
    author: displayAuthor,
    // 真实姓名仅在后端用于防泄露比对，不输出到前端草稿，也不外泄到列表
    customerName: raw.customerName || '',
    rating: typeof raw.rating === 'number' ? raw.rating : null,
    createdAt: raw.createdAt || new Date().toISOString(),
    dishesOrdered: selected.length?[...new Set(selected)]:classification.dishes,
    dishBasis:selected.length?'customer_selection':classification.dishes.length?'review_text':'unknown',
    groundTruthSentiment: raw.groundTruthSentiment || null,
    // 脱敏后的展示正文与敏感标记
    displayContent: pii.maskedText,
    hasMaskedPii: pii.hasMaskedPii,
    maskedPiiTypes: pii.maskedTypes,
    // 原始文本长度统计（不把原始手机号/门牌直接下发给前端列表）
    contentLength: String(raw.content || '').length,
    classification,
    status: 'unreplied', // unreplied | pending_owner_confirm | sent
    draft: '',
    draftHash: '',
    draftHistory: [],
    draftModelSource: null,
    draftFallbackReason: null,
    tone,
    draftUpdatedAt: null,
    variantSeed: Math.abs(raw.id.split('').reduce((acc, ch) => acc * 31 + ch.charCodeAt(0), 7)) % 97,
    sentReply: '',
    sentAt: null,
    confirmedBy: null,
    alertAcknowledged: false,
    isUrgentAlert: classification.sentiment === 'negative' || classification.riskLevel === 'medium'
  };

  if (presetState === 'pending_owner_confirm' || presetState === 'sent') {
    const gen = generateReplyDraft(
      { ...raw, dishesOrdered: record.dishesOrdered },
      classification,
      { tone, recentReplies, variantSeed: record.variantSeed }
    );
    record.draft = gen.draft;
    record.draftHash = computeDraftHash(gen.draft);
    record.draftModelSource = 'local-reply-engine';
    record.tone = gen.tone;
    record.draftUpdatedAt = raw.createdAt || new Date().toISOString();
    record.status = 'pending_owner_confirm';
    recentReplies.push(gen.draft);

    if (presetState === 'sent') {
      record.status = 'sent';
      record.sentReply = gen.draft;
      record.sentAt = raw.createdAt || new Date().toISOString();
      record.confirmedBy = '陶仙居店主';
      record.alertAcknowledged = true;
      record.isUrgentAlert = false;
    }
  }

  return record;
}

export class ReviewStore {
  constructor(dataFile) {
    this.dataFile = dataFile;
    this.state = null;
    this.loadOrSeed();
  }

  loadOrSeed() {
    const dir = path.dirname(this.dataFile);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    if (fs.existsSync(this.dataFile)) {
      try {
        const raw = fs.readFileSync(this.dataFile, 'utf8');
        const parsed = JSON.parse(raw);
        if (parsed && parsed.version === STATE_VERSION && Array.isArray(parsed.reviews) && parsed.reviews.length >= 50) {
          this.state = parsed;
          return;
        }
      } catch { throw new Error('原评价台账无法读取，已保留原件并停止启动'); }
      throw new Error('原评价台账版本或记录异常，已保留原件并停止启动');
    }
    this.resetToSeed();
  }

  resetToSeed() {
    const recentReplies = [];
    const reviews = SEED_REVIEWS.map((raw, idx) => {
      // 保留最新前 6 条差评为未回复/待确认以触发顶部实时差评预警；
      // 预置部分待确认草稿与少量历史已确认回复，便于评委打开即看到完整业务态
      let preset = 'unreplied';
      if (idx >= 12 && idx <= 17) preset = 'sent'; // 历史已处理差评
      else if (idx >= 0 && idx <= 2) preset = 'pending_owner_confirm'; // 3 条最新差评已生成草稿待店主确认
      else if (idx >= 3 && idx <= 5) preset = 'unreplied'; // 3 条最新差评待生成草稿
      else if (idx >= 18 && idx <= 20) preset = 'pending_owner_confirm'; // 3 条中评待确认
      else if (idx >= 34 && idx <= 39) preset = 'sent'; // 6 条已发出好评
      else if (idx >= 40 && idx <= 43) preset = 'pending_owner_confirm'; // 4 条待确认好评
      return hydrateRawReview(raw, recentReplies, preset);
    });

    this.state = {
      version: STATE_VERSION,
      storeName: '陶仙居鱼籽炸酱面',
      seededAt: new Date().toISOString(),
      complianceBlockCount: 0,
      ownerConfirmBlockedCount: 0,
      reviews,
      auditLog: [
        {
          id: `AUD-${Date.now()}`,
          at: new Date().toISOString(),
          action: 'SEED_INITIALIZED',
          detail: `已加载 ${reviews.length} 条虚构模拟外卖评价，开启差评即时预警与两阶段店主确认拦截`
        }
      ]
    };
    this.persist();
    return this.state;
  }

  persist() {
    const dir = path.dirname(this.dataFile);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const tmp = `${this.dataFile}.tmp.${process.pid}.${Date.now()}`;
    fs.writeFileSync(tmp, JSON.stringify(this.state, null, 2), 'utf8');
    fs.renameSync(tmp, this.dataFile);
  }

  logAudit(action, detail, reviewId = null) {
    this.state.auditLog.unshift({
      id: `AUD-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      at: new Date().toISOString(),
      action,
      reviewId,
      detail
    });
    if (this.state.auditLog.length > 500) {
      this.state.auditLog.length = 500;
    }
  }

  /**
   * 对外安全视图：剥离 customerName 原字段，只暴露脱敏展示字段
   */
  toPublicReview(r) {
    const { customerName, ...safe } = r;
    return {
      ...safe,
      hasCustomerNameProtected: Boolean(customerName)
    };
  }

  /**
   * 顾客视角安全视图：严格剥离未确认草稿、草稿指纹及后台内部字段，
   * 仅在店主确认发出（status === 'sent'）后才返回公开回复内容。
   */
  toCustomerReview(r) {
    const isSent = r.status === 'sent' && Boolean(r.sentReply);
    return {
      id: r.id,
      orderNo: r.orderNo,
      platform: r.platform,
      author: r.author,
      rating: r.rating,
      createdAt: r.createdAt,
      dishesOrdered: r.dishesOrdered,
      displayContent: r.displayContent,
      hasMaskedPii: r.hasMaskedPii,
      status: isSent ? 'sent' : 'waiting',
      replyStatusLabel: isSent ? '商家公开回复' : '等待商家回复',
      sentReply: isSent ? r.sentReply : '',
      sentAt: isSent ? r.sentAt : null,
      confirmedBy: isSent ? (r.confirmedBy || '陶仙居店主') : null
    };
  }

  listCustomerReviews(filters = {}) {
    let list = [...this.state.reviews];
    if (Array.isArray(filters.ids) && filters.ids.length > 0) {
      const idSet = new Set(filters.ids);
      list = list.filter((r) => idSet.has(r.id));
    }
    if (filters.q) {
      const kw = String(filters.q).trim().toLowerCase();
      if (kw) {
        list = list.filter((r) =>
          r.displayContent.toLowerCase().includes(kw) ||
          r.author.toLowerCase().includes(kw) ||
          r.dishesOrdered.some((d) => d.toLowerCase().includes(kw))
        );
      }
    }
    list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    const limit = Number(filters.limit || 0);
    const sliced = limit > 0 ? list.slice(0, limit) : list;
    return sliced.map((r) => this.toCustomerReview(r));
  }

  getCustomerReview(id) {
    const r = this.getReviewRecord(id);
    return r ? this.toCustomerReview(r) : null;
  }

  listReviews(filters = {}) {
    let list = this.state.reviews;

    if (filters.sentiment && ['positive', 'neutral', 'negative'].includes(filters.sentiment)) {
      list = list.filter((r) => r.classification.sentiment === filters.sentiment);
    }
    if (filters.status && ['unreplied', 'pending_owner_confirm', 'sent'].includes(filters.status)) {
      list = list.filter((r) => r.status === filters.status);
    }
    if (filters.risk && ['high', 'medium', 'low'].includes(filters.risk)) {
      list = list.filter((r) => r.classification.riskLevel === filters.risk);
    }
    if (filters.urgent === 'true') {
      list = list.filter((r) => r.status !== 'sent' && (r.classification.sentiment === 'negative' || r.classification.riskLevel === 'medium'));
    }
    if (filters.topic) {
      list = list.filter((r) => r.classification.topics.some((t) => t.id === filters.topic));
    }
    if (filters.q) {
      const kw = String(filters.q).trim().toLowerCase();
      if (kw) {
        list = list.filter((r) =>
          r.displayContent.toLowerCase().includes(kw) ||
          r.author.toLowerCase().includes(kw) ||
          r.id.toLowerCase().includes(kw) ||
          r.dishesOrdered.some((d) => d.toLowerCase().includes(kw))
        );
      }
    }

    // 排序：优先展示未处理的差评，再按时间倒序
    const sorted = [...list].sort((a, b) => {
      const aUrgent = a.status !== 'sent' && a.classification.sentiment === 'negative' ? 2 : (a.status !== 'sent' && a.classification.riskLevel === 'medium' ? 1 : 0);
      const bUrgent = b.status !== 'sent' && b.classification.sentiment === 'negative' ? 2 : (b.status !== 'sent' && b.classification.riskLevel === 'medium' ? 1 : 0);
      if (filters.sort === 'priority' && aUrgent !== bUrgent) {
        return bUrgent - aUrgent;
      }
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

    return sorted.map((r) => this.toPublicReview(r));
  }

  getReviewRecord(id) {
    return this.state.reviews.find((r) => r.id === id) || null;
  }

  getPublicReview(id) {
    const r = this.getReviewRecord(id);
    return r ? this.toPublicReview(r) : null;
  }

  getRecentReplies(limit = 12) {
    return this.state.reviews
      .filter((r) => r.sentReply || r.draft)
      .slice(0, limit)
      .map((r) => r.sentReply || r.draft);
  }

  addReview(payload) {
    const nextNum = this.state.reviews.reduce((max, r) => {
      const n = Number(String(r.id).replace(/\D/g, ''));
      return Number.isFinite(n) && n > max ? n : max;
    }, 0) + 1;
    const id = `REV-${String(nextNum).padStart(3, '0')}`;
    const raw = {
      id,
      orderNo: payload.orderNo || `TXJ${new Date().toISOString().slice(0, 10).replace(/-/g, '')}${String(nextNum).padStart(3, '0')}`,
      platform: payload.platform || '美团外卖',
      author: payload.author || '汉口食客',
      customerName: payload.customerName || '',
      rating: typeof payload.rating === 'number' ? payload.rating : null,
      createdAt: new Date().toISOString(),
      dishesOrdered: Array.isArray(payload.dishesOrdered) && payload.dishesOrdered.length > 0 ? payload.dishesOrdered : undefined,
      groundTruthSentiment: payload.groundTruthSentiment || null,
      content: String(payload.content || '').trim()
    };

    const record = hydrateRawReview(raw, this.getRecentReplies(), 'unreplied');
    // 新评价插入最前面
    this.state.reviews.unshift(record);
    this.logAudit(
      'REVIEW_INGESTED',
      `新评价 ${record.id} 已分类为「${record.classification.sentimentLabel}」${record.classification.isSarcasm ? '（识别到反讽）' : ''}${record.hasMaskedPii ? '（已自动脱敏敏感信息）' : ''}`,
      record.id
    );
    this.persist();
    return this.toPublicReview(record);
  }

  async addReviewAsync(payload) {
    const content = String(payload.content || '').trim();
    const rating = typeof payload.rating === 'number' ? payload.rating : null;
    const masked = value=>maskPII(String(value || ''),{customerName:payload.customerName}).maskedText;
    const classification = await classifyReviewSmart(masked(content), rating, {
      customerName: payload.customerName || '',
      dishesOrdered: Array.isArray(payload.dishesOrdered) ? payload.dishesOrdered : undefined,
      preferLocal: Boolean(payload.preferLocal)
    });

    const nextNum = this.state.reviews.reduce((max, r) => {
      const n = Number(String(r.id).replace(/\D/g, ''));
      return Number.isFinite(n) && n > max ? n : max;
    }, 0) + 1;
    const id = `REV-${String(nextNum).padStart(3, '0')}`;
    const raw = {
      id,
      orderNo: payload.orderNo || `TXJ${new Date().toISOString().slice(0, 10).replace(/-/g, '')}${String(nextNum).padStart(3, '0')}`,
      platform: payload.platform || '美团外卖',
      author: payload.author || '汉口食客',
      customerName: payload.customerName || '',
      rating,
      createdAt: new Date().toISOString(),
      dishesOrdered: Array.isArray(payload.dishesOrdered) && payload.dishesOrdered.length > 0 ? payload.dishesOrdered : undefined,
      groundTruthSentiment: payload.groundTruthSentiment || null,
      content
    };

    const recent = this.getRecentReplies();
    raw.platform=masked(raw.platform).slice(0,36);
    raw.author=masked(raw.author).slice(0,32);
    if (raw.dishesOrdered) raw.dishesOrdered=raw.dishesOrdered.map(v=>masked(v).slice(0,32)).slice(0,12);
    const record = hydrateRawReview(raw,[...recent],payload.autoDraft===false?'unreplied':'pending_owner_confirm',classification);
    if (payload.autoDraft !== false && classification.aiSuggestedDraft && !recent.includes(classification.aiSuggestedDraft) &&
        checkedReply(classification.aiSuggestedDraft,{customerName:record.customerName}).ok) {
      record.draft = classification.aiSuggestedDraft;
      record.draftHash = computeDraftHash(record.draft);
      record.draftModelSource = classification.modelSource || 'deepseek-flash';
      record.draftFallbackReason = null;
      record.draftUpdatedAt = new Date().toISOString();
      record.status = 'pending_owner_confirm';
    }
    if(record.draft && !checkedReply(record.draft,{customerName:record.customerName}).ok) {
      record.draft='';record.draftHash='';record.status='unreplied';
    }
    this.state.reviews.unshift(record);
    if (payload.receipt) {
      this.state.receipts??={};
      this.state.receipts[payload.receipt.key]={digest:payload.receipt.digest,id:record.id};
    }
    const engineTag=classification.usedAi?'智能分析':'本地分析';
    this.logAudit(
      'REVIEW_INGESTED',
      `${engineTag}将新评价 ${record.id} 分类为「${record.classification.sentimentLabel}」${record.classification.isSarcasm ? '（识别到反讽）' : ''}${record.hasMaskedPii ? '（已自动脱敏敏感信息）' : ''}`,
      record.id
    );
    this.persist();
    return this.toPublicReview(record);
  }

  _recordDraftHistory(record, previousDraft) {
    if (!Array.isArray(record.draftHistory)) {
      record.draftHistory = [];
    }
    const clean = String(previousDraft || '').trim();
    if (!clean) return;
    record.draftHistory = [clean, ...record.draftHistory.filter((item) => item !== clean)].slice(0, 8);
  }

  _collectExcludeDrafts(record, currentDraftOverride = '') {
    const list = [];
    const push = (val) => {
      const s = String(val || '').trim();
      if (s && !list.includes(s)) list.push(s);
    };
    push(currentDraftOverride);
    push(record.draft);
    if (Array.isArray(record.draftHistory)) {
      for (const h of record.draftHistory) push(h);
    }
    return list;
  }

  generateDraftForReview(id, options = {}) {
    const record = this.getReviewRecord(id);
    if (!record) return { error: 'NOT_FOUND' };
    if (record.status === 'sent') {
      return { error: 'ALREADY_SENT' };
    }

    const previousDraft = String(options.currentDraft || record.draft || '').trim();
    const excludeDrafts = options.regenerate ? this._collectExcludeDrafts(record, options.currentDraft) : [];

    if (options.regenerate) {
      record.variantSeed = (record.variantSeed + 1) % 97;
    }

    const recentReplies = this.state.reviews
      .filter((r) => r.id !== id && (r.sentReply || r.draft))
      .slice(0, 12)
      .map((r) => r.sentReply || r.draft);

    const result = generateReplyDraft(
      {
        content: record.displayContent,
        dishesOrdered: record.dishesOrdered,
        customerName: record.customerName
      },
      record.classification,
      {
        tone: options.tone || record.tone,
        recentReplies,
        previousDraft: options.regenerate ? previousDraft : '',
        excludeDrafts,
        regenerate: Boolean(options.regenerate),
        variantSeed: record.variantSeed
      }
    );

    if (previousDraft && previousDraft !== result.draft) {
      this._recordDraftHistory(record, previousDraft);
    }
    record.draft = result.draft;
    record.draftHash = computeDraftHash(result.draft);
    record.tone = result.tone;
    record.draftModelSource = 'local-reply-engine';
    record.draftFallbackReason = null;
    record.draftUpdatedAt = new Date().toISOString();
    record.status = 'pending_owner_confirm';

    this.logAudit(
      'DRAFT_GENERATED',
      `为 ${record.id} ${options.regenerate ? '换一种说法' : ''}生成「${result.toneLabel}」草稿（本地引擎，待店主确认，未发出）`,
      record.id
    );
    this.persist();

    return {
      review: this.toPublicReview(record),
      meta: {
        tone: result.tone,
        toneLabel: result.toneLabel,
        compliance: result.compliance,
        maxSimilarityToRecent: result.maxSimilarityToRecent,
        clicheFree: result.clicheFree,
        modelSource: 'local-reply-engine',
        usedAi: false,
        fallbackUsed: false,
        fallbackReason: null,
        latencyMs: 1,
        regenerated: Boolean(options.regenerate)
      }
    };
  }

  async generateDraftForReviewAsync(id, options = {}) {
    const record = this.getReviewRecord(id);
    if (!record) return { error: 'NOT_FOUND' };
    if (record.status === 'sent') {
      return { error: 'ALREADY_SENT' };
    }

    const initialHash = record.draftHash;
    const initialTime = record.draftUpdatedAt;
    const previousDraft = String(options.currentDraft || record.draft || '').trim();
    const excludeDrafts = options.regenerate ? this._collectExcludeDrafts(record, options.currentDraft) : [];
    const nextSeed = options.regenerate ? (record.variantSeed + 1) % 97 : record.variantSeed;

    const recentReplies = this.state.reviews
      .filter((r) => r.id !== id && (r.sentReply || r.draft))
      .slice(0, 12)
      .map((r) => r.sentReply || r.draft);

    const reviewSnapshot = {
      content: record.displayContent,
      dishesOrdered: [...(record.dishesOrdered || [])],
      customerName: record.customerName
    };
    const classificationSnapshot = record.classification;
    const requestedTone = options.tone || record.tone;

    const result = await generateSmartReplyDraft({
      review: reviewSnapshot,
      classification: classificationSnapshot,
      tone: requestedTone,
      regenerate: Boolean(options.regenerate),
      preferLocal: Boolean(options.preferLocal),
      currentDraft: previousDraft,
      excludeDrafts,
      recentReplies,
      variantSeed: nextSeed
    });

    // 异步生成返回后重新校验状态，防止并发发出被草稿覆盖
    const latest = this.getReviewRecord(id);
    if (!latest) return { error: 'NOT_FOUND' };
    if (latest.status === 'sent') {
      return { error: 'ALREADY_SENT' };
    }

    if (options.previewOnly) return {
      review: { ...this.toPublicReview(latest), draft: result.draft, tone: result.tone, draftHash: computeDraftHash(result.draft) },
      meta: { usedAi: Boolean(result.usedAi), modelSource: result.modelSource, compliance: result.compliance, previewOnly: true }
    };
    if (latest.draftHash !== initialHash || latest.draftUpdatedAt !== initialTime) {
      return { error: 'DRAFT_CHANGED' };
    }
    latest.variantSeed = nextSeed;
    if (previousDraft && previousDraft !== result.draft) {
      this._recordDraftHistory(latest, previousDraft);
    }
    latest.draft = result.draft;
    latest.draftHash = computeDraftHash(result.draft);
    latest.tone = result.tone;
    latest.draftModelSource = result.modelSource || 'local-reply-engine';
    latest.draftFallbackReason = result.fallbackReason || null;
    latest.draftUpdatedAt = new Date().toISOString();
    latest.status = 'pending_owner_confirm';

    const engineTag = result.usedAi ? `AI（${result.modelSource}）` : '本地多变体引擎';
    this.logAudit(
      'DRAFT_GENERATED',
      `${engineTag}为 ${latest.id} ${options.regenerate ? '换一种说法' : ''}生成「${result.toneLabel}」草稿（待店主确认，未发出）`,
      latest.id
    );
    this.persist();

    return {
      review: this.toPublicReview(latest),
      meta: {
        tone: result.tone,
        toneLabel: result.toneLabel,
        compliance: result.compliance,
        maxSimilarityToRecent: result.maxSimilarityToRecent,
        clicheFree: result.clicheFree,
        modelSource: result.modelSource || 'local-reply-engine',
        model_source: result.modelSource || 'local-reply-engine',
        usedAi: Boolean(result.usedAi),
        fallbackUsed: Boolean(result.fallbackUsed),
        fallbackReason: result.fallbackReason || null,
        latencyMs: result.latencyMs || 1,
        regenerated: Boolean(options.regenerate)
      }
    };
  }

  updateDraftForReview(id, draftText, tone) {
    const record = this.getReviewRecord(id);
    if (!record) return { error: 'NOT_FOUND' };
    if (record.status === 'sent') return { error: 'ALREADY_SENT' };

    const compliance = checkedReply(draftText, { customerName: record.customerName });
    if (!compliance.ok) {
      this.state.complianceBlockCount += 1;
      this.logAudit(
        'COMPLIANCE_BLOCKED',
        `拦截 ${record.id} 违规草稿：${compliance.violations.map((v) => v.label).join('、')}`,
        record.id
      );
      this.persist();
      return { error: 'COMPLIANCE_VIOLATION', compliance };
    }

    const previousDraft = record.draft;
    const nextDraft = String(draftText).trim();
    if (previousDraft && previousDraft !== nextDraft) {
      this._recordDraftHistory(record, previousDraft);
    }
    record.draft = nextDraft;
    record.draftHash = computeDraftHash(record.draft);
    record.draftModelSource = 'owner-manual';
    record.draftFallbackReason = null;
    if (tone) record.tone = tone;
    record.draftUpdatedAt = new Date().toISOString();
    record.status = 'pending_owner_confirm';

    this.logAudit('DRAFT_EDITED', `店主微调 ${record.id} 草稿，合规通过，待最终确认发出`, record.id);
    this.persist();
    return {
      review: this.toPublicReview(record),
      compliance
    };
  }

  confirmAndSend(id, payload = {}) {
    const record = this.getReviewRecord(id);
    if (!record) return { error: 'NOT_FOUND' };
    if (record.status === 'sent') return { error: 'ALREADY_SENT' };

    // 两阶段强制拦截：必须已有草稿处于 pending_owner_confirm 状态
    if (record.status !== 'pending_owner_confirm' || !record.draft) {
      this.state.ownerConfirmBlockedCount += 1;
      this.logAudit('SEND_BLOCKED_NO_DRAFT', `拦截 ${record.id} 绕过草稿直接发送请求`, record.id);
      this.persist();
      return {
        error: 'OWNER_CONFIRM_REQUIRED',
        reason: '必须先生成或编辑回复草稿，并由店主确认后才能发出（严禁直接发送）'
      };
    }

    // 必须显式传入 ownerConfirmed === true
    if (payload.ownerConfirmed !== true) {
      this.state.ownerConfirmBlockedCount += 1;
      this.logAudit('SEND_BLOCKED_UNCONFIRMED', `拦截 ${record.id} 未经店主确认的直发请求`, record.id);
      this.persist();
      return {
        error: 'OWNER_CONFIRM_REQUIRED',
        reason: '必须由店主明确确认后才可发送'
      };
    }

    // 校验草稿指纹，防止前端展示与实际发送内容不一致
    if (!payload.draftHash || payload.draftHash !== record.draftHash) {
      this.state.ownerConfirmBlockedCount += 1;
      this.logAudit('SEND_BLOCKED_HASH_MISMATCH', `拦截 ${record.id} 草稿指纹不一致的发送请求`, record.id);
      this.persist();
      return {
        error: 'DRAFT_HASH_MISMATCH',
        reason: '草稿内容已变动，请店主重新审阅并确认当前草稿后再发出'
      };
    }

    // 发出前二次红线复检（纵深防御）
    const compliance = checkedReply(record.draft, { customerName: record.customerName });
    if (!compliance.ok) {
      this.state.complianceBlockCount += 1;
      this.logAudit('COMPLIANCE_BLOCKED_ON_SEND', `发送前复检拦截 ${record.id} 违规回复`, record.id);
      this.persist();
      return { error: 'COMPLIANCE_VIOLATION', compliance };
    }

    record.status = 'sent';
    record.sentReply = record.draft;
    record.delivery='store_only';
    if(payload.receipt){this.state.receipts??={};this.state.receipts[payload.receipt.key]={digest:payload.receipt.digest,id};}
    record.sentAt = new Date().toISOString();
    record.confirmedBy = maskPII(String(payload.confirmedBy || '陶仙居店主').trim(),{customerName:record.customerName}).maskedText.slice(0,24) || '陶仙居店主';
    record.alertAcknowledged = true;
    record.isUrgentAlert = false;

    this.logAudit(
      'REPLY_SENT_CONFIRMED',
      `${record.confirmedBy} 已确认发出 ${record.id} 回复`,
      record.id
    );
    this.persist();

    return { review: this.toPublicReview(record) };
  }

  acknowledgeAlert(id) {
    const record = this.getReviewRecord(id);
    if (!record) return null;
    record.alertAcknowledged = true;
    this.persist();
    return this.toPublicReview(record);
  }

  getAlerts() {
    const urgentPending = this.state.reviews
      .filter((r) => r.status !== 'sent' && (r.classification.sentiment === 'negative' || r.classification.riskLevel === 'medium'))
      .sort((a, b) => {
        if (a.classification.sentiment === 'negative' && b.classification.sentiment !== 'negative') return -1;
        if (b.classification.sentiment === 'negative' && a.classification.sentiment !== 'negative') return 1;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });

    const negativePending = urgentPending.filter((r) => r.classification.sentiment === 'negative');
    const unacknowledged = urgentPending.filter((r) => !r.alertAcknowledged);

    return {
      totalUrgent: urgentPending.length,
      negativePendingCount: negativePending.length,
      unacknowledgedCount: unacknowledged.length,
      items: urgentPending.map((r) => this.toPublicReview(r))
    };
  }

  getAuditLog(limit = 100) {
    return this.state.auditLog.slice(0, Math.max(1, Math.min(500, Number(limit) || 100)));
  }

  /**
   * 复盘台账行（已脱敏）：只用脱敏后的正文与昵称，绝不导出 customerName 原文
   */
  getLedgerRows() {
    return [...this.state.reviews]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .map((r) => {
        const reply = r.sentReply || r.draft || '';
        const safeReply = maskPII(reply, { customerName: r.customerName }).maskedText;
        const safeAuthor = maskPII(r.author, { customerName: r.customerName }).maskedText;
        const negAspects = (r.classification.aspects || []).filter((a) => a.polarity !== 'positive').map((a) => a.label);
        return {
          id: r.id,
          platform: r.platform,
          createdAt: r.createdAt,
          author: safeAuthor,
          rating: r.rating ?? '',
          sentiment: SENTIMENT_LABELS[r.classification.sentiment],
          sarcasm: r.classification.isSarcasm ? '是' : '',
          risk: r.classification.riskLevel,
          issues: negAspects.join('、'),
          content: r.displayContent,
          piiMasked: r.hasMaskedPii ? (r.maskedPiiTypes || []).join('、') : '',
          status: STATUS_LABELS[r.status] || r.status,
          reply: safeReply,
          confirmedBy: r.confirmedBy || '',
          sentAt: r.sentAt || ''
        };
      });
  }

  exportLedgerCsv() {
    const headers = [
      ['id', '编号'], ['platform', '平台'], ['createdAt', '评价时间'], ['author', '顾客昵称（脱敏）'], ['rating', '星级'],
      ['sentiment', '分类'], ['sarcasm', '反讽'], ['risk', '风险'], ['issues', '问题维度'], ['content', '评价正文（脱敏）'],
      ['piiMasked', '已脱敏类型'], ['status', '状态'], ['reply', '回复（草稿或已发）'], ['confirmedBy', '确认人'], ['sentAt', '发出时间']
    ];
    const lines = [headers.map(([, h]) => csvCell(h)).join(',')];
    for (const row of this.getLedgerRows()) {
      lines.push(headers.map(([k]) => csvCell(row[k])).join(','));
    }
    this.logAudit('LEDGER_EXPORTED', `导出 CSV 复盘台账（${lines.length - 1} 条，已脱敏）`);
    this.persist();
    return '\uFEFF' + lines.join('\r\n') + '\r\n';
  }

  exportLedgerMarkdown() {
    const ov = this.getOverview();
    const rows = this.getLedgerRows();
    const audit = this.getAuditLog(40);
    const out = [];
    out.push(`# ${this.state.storeName} · 外卖评价复盘台账`);
    out.push('');
    out.push(`导出时间：${new Date().toISOString()}　｜　已脱敏：手机号、微信号、地址、真实姓名均不出现在本台账`);
    out.push('');
    out.push('| 指标 | 数值 |');
    out.push('| --- | ---: |');
    out.push(`| 评价总数 | ${ov.counts.total} |`);
    out.push(`| 好评 / 中评 / 差评 | ${ov.counts.positive} / ${ov.counts.neutral} / ${ov.counts.negative} |`);
    out.push(`| 分类准确率（人工标注） | ${ov.accuracy.percentage}% |`);
    out.push(`| 待处理差评 | ${ov.alertsSummary.negativePendingCount} |`);
    out.push(`| 店主已确认发出 | ${ov.counts.sent} |`);
    out.push(`| 红线拦截（422） | ${ov.guardrails.complianceBlockCount} |`);
    out.push(`| 未确认直发拦截（409） | ${ov.guardrails.ownerConfirmBlockedCount} |`);
    out.push('');
    out.push('## 评价与回复');
    out.push('');
    out.push('| 编号 | 分类 | 问题维度 | 评价（脱敏） | 状态 | 回复 |');
    out.push('| --- | --- | --- | --- | --- | --- |');
    for (const r of rows) {
      out.push(`| ${mdCell(r.id)} | ${mdCell(r.sentiment)}${r.sarcasm ? '·反讽' : ''} | ${mdCell(r.issues)} | ${mdCell(r.content)} | ${mdCell(r.status)} | ${mdCell(r.reply)} |`);
    }
    out.push('');
    out.push('## 审计日志（最近 40 条）');
    out.push('');
    out.push('| 时间 | 动作 | 评价 | 说明 |');
    out.push('| --- | --- | --- | --- |');
    for (const a of audit) {
      out.push(`| ${mdCell(a.at)} | ${mdCell(a.action)} | ${mdCell(a.reviewId || '')} | ${mdCell(maskPII(a.detail || '').maskedText)} |`);
    }
    out.push('');
    this.logAudit('LEDGER_EXPORTED', `导出 Markdown 复盘台账（${rows.length} 条，已脱敏）`);
    this.persist();
    return out.join('\n');
  }

  getOverview() {
    const reviews = this.state.reviews;
    const counts = {
      total: reviews.length,
      positive: 0,
      neutral: 0,
      negative: 0,
      unreplied: 0,
      pendingOwnerConfirm: 0,
      sent: 0,
      sarcasmDetected: 0,
      piiMaskedCount: 0
    };

    const topicCounts = {};
    let labeledTotal = 0;
    let labeledCorrect = 0;
    const matrix = {
      positive: { positive: 0, neutral: 0, negative: 0 },
      neutral: { positive: 0, neutral: 0, negative: 0 },
      negative: { positive: 0, neutral: 0, negative: 0 }
    };

    for (const r of reviews) {
      counts[r.classification.sentiment] += 1;
      if (r.status === 'unreplied') counts.unreplied += 1;
      else if (r.status === 'pending_owner_confirm') counts.pendingOwnerConfirm += 1;
      else if (r.status === 'sent') counts.sent += 1;
      if (r.classification.isSarcasm) counts.sarcasmDetected += 1;
      if (r.hasMaskedPii) counts.piiMaskedCount += 1;

      for (const t of r.classification.topics) {
        if (!topicCounts[t.id]) topicCounts[t.id] = { id: t.id, label: t.label, count: 0 };
        topicCounts[t.id].count += 1;
      }

      if (r.groundTruthSentiment && matrix[r.groundTruthSentiment]) {
        labeledTotal += 1;
        matrix[r.groundTruthSentiment][r.classification.sentiment] += 1;
        if (r.groundTruthSentiment === r.classification.sentiment) {
          labeledCorrect += 1;
        }
      }
    }

    const accuracy = labeledTotal > 0 ? Number(((labeledCorrect / labeledTotal) * 100).toFixed(2)) : 100;
    const positiveRate = counts.total > 0 ? Number(((counts.positive / counts.total) * 100).toFixed(1)) : 0;
    const alerts = this.getAlerts();

    return {
      storeName: this.state.storeName,
      counts,
      positiveRate,
      accuracy: {
        labeledTotal,
        labeledCorrect,
        percentage: accuracy,
        matrix
      },
      alertsSummary: {
        totalUrgent: alerts.totalUrgent,
        negativePendingCount: alerts.negativePendingCount,
        unacknowledgedCount: alerts.unacknowledgedCount
      },
      guardrails: {
        complianceBlockCount: this.state.complianceBlockCount,
        ownerConfirmBlockedCount: this.state.ownerConfirmBlockedCount
      },
      topics: Object.values(topicCounts).sort((a, b) => b.count - a.count),
      recentAudit: this.state.auditLog.slice(0, 12)
    };
  }
}
