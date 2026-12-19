import { generate, fresh, bill, categoriesOf, describe, highlights, schedule, inspectProduction, quoteDraft } from '../src/design.js'
// 发给客户的方案：持久化与脱敏（data/proposals.json）
import fs from 'node:fs';
import path from 'node:path';

export const WATERMARK_TEXT = '效果图示意 · AI 生成合成';

export const STATUS_LABELS = {
  pending_review: '待确认',
  change_requested: '已提修改意见',
  approved: '已确认'
};

export const QUICK_CHANGE_TAGS = [
  { id: 'arch', label: '加拍照打卡墙', text: '加拍照打卡墙' },
  { id: 'warm', label: '换暖光氛围', text: '换暖光氛围' },
  { id: 'green', label: '多点绿植花艺', text: '加两组绿植花艺' },
  { id: 'cheaper', label: '再省一点', text: '压低预算' },
  { id: 'seats', label: '多 20 把椅子', text: '加20把椅子' },
  { id: 'blue', label: '换成蓝色', text: '换蓝色' }
];

function formatYuan(cents) {
  const n = Number(cents || 0) / 100;
  return '¥' + n.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function buildSeedProposal() {
  const now = new Date().toISOString();
  const scene = generate(fresh(0)), quote=bill(scene), prod=inspectProduction(scene)
  const { title, venue, kind, w, d, people, budget, taxRate }=scene
  return {
    id:'P26-001', version:1, status:'pending_review',
    title, venue, kind, w, d, people, budget, taxRate, totalCents:quote.totalCents,
    concept:describe(scene),highlights:highlights(scene),zonesSummary:[],
    renderImage:'',mapImage:'',categories:categoriesOf(quote),schedule:schedule(scene),
    feedbackHistory:[],latestFeedback:null,createdAt:now,updatedAt:now,approvedAt:null,
    internal:{powerKw:prod.powerKw,needPowerSpec:prod.needPower,aisleWidth:prod.aisle,
      prices:scene.prices, quote:quoteDraft(scene), handoffs:{to27:true,to28:true,to29:true}}
  }
}

const okImg = v => typeof v === 'string' && /^(data:image\/(png|jpeg|webp);base64,|\.\/assets\/)/.test(v);
function clientVariants(variants, budget) {
  if (!Array.isArray(variants)) return [];
  const ids = new Set();
  return variants.map((v, i) => {
    const id = String(v?.id || String.fromCharCode(65 + i));
    const totalCents = Number(v?.totalCents ?? 0);
    if (!v || !Number.isSafeInteger(totalCents) || totalCents < 0 || ids.has(id))
      throw Object.assign(Error('方案编号重复或金额无效'), { status: 422 });
    ids.add(id);
    const diff = Math.round(budget * 100) - totalCents;
    return { id, name: String(v.name || '方案 ' + id), lighting: String(v.lighting || ''), themeName: String(v.themeName || ''),
      totalCents, totalFormatted: formatYuan(totalCents),
      budgetNote: String(v.budgetNote || (budget > 0 ? (diff >= 0 ? '预算结余 ' : '超预算 ') + formatYuan(Math.abs(diff)) : '待确认预算')),
      renderImage: okImg(v.renderImage) ? v.renderImage : '', mapImage: okImg(v.mapImage) ? v.mapImage : '',
      concept: String(v.concept || ''), highlights: Array.isArray(v.highlights) ? v.highlights.slice(0, 10).map(String) : [],
      categories: Array.isArray(v.categories) ? v.categories.map(c => ({
        code: String(c?.code || ''), name: String(c?.name || ''), amountCents: Number(c?.amountCents || 0),
        formatted: formatYuan(c?.amountCents), percent: Math.min(100, Math.max(0, Number(c?.percent || 0)))
      })) : [] };
  });
}

export function sanitizeForClient(record) {
  if (!record) return null;
  const totalCents = Number(record.totalCents || 0);
  const budgetCents = Number(record.budget || 0) * 100;
  const diffCents = budgetCents > 0 ? budgetCents - totalCents : 0;
  const categories = Array.isArray(record.categories)
    ? record.categories.map((c) => ({
        code: String(c.code || ''),
        name: String(c.name || ''),
        amountCents: Number(c.amountCents || 0),
        formatted: formatYuan(c.amountCents || 0),
        percent: Number(c.percent || 0)
      }))
    : [];

  return {
    id: record.id,
    variants: clientVariants(record.variants, record.budget),
    version: Number(record.version || 1),
    status: record.status || 'pending_review',
    statusLabel: STATUS_LABELS[record.status] || STATUS_LABELS.pending_review,
    title: String(record.title || '活动布置提案'),
    venue: String(record.venue || '活动场地'),
    kind: String(record.kind || '活动'),
    w: record.w == null ? null : Number(record.w),
    d: record.d == null ? null : Number(record.d),
    people: record.people == null ? null : Number(record.people),
    budget: Number(record.budget || 0),
    concept: String(record.concept || ''),
    highlights: Array.isArray(record.highlights) ? record.highlights.slice(0, 10).map(String) : [],
    zonesSummary: Array.isArray(record.zonesSummary) ? record.zonesSummary.slice(0, 8).map(String) : [],
    renderImage: String(record.renderImage || ''),
    mapImage: String(record.mapImage || ''),
    variantName: String(record.variantName || ''),
    lighting: String(record.lighting || ''),
    themeName: String(record.themeName || ''),
    watermark: WATERMARK_TEXT,
    totalCents,
    totalFormatted: formatYuan(totalCents),
    taxRate: Number(record.taxRate ?? 6),
    budgetNote: record.budgetNote || (budgetCents > 0 ? (diffCents >= 0 ? `预算结余 ${formatYuan(diffCents)}` : `超预算 ${formatYuan(Math.abs(diffCents))}`) : '待确认预算'),
    categories,
    schedule: Array.isArray(record.schedule)
      ? record.schedule.slice(0, 6).map((s) => ({ time: String(s.time || ''), action: String(s.action || '') }))
      : [],
    quickTags: QUICK_CHANGE_TAGS,
    feedbackHistory: Array.isArray(record.feedbackHistory) ? record.feedbackHistory : [],
    latestFeedback: record.latestFeedback || null,
    updatedAt: record.updatedAt || null,
    approvedAt: record.approvedAt || null
  };
}

export class ProposalStore {
  constructor(dataDir, projectId = 'default') {
    this.prefix = projectId === 'default' ? 'P26-' : `P26-${projectId}-`;
    this.dataDir = dataDir;
    this.filePath = path.join(dataDir, 'proposals.json');
    fs.mkdirSync(dataDir, { recursive: true });
    this.db = this._load();
  }

  _load() {
    if (fs.existsSync(this.filePath)) {
      const parsed = JSON.parse(fs.readFileSync(this.filePath, 'utf8'));
      if (!parsed?.proposals || typeof parsed.proposals !== 'object' || Array.isArray(parsed.proposals)) {
        throw new Error('方案数据无效');
      }
      return parsed;
    }
    if (this.prefix !== 'P26-') return { seq: 0, latestId: null, proposals: {} };
    const seed = buildSeedProposal();
    const initial = { seq: 1, latestId: seed.id, proposals: { [seed.id]: seed } };
    this._save(initial);
    return initial;
  }

  _save(db = this.db) {
    const tmp = `${this.filePath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(db, null, 2), 'utf8');
    fs.renameSync(tmp, this.filePath);
  }

  listSummaries({ role = 'designer' } = {}) {
    return Object.values(this.db.proposals).map((p) => {
      const base = {
        id: p.id,
        version: p.version,
        status: p.status,
        statusLabel: STATUS_LABELS[p.status] || STATUS_LABELS.pending_review,
        title: p.title,
        venue: p.venue,
        kind: p.kind,
        totalCents: p.totalCents,
        totalFormatted: formatYuan(p.totalCents),
        updatedAt: p.updatedAt
      };
      if (role !== 'client' && p.internal) {
        base.internal = p.internal;
      }
      return base;
    });
  }

  ownsId(id) {
    return typeof id === 'string' && id.startsWith(this.prefix) && /^\d{3,9}$/.test(id.slice(this.prefix.length));
  }

  getRaw(id) {
    const key = id || this.db.latestId || 'P26-001';
    return Object.hasOwn(this.db.proposals, key) ? this.db.proposals[key] : null;
  }

  getClientView(id) {
    const rec = this.getRaw(id);
    return sanitizeForClient(rec);
  }

  publishProposal(payload = {}) {
    const now = new Date().toISOString();
    const reqId = this.ownsId(payload.id) ? payload.id : null;
    const existing = reqId ? this.db.proposals[reqId] : null;
    let id = reqId;
    if (!id) {
      this.db.seq = Math.max(Number(this.db.seq || 0) + 1, Object.keys(this.db.proposals).length + 1);
      id = this.prefix + String(this.db.seq).padStart(3, '0');
    } else {
      this.db.seq = Math.max(this.db.seq, Number(id.slice(this.prefix.length)));
    }

    const prevVersion = existing ? Number(existing.version || 1) : 0;
    const version = existing
      ? (payload.live ? prevVersion : Math.max(prevVersion + 1, Number(payload.version || prevVersion + 1)))
      : Math.max(1, Number(payload.version || 1));

    const totalCents = Math.max(0, Math.round(Number(payload.totalCents || 0)));
    const budget = Math.max(0, Number(payload.budget || 0));
    const cats = Array.isArray(payload.categories) ? payload.categories : [];
    const safeCategories = cats.map((c) => ({
      code: String(c.code || ''),
      name: String(c.name || ''),
      amountCents: Math.max(0, Math.round(Number(c.amountCents || 0))),
      formatted: formatYuan(c.amountCents || 0),
      percent: Math.max(0, Math.min(100, Math.round(Number(c.percent || 0))))
    }));

    const renderImg = okImg(payload.renderImage) ? payload.renderImage : (existing?.renderImage || '');
    const mapImg = okImg(payload.mapImage) ? payload.mapImage : (existing?.mapImage || '');
    // live：工作台实时同步（不升版本号）；否则为“发给客户”的正式新版本
    const live = Boolean(payload.live) && existing;

    const history = existing?.feedbackHistory ? [...existing.feedbackHistory] : [];
    if (existing && payload.adoptedComment) {
      history.push({
        at: now,
        action: 'designer_revised',
        version,
        tags: [],
        comment: `设计师已按意见修改并发来 V${version}：${String(payload.adoptedComment).slice(0, 160)}`
      });
    }

    const record = {
      id,
      version,
      status: live && existing.status === 'change_requested' ? 'change_requested' : 'pending_review',
      variants: clientVariants(payload.variants ?? (live ? existing.variants : []), budget),
      variantName: String(payload.variantName || existing?.variantName || '').slice(0, 12),
      lighting: String(payload.lighting || existing?.lighting || '').slice(0, 12),
      themeName: String(payload.themeName || existing?.themeName || '').slice(0, 12),
      title: String(payload.title || existing?.title || '活动布置提案').slice(0, 60),
      venue: String(payload.venue || existing?.venue || '活动场地').slice(0, 40),
      kind: String(payload.kind || existing?.kind || '市集').slice(0, 16),
      w: payload.w != null ? Number(payload.w) : existing?.w ?? null,
      d: payload.d != null ? Number(payload.d) : existing?.d ?? null,
      people: payload.people != null ? Number(payload.people) : existing?.people ?? null,
      budget,
      concept: String(payload.concept || existing?.concept || '').slice(0, 300),
      highlights: Array.isArray(payload.highlights) ? payload.highlights.slice(0, 10).map((x) => String(x).slice(0, 40)) : (existing?.highlights || []),
      zonesSummary: Array.isArray(payload.zonesSummary) ? payload.zonesSummary.slice(0, 8).map((x) => String(x).slice(0, 60)) : (existing?.zonesSummary || []),
      renderImage: renderImg,
      mapImage: mapImg,
      totalCents,
      taxRate: Number(payload.taxRate ?? existing?.taxRate ?? 6),
      budgetNote: String(payload.budgetNote || ''),
      categories: safeCategories,
      schedule: Array.isArray(payload.schedule)
        ? payload.schedule.slice(0, 6).map((s) => ({ time: String(s.time || '').slice(0, 16), action: String(s.action || '').slice(0, 80) }))
        : (existing?.schedule || []),
      feedbackHistory: history,
      latestFeedback: live ? (existing.latestFeedback || null) : null,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
      approvedAt: null,
      // 设计师内部字段，绝不下发给客户
      internal: payload.internal && typeof payload.internal === 'object' ? payload.internal : (existing?.internal || {})
    };

    this.db.proposals[id] = record;
    this.db.latestId = id;
    this._save();
    return record;
  }

  submitFeedback(id, body = {}) {
    const rec = this.getRaw(id);
    if (!rec) return null;
    const now = new Date().toISOString();
    if ((body.proposalVersion != null && Number(body.proposalVersion) !== rec.version) ||
        (body.updatedAt && body.updatedAt !== rec.updatedAt)) throw Object.assign(Error('方案已更新，请重新核对'), { status: 409 });
    const variant = rec.variants?.find(v => v.id === body.variantId);
    if (body.variantId != null && !variant) throw Object.assign(Error('请选择有效方案'), { status: 409 });
    const selection = variant ? { variantId: variant.id, variantName: variant.name } : {};
    const action = body.action === 'approve' ? 'approve' : 'request_change';

    if (action === 'approve') {
      rec.status = 'approved';
      rec.approvedAt = now;
      rec.updatedAt = now;
      const entry = {
        at: now,
        action: 'approve', ...selection,
        version: rec.version,
        tags: [],
        comment: String(body.comment || '客户已确认这一版方案').slice(0, 200)
      };
      rec.feedbackHistory.push(entry);
      rec.latestFeedback = entry;
      this._save();
      return { record: rec, event: { type: 'client_approved', proposalId: rec.id, version: rec.version, feedback: entry, at: now } };
    }

    const tags = Array.isArray(body.tags) ? body.tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 8) : [];
    const comment = String(body.comment || '').trim().slice(0, 300);
    const mergedText = [...tags, comment].filter(Boolean).join('，');
    if (!mergedText) {
      throw Object.assign(new Error('请选一个修改标签或写一句意见'), { status: 400 });
    }

    rec.status = 'change_requested';
    rec.updatedAt = now;
    const entry = {
      at: now,
      action: 'request_change', ...selection,
      version: rec.version,
      tags,
      comment,
      mergedText
    };
    rec.feedbackHistory.push(entry);
    rec.latestFeedback = entry;
    this._save();
    return { record: rec, event: { type: 'client_feedback', proposalId: rec.id, version: rec.version, feedback: entry, at: now } };
  }
}
