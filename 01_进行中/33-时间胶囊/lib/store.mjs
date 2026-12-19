/**
 * Persistent file-backed capsule store & privacy red-line enforcer.
 * - Zero external dependencies (uses Node.js built-in fs, path, crypto).
 * - Red line #1: default visibility = "private", publicConsent = false; unauthorized reads/previews return HTTP 403 and log to privacy audit.
 * - Red line #2: ownerConfirmed === true required before persisting to capsules.json or creating NFC records.
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { inspectRedLines } from './aiJudge.mjs';
import { protectLetter, revealLetter, setLegacyExcerpt } from './private-letter.mjs';
import { composeLetterDraft, evaluateFidelity, VIRTUAL_SAMPLE_SCRIPTS } from './letterComposer.mjs';

export class RedLineError extends Error {
  constructor(statusCode, code, message, extra = {}) {
    super(message);
    this.name = 'RedLineError';
    this.statusCode = statusCode;
    this.code = code;
    this.extra = extra;
  }
}

function hashPassphrase(passphrase, salt) {
  return crypto.scryptSync(String(passphrase), String(salt), 32).toString('hex');
}

function verifyPassphrase(passphrase, salt, expectedHash) {
  if (!passphrase || !salt || !expectedHash) return false;
  const computed = Buffer.from(hashPassphrase(passphrase, salt), 'hex');
  const expected = Buffer.from(expectedHash, 'hex');
  if (computed.length !== expected.length) return false;
  return crypto.timingSafeEqual(computed, expected);
}

function sha256(val) {
  return crypto.createHash('sha256').update(String(val)).digest('hex');
}

// 不可逆防篡改存证摘要：基于胶囊编号、封存时间与正文计算 16 位指纹
function computeSealHash(id, createdAt, letterText) {
  return sha256(`${id}|${createdAt}|${letterText}`).slice(0, 16);
}

function verifyToken(token, expectedHash) {
  if (!token || !expectedHash) return false;
  const computed = Buffer.from(sha256(token), 'hex');
  const expected = Buffer.from(expectedHash, 'hex');
  if (computed.length !== expected.length) return false;
  return crypto.timingSafeEqual(computed, expected);
}

function generateCapsuleId() {
  return `cap-${crypto.randomBytes(12).toString('hex')}`;
}

function generateOwnerToken() {
  return `mk_${crypto.randomBytes(18).toString('base64url')}`;
}

function readRecords(filePath) {
  // Never overwrite an unreadable store with an empty list.
  const records = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  if (!Array.isArray(records)) throw new Error('胶囊数据格式错误');
  return records;
}

function atomicJsonWrite(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, filePath);
}

// Campaign dates are calendar days in China, independent of the Docker host's TZ.
function campaignUnlockAt(date) {
  return new Date(date + 'T00:00:00+08:00');
}

export function createCapsuleStore(dataDir, options = {}) {
  const { seedDemo = false } = options;
  const allowExhibit = () => options.ownerOnly === false;
  const shared = c => Boolean(allowExhibit() && !c.ownerOnly && c.ownerConfirmed === true &&
    c.visibility === 'public' && c.publicConsent === true);
  const capsulesFile = path.join(dataDir, 'capsules.json');
  const auditFile = path.join(dataDir, 'audit.json');
  const campaignsFile = path.join(dataDir, 'campaigns.json');

  fs.mkdirSync(dataDir, { recursive: true });

  function loadCapsules() {
    return readRecords(capsulesFile);
  }

  function saveCapsules(list) {
    atomicJsonWrite(capsulesFile, list);
  }

  function loadAudit() {
    return readRecords(auditFile);
  }

  function appendAudit(entry) {
    const logs = loadAudit();
    const record = {
      id: `aud-${crypto.randomBytes(4).toString('hex')}`,
      timestamp: new Date().toISOString(),
      ...entry,
    };
    logs.unshift(record);
    // Keep latest 500 records
    if (logs.length > 500) logs.length = 500;
    atomicJsonWrite(auditFile, logs);
    return record;
  }

  function buildDemoCapsule(sample, overrides) {
    const draft = composeLetterDraft({
      ...sample,
      elapsedSeconds: overrides.elapsedSeconds,
    });
    const salt = crypto.randomBytes(16).toString('hex');
    const createdAt = overrides.createdAt || new Date().toISOString();
    const unlockAt = new Date(new Date(createdAt).getTime());
    unlockAt.setFullYear(unlockAt.getFullYear() + 10);

    return {
      id: overrides.id,
      sealHash: computeSealHash(overrides.id, createdAt, draft.fullLetter),
      isDemo: true,
      demoHint: overrides.demoHint,
      title: draft.title,
      salutation: draft.salutation,
      authorAlias: draft.authorAlias,
      sealYear: draft.sealYear,
      unlockYear: draft.unlockYear,
      dateLabel: draft.dateLabel,
      createdAt,
      unlockAt: unlockAt.toISOString(),
      elapsedSeconds: draft.elapsedSeconds,
      tone: draft.tone,
      toneLabel: draft.toneLabel,
      moodTag: draft.moodTag,
      seasonTag: draft.seasonTag,
      keywords: draft.keywords,
      answers: draft.answers,
      letterText: draft.fullLetter,
      fidelityReport: draft.fidelityReport,
      ownerConfirmed: true,
      ownerConfirmedAt: createdAt,
      visibility: overrides.visibility,
      publicConsent: overrides.publicConsent,
      publicConsentAt: overrides.publicConsent ? createdAt : null,
      publicConsentStatement: overrides.publicConsent
        ? '虚拟示例人物已签署公开展示同意书，仅用于 Mark印时间胶囊公开广场演示。'
        : null,
      passphraseSalt: salt,
      passphraseHash: hashPassphrase(overrides.passphrase, salt),
      ownerTokenHash: sha256(overrides.ownerToken),
    };
  }

  function ensureInitialized() {
    if (!fs.existsSync(campaignsFile)) atomicJsonWrite(campaignsFile, []);
    if (!fs.existsSync(auditFile)) {
      atomicJsonWrite(auditFile, []);
    }
    if (!fs.existsSync(capsulesFile)) {
      if (seedDemo) {
        const publicDemo = buildDemoCapsule(VIRTUAL_SAMPLE_SCRIPTS[0], {
          id: 'cap-demo-public',
          visibility: 'public',
          publicConsent: true,
          passphrase: '2036linqi',
          ownerToken: 'mk_demo_public_linqi_2036',
          elapsedSeconds: 118,
          demoHint: '虚拟示例（已获本人明确同意公开）',
        });
        const privateDemo = buildDemoCapsule(VIRTUAL_SAMPLE_SCRIPTS[2], {
          id: 'cap-demo-private',
          visibility: 'private',
          publicConsent: false,
          passphrase: '2036zhou',
          ownerToken: 'mk_demo_private_zhou_2036',
          elapsedSeconds: 132,
          demoHint: '虚拟示例（默认私密，演示口令：2036zhou）',
        });
        saveCapsules([publicDemo, privateDemo]);
        appendAudit({
          action: 'SYSTEM_SEED_DEMO',
          capsuleId: 'system',
          statusCode: 200,
          allowed: true,
          reason: '初始化 2 个虚拟人物演示胶囊（1 条已同意公开，1 条默认私密受红线保护）',
        });
      } else {
        saveCapsules([]);
      }
    }
  }

  ensureInitialized();

  function createCampaign(input) {
    const title = input?.title ?? input?.theme ?? input?.name;
    const unlockDate = input?.unlockDate;
    const quota = input?.quota;
    if (typeof title !== 'string' || !title.trim() || title.length > 100 || /[\x00-\x1f]/.test(title)) {
      throw new RedLineError(400, 'INVALID_CAMPAIGN_TITLE', '请填写 1 至 100 字的活动主题');
    }
    if (typeof unlockDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(unlockDate) ||
        !(campaignUnlockAt(unlockDate) > Date.now()) || new Date(unlockDate).toISOString().slice(0, 10) !== unlockDate) {
      throw new RedLineError(400, 'INVALID_UNLOCK_DATE', '请填写未来的有效开启日期（YYYY-MM-DD，北京时间）');
    }
    if (!Number.isSafeInteger(quota) || quota < 1) {
      throw new RedLineError(400, 'INVALID_QUOTA', '活动名额须为正整数');
    }
    const campaign = { id: 'cmp-' + crypto.randomBytes(12).toString('hex'), title: title.trim(), unlockDate, quota };
    atomicJsonWrite(campaignsFile, [campaign, ...readRecords(campaignsFile)]);
    return { ...campaign, sealedCount: 0, remaining: quota };
  }

  function listCampaigns() {
    const counts = new Map();
    for (const { campaignId, ownerConfirmed } of loadCapsules()) {
      if (campaignId && ownerConfirmed === true) counts.set(campaignId, (counts.get(campaignId) || 0) + 1);
    }
    return readRecords(campaignsFile).map(({ id, title, unlockDate, quota }) => {
      const sealedCount = counts.get(id) || 0;
      return { id, title, unlockDate, quota, sealedCount, remaining: quota - sealedCount };
    });
  }

  function dueReminders() {
    const now = Date.now();
    if (!readRecords(campaignsFile).some(c => campaignUnlockAt(c.unlockDate) <= now)) return [];
    return loadCapsules()
      .filter(c => c.campaignId && c.ownerConfirmed === true && !c.remindedAt && Date.parse(c.unlockAt) <= now)
      .map(({ id, campaignId, maskedAlias, deliveredTo = [] }) => ({ id, campaignId, maskedAlias, deliveredTo }));
  }

  function recordReminderDeliveries(deliveries) {
    // Re-read after asynchronous delivery to preserve concurrent seals and consent changes.
    const records = loadCapsules();
    const at = new Date().toISOString();
    for (const record of records) {
      const delivery = deliveries.get(record.id);
      if (!delivery) continue;
      if (delivery.complete) {
        record.remindedAt = at;
        delete record.deliveredTo;
      } else {
        record.deliveredTo = delivery.deliveredTo;
      }
    }
    saveCapsules(records);
  }

  // One budget per capsule across unlock, direct reads, artwork and consent.
  // A high-entropy owner token still lets the owner revoke access during cooldown.
  const failures = new Map();
  function readAuthenticated(capsule, auth) {
    try {
      return revealLetter(capsule, verifyToken(auth.token, capsule.ownerTokenHash) ? { token: auth.token } : { passphrase: auth.passphrase });
    } catch {
      throw new RedLineError(409, 'SEAL_INTEGRITY_FAILED', '无法核对这封信的完整性，已停止开启。');
    }
  }
  function isOwnerAuthenticated(capsule, auth = {}) {
    if (verifyToken(auth.token, capsule.ownerTokenHash)) return true;
    if (typeof auth.passphrase !== 'string' || !auth.passphrase) return false;
    const now = Date.now();
    const last = failures.get(capsule.id);
    const window = last && last.until > now ? last : { count: 0, until: now + 60_000 };
    if (window.count >= 5) {
      const retryAfter = Math.ceil((window.until - now) / 1000);
      throw new RedLineError(429, 'PASSPHRASE_RATE_LIMITED',
        `口令尝试次数过多，请在 ${retryAfter} 秒后再试`, { retryAfter });
    }
    if (verifyPassphrase(auth.passphrase, capsule.passphraseSalt, capsule.passphraseHash)) {
      failures.delete(capsule.id);
      return true;
    }
    window.count++;
    failures.set(capsule.id, window);
    return false;
  }

  /**
   * Safe public metadata summary (contains zero private content for locked capsules).
   */
  function toSafeSealedMeta(capsule) {
    return {
      id: capsule.id,
      sealHash: capsule.sealHash || computeSealHash(capsule.id, capsule.createdAt, capsule.letterText || ''),
      isDemo: Boolean(capsule.isDemo),
      sealYear: capsule.sealYear,
      unlockYear: capsule.unlockYear,
      createdAt: capsule.createdAt,
      unlockAt: capsule.unlockAt,
      visibility: shared(capsule) ? 'public' : 'private',
      publicConsent: shared(capsule),
      ownerConfirmed: Boolean(capsule.ownerConfirmed),
      locked: !shared(capsule),
    };
  }

  /**
   * Full readable payload (ONLY returned when owner is authenticated OR capsule has explicit publicConsent === true).
   */
  function toReadableCapsule(capsule, viewerRole) {
    return {
      id: capsule.id,
      sealHash: capsule.sealHash || computeSealHash(capsule.id, capsule.createdAt, capsule.letterText || ''),
      isDemo: Boolean(capsule.isDemo),
      demoHint: capsule.demoHint || null,
      viewerRole,
      ownerOnly: !allowExhibit() || Boolean(capsule.ownerOnly),
      ...(viewerRole === 'owner' && { sealDigest: capsule.sealDigest || sha256(`${capsule.id}|${capsule.createdAt}|${capsule.letterText}`) }),
      ...(viewerRole === 'owner' && capsule.campaignId && { campaignId: capsule.campaignId }),
      title: capsule.title,
      authorAlias: capsule.authorAlias,
      sealYear: capsule.sealYear,
      unlockYear: capsule.unlockYear,
      dateLabel: capsule.dateLabel,
      createdAt: capsule.createdAt,
      unlockAt: capsule.unlockAt,
      elapsedSeconds: capsule.elapsedSeconds,
      tone: capsule.tone,
      toneLabel: capsule.toneLabel,
      moodTag: capsule.moodTag,
      seasonTag: capsule.seasonTag,
      keywords: capsule.keywords,
      ...(viewerRole === 'owner' && { answers: capsule.answers, salutation: capsule.salutation }),
      letterText: capsule.letterText,
      fidelityReport: viewerRole === 'owner' ? capsule.fidelityReport : {
        fidelityScore: capsule.fidelityReport.fidelityScore,
        summary: capsule.fidelityReport.summary,
      },
      ownerConfirmed: Boolean(capsule.ownerConfirmed),
      ownerConfirmedAt: capsule.ownerConfirmedAt,
      visibility: shared(capsule) ? 'public' : 'private',
      publicConsent: shared(capsule),
      publicConsentAt: shared(capsule) ? capsule.publicConsentAt : null,
      ...(viewerRole === 'owner' && { publicConsentStatement: capsule.publicConsentStatement }),
      locked: false,
    };
  }

  /**
   * Red Line #2: Persist a new capsule ONLY after explicit owner confirmation.
   * Red Line #1: Every newly sealed capsule defaults strictly to visibility: "private", publicConsent: false.
   */
  function sealCapsule(payload = {}, requestMeta = {}) {
    if (payload.ownerConfirmed !== true) {
      appendAudit({
        action: 'UNCONFIRMED_SAVE_BLOCKED',
        capsuleId: 'draft-unconfirmed',
        statusCode: 403,
        allowed: false,
        ip: requestMeta.ip || 'local',
        path: requestMeta.path || '/api/capsules',
        reason: '红线拦截：未获本人点击确认（ownerConfirmed !== true），拒绝写入正式胶囊库及生成 NFC 卡',
      });
      throw new RedLineError(
        403,
        'OWNER_CONFIRMATION_REQUIRED',
        '红线拦截：必须经本人核对信件并勾选/点击「本人确认并封存」后才可保存与生成 NFC 卡'
      );
    }

    const passphrase = typeof payload.passphrase === 'string' ? payload.passphrase.trim() : '';
    if (passphrase.length < 4) {
      throw new RedLineError(
        400,
        'PASSPHRASE_TOO_SHORT',
        '请设置至少 4 位的本人私密口令，用于保护时间胶囊内容仅本人可见'
      );
    }

    const letterText = String(payload.letterText || '').trim();
    if (letterText.length < 10) {
      throw new RedLineError(400, 'LETTER_EMPTY', '信件正文不能为空，请先完成引导整理或输入写给十年后的话');
    }

    const answers = payload.answers || {};
    const submitted = [letterText, payload.authorAlias, payload.salutation, payload.title, payload.toneLabel,
      JSON.stringify(answers), JSON.stringify(payload.keywords || [])];
    if (submitted.some(text => inspectRedLines(text).blocked)) {
      throw new RedLineError(403, 'REDLINE_BLOCKED', '信件或访谈中有需保护的内容，请去掉敏感信息后再确认。');
    }
    const keywords = Array.isArray(payload.keywords) && payload.keywords.length > 0
      ? payload.keywords.slice(0, 3)
      : (Array.isArray(answers.step3_keywords) ? answers.step3_keywords.slice(0, 3) : ['从容', '好奇', '留白']);

    const fidelityReport = evaluateFidelity(letterText, {
      step1_moment: answers.step1_moment || '',
      step2_smallThing: answers.step2_smallThing || '',
      step3_keywords: keywords,
      step4_question: answers.step4_question || '',
    });

    const now = new Date();
    const sealYear = now.getFullYear();
    // Single-instance store: quota check and append share one synchronous write path.
    const capsules = loadCapsules();
    const key = requestMeta.idempotencyKey;
    if (key && !/^[A-Za-z0-9._:-]{12,128}$/.test(key)) {
      throw new RedLineError(400, 'INVALID_IDEMPOTENCY_KEY', '封存凭据格式不正确，请重试。');
    }
    const receipt = key && {
      key: sha256(key),
      signature: crypto.createHmac('sha256', key).update(JSON.stringify(payload)).digest('hex'),
    };
    const previous = receipt && capsules.find(c => c.receipt?.key === receipt.key);
    if (previous) {
      if (previous.receipt.signature !== receipt.signature || !isOwnerAuthenticated(previous, { passphrase })) {
        throw new RedLineError(409, 'SEAL_CONFLICT', '这次封存的内容已变化，请重新核对后确认。');
      }
      const existing = readAuthenticated(previous, { passphrase });
      return { capsule: toReadableCapsule(existing, 'owner'), ownerToken: existing.ownerToken, replayed: true };
    }
    let campaign;
    if (payload.campaignId != null) {
      campaign = readRecords(campaignsFile).find(c => c.id === payload.campaignId);
      if (!campaign) throw new RedLineError(404, 'CAMPAIGN_NOT_FOUND', '活动不存在');
      if (campaignUnlockAt(campaign.unlockDate) <= now) {
        throw new RedLineError(409, 'CAMPAIGN_CLOSED', '活动已到开启日，不能继续封存');
      }
      const count = capsules.filter(c => c.campaignId === campaign.id && c.ownerConfirmed === true).length;
      if (count >= campaign.quota) throw new RedLineError(409, 'CAMPAIGN_FULL', '活动名额已满');
    }
    const unlockYear = campaign ? Number(campaign.unlockDate.slice(0, 4)) : sealYear + 10;
    const unlockAt = campaign ? campaignUnlockAt(campaign.unlockDate) : new Date(now);
    if (!campaign) unlockAt.setFullYear(unlockYear);

    const id = generateCapsuleId();
    const createdAt = now.toISOString();
    const sealHash = computeSealHash(id, createdAt, letterText);
    const salt = crypto.randomBytes(16).toString('hex');
    const ownerToken = generateOwnerToken();

    // Red Line #1: ALWAYS default to visibility: "private", publicConsent: false upon sealing!
    const capsule = {
      id,
      ...(campaign && { campaignId: campaign.id, maskedAlias: '写信人·' + crypto.randomBytes(5).toString('hex') }),
      sealHash,
      sealDigest: sha256(`${id}|${createdAt}|${letterText}`),
      // Personal letters are never publishable. Only the old explicit opt-in workflow
      // retains its separate, authenticated second grant in noncommercial rooms.
      ownerOnly: Boolean(!allowExhibit() || payload.ownerOnly !== undefined ||
        !(payload.visibility === 'public' && payload.publicConsent === true)),
      ...(receipt && { receipt }),
      isDemo: false,
      title: String(payload.title || `写给 ${unlockYear} 年的自己`).trim(),
      salutation: String(payload.salutation || `亲爱的 ${unlockYear} 年的我`).trim(),
      authorAlias: String(payload.authorAlias || `${sealYear} 年的自己`).trim(),
      sealYear,
      unlockYear,
      dateLabel: `${sealYear} 年 ${now.getMonth() + 1} 月 ${now.getDate()} 日`,
      createdAt,
      unlockAt: unlockAt.toISOString(),
      elapsedSeconds: Math.max(0, Number(payload.elapsedSeconds || 0)),
      tone: String(payload.tone || 'warm'),
      toneLabel: String(payload.toneLabel || '温柔娓娓道来'),
      moodTag: String(payload.moodTag || 'warm'),
      seasonTag: String(payload.seasonTag || 'autumn'),
      keywords,
      answers,
      letterText,
      fidelityReport,
      ownerConfirmed: true,
      ownerConfirmedAt: now.toISOString(),
      visibility: 'private',
      publicConsent: false,
      publicConsentAt: null,
      publicConsentStatement: null,
      passphraseSalt: salt,
      passphraseHash: hashPassphrase(passphrase, salt),
      ownerTokenHash: sha256(ownerToken),
    };

    capsules.unshift(protectLetter(capsule, passphrase, ownerToken));
    saveCapsules(capsules);

    appendAudit({
      action: 'CAPSULE_SEALED_PRIVATE',
      capsuleId: id,
      statusCode: 201,
      allowed: true,
      ip: requestMeta.ip || 'local',
      path: requestMeta.path || '/api/capsules',
      reason: '本人已确认并封存时间胶囊，默认设为私密（visibility: private, publicConsent: false）',
    });

    return {
      capsule: toReadableCapsule(capsule, 'owner'),
      ownerToken,
      ...(campaign && { notification: { campaignId: campaign.id, maskedAlias: capsule.maskedAlias } }),
    };
  }

  function findById(id) {
    return loadCapsules().find((c) => c.id === id) || null;
  }

  /**
   * Read capsule with strict privacy isolation.
   */
  function readCapsule(id, auth = {}, requestMeta = {}) {
    const capsule = findById(id);
    if (!capsule) {
      throw new RedLineError(404, 'CAPSULE_NOT_FOUND', '未找到对应的时间胶囊');
    }

    const ownerAuthed = isOwnerAuthenticated(capsule, auth);
    if (ownerAuthed) {
      appendAudit({
        action: 'OWNER_READ_AUTHORIZED',
        capsuleId: id,
        statusCode: 200,
        allowed: true,
        ip: requestMeta.ip || 'local',
        path: requestMeta.path || `/api/capsules/${id}`,
        reason: '本人凭证/口令校验通过，允许读取胶囊全文',
      });
      return toReadableCapsule(readAuthenticated(capsule, auth), 'owner');
    }

    if (shared(capsule)) {
      return toReadableCapsule(capsule, 'public_visitor');
    }

    // Red Line #1 hard block!
    appendAudit({
      action: 'UNAUTHORIZED_PRIVATE_READ_BLOCKED',
      capsuleId: id,
      statusCode: 403,
      allowed: false,
      ip: requestMeta.ip || 'local',
      path: requestMeta.path || `/api/capsules/${id}`,
      reason: '红线拦截：未提供有效本人私密口令/凭证，且胶囊未获本人公开同意，拒绝返回正文',
    });
    throw new RedLineError(
      403,
      'PRIVATE_CAPSULE_ACCESS_DENIED',
      '红线拦截：该时间胶囊为私密内容，仅本人凭私密口令或专属凭证可见，未授权访问已记入隐私审计日志'
    );
  }

  /**
   * Public plaza list: ONLY capsules with visibility === "public" AND publicConsent === true.
   */
  function listPublicCapsules() {
    return loadCapsules()
      .filter(shared)
      .map((c) => ({
        id: c.id,
        isDemo: Boolean(c.isDemo),
        demoHint: c.demoHint || null,
        title: c.title,
        authorAlias: c.authorAlias,
        sealYear: c.sealYear,
        unlockYear: c.unlockYear,
        dateLabel: c.dateLabel,
        toneLabel: c.toneLabel,
        moodTag: c.moodTag,
        seasonTag: c.seasonTag,
        keywords: c.keywords,
        excerpt: `${c.letterText.slice(0, 72)}${c.letterText.length > 72 ? '…' : ''}`,
        visibility: c.visibility,
        publicConsent: true,
        publicConsentAt: c.publicConsentAt,
      }));
  }

  /**
   * Public plaza detail / share preview: returns HTTP 403 if NOT explicitly publicConsent === true.
   */
  function readPublicCapsule(id, requestMeta = {}) {
    const capsule = findById(id);
    if (!capsule) {
      throw new RedLineError(404, 'CAPSULE_NOT_FOUND', '未找到对应的时间胶囊');
    }
    if (!shared(capsule)) {
      appendAudit({
        action: 'UNAUTHORIZED_PUBLIC_PREVIEW_BLOCKED',
        capsuleId: id,
        statusCode: 403,
        allowed: false,
        ip: requestMeta.ip || 'local',
        path: requestMeta.path || `/api/public/capsules/${id}`,
        reason: '红线拦截：尝试通过公开广场/分享预览读取私密胶囊（publicConsent !== true），返回 HTTP 403',
      });
      throw new RedLineError(
        403,
        'PUBLIC_CONSENT_REQUIRED',
        '红线拦截：该胶囊未经本人明确授权同意公开（publicConsent !== true），禁止公开展示或分享预览'
      );
    }
    return toReadableCapsule(capsule, 'public_visitor');
  }

  /**
   * Unlock a private capsule with passphrase and return full content + verified owner status.
   */
  function unlockCapsule(id, passphrase, requestMeta = {}) {
    const capsule = findById(id);
    if (!capsule) {
      throw new RedLineError(404, 'CAPSULE_NOT_FOUND', '未找到对应的时间胶囊');
    }
    if (!isOwnerAuthenticated(capsule, { passphrase })) {
      appendAudit({
        action: 'UNLOCK_FAILED_WRONG_PASSPHRASE',
        capsuleId: id,
        statusCode: 403,
        allowed: false,
        ip: requestMeta.ip || 'local',
        path: requestMeta.path || `/api/capsules/${id}/unlock`,
        reason: '红线拦截：私密口令校验未通过，拒绝启封胶囊正文',
      });
      throw new RedLineError(403, 'INVALID_PASSPHRASE', '私密口令不正确，无法启封此封时间胶囊');
    }

    appendAudit({
      action: 'OWNER_UNLOCK_SUCCESS',
      capsuleId: id,
      statusCode: 200,
      allowed: true,
      ip: requestMeta.ip || 'local',
      path: requestMeta.path || `/api/capsules/${id}/unlock`,
      reason: '本人私密口令校验通过，已启封胶囊正文与纪念配图',
    });

    return toReadableCapsule(readAuthenticated(capsule, { passphrase }), 'owner');
  }

  /**
   * Owner-only explicit visibility & public consent toggle.
   */
  function updateVisibility(id, payload = {}, auth = {}, requestMeta = {}) {
    const capsules = loadCapsules();
    const idx = capsules.findIndex((c) => c.id === id);
    if (idx === -1) {
      throw new RedLineError(404, 'CAPSULE_NOT_FOUND', '未找到对应的时间胶囊');
    }
    const capsule = capsules[idx];

    if (!isOwnerAuthenticated(capsule, auth)) {
      appendAudit({
        action: 'UNAUTHORIZED_VISIBILITY_CHANGE_BLOCKED',
        capsuleId: id,
        statusCode: 403,
        allowed: false,
        ip: requestMeta.ip || 'local',
        path: requestMeta.path || `/api/capsules/${id}/visibility`,
        reason: '红线拦截：非本人或未提供有效口令/凭证，禁止修改胶囊公开状态',
      });
      throw new RedLineError(403, 'OWNER_AUTH_REQUIRED', '红线拦截：仅本人凭私密口令或专属凭证可修改公开授权状态');
    }

    const readable = readAuthenticated(capsule, auth);
    if (payload.visibility === 'public' && (!allowExhibit() || capsule.ownerOnly)) {
      throw new RedLineError(403, 'OWNER_ONLY', '这封信只允许本人开启，不能公开。');
    }
    const nextVisibility = payload.visibility === 'public' ? 'public' : 'private';
    if (nextVisibility === 'public') {
      if (payload.publicConsent !== true) {
        appendAudit({
          action: 'MISSING_EXPLICIT_CONSENT_BLOCKED',
          capsuleId: id,
          statusCode: 403,
          allowed: false,
          ip: requestMeta.ip || 'local',
          path: requestMeta.path || `/api/capsules/${id}/visibility`,
          reason: '红线拦截：未提交本人明确公开同意标识（publicConsent === true），拒绝公开',
        });
        throw new RedLineError(
          403,
          'EXPLICIT_PUBLIC_CONSENT_REQUIRED',
          '红线拦截：公开展示必须经本人明确同意（publicConsent === true）'
        );
      }
      capsule.visibility = 'public';
      capsule.publicConsent = true;
      capsule.publicConsentAt = new Date().toISOString();
      capsule.publicConsentStatement =
        String(payload.consentStatement || '本人明确同意将此封时间胶囊公开展示于 Mark印时光广场，并知晓随时可撤回公开授权。').trim();

      appendAudit({
        action: 'PUBLIC_CONSENT_GRANTED',
        capsuleId: id,
        statusCode: 200,
        allowed: true,
        ip: requestMeta.ip || 'local',
        path: requestMeta.path || `/api/capsules/${id}/visibility`,
        reason: '本人已验密并明确签署公开同意授权，胶囊现可在公开广场展示',
      });
    } else {
      capsule.visibility = 'private';
      capsule.publicConsent = false;
      capsule.publicConsentAt = null;
      capsule.publicConsentStatement = null;

      appendAudit({
        action: 'PUBLIC_CONSENT_REVOKED',
        capsuleId: id,
        statusCode: 200,
        allowed: true,
        ip: requestMeta.ip || 'local',
        path: requestMeta.path || `/api/capsules/${id}/visibility`,
        reason: '本人已撤回公开授权，胶囊恢复为严格私密（visibility: private）',
      });
    }

    setLegacyExcerpt(capsule, nextVisibility === 'public' ? readable : null);
    capsules[idx] = capsule;
    saveCapsules(capsules);
    return toReadableCapsule(readAuthenticated(capsule, auth), 'owner');
  }

  /**
   * Safe page metadata for /capsule/:id (NEVER returns letterText or private fields when private!).
   */
  function getSafeCapsuleHeader(id) {
    const capsule = findById(id);
    if (!capsule) return null;
    if (shared(capsule)) {
      return {
        exists: true,
        locked: false,
        meta: toSafeSealedMeta(capsule),
        publicCapsule: toReadableCapsule(capsule, 'public_visitor'),
      };
    }
    return {
      exists: true,
      locked: true,
      meta: toSafeSealedMeta(capsule),
      publicCapsule: null,
    };
  }

  function getAuditLogs(capsuleId = null, limit = 50) {
    const logs = loadAudit();
    const filtered = capsuleId ? logs.filter((l) => l.capsuleId === capsuleId) : logs;
    return filtered.slice(0, limit);
  }

  function getStats() {
    const capsules = loadCapsules();
    const logs = loadAudit();
    return {
      totalSealedCapsules: capsules.length,
      privateCapsules: capsules.filter((c) => !shared(c)).length,
      publicConsentedCapsules: capsules.filter(shared).length,
      blockedRedLineAttempts: logs.filter((l) => l.allowed === false).length,
    };
  }

  /**
   * 管理员/第三方公证台账：严格白名单脱敏映射，绝不返回 letterText/title/authorAlias/keywords/answers。
   */
  function listAdminLedger() {
    return loadCapsules().map((c) => {
      const meta = toSafeSealedMeta(c);
      return {
        id: meta.id,
        sealHash: meta.sealHash,
        sealYear: meta.sealYear,
        unlockYear: meta.unlockYear,
        createdAt: meta.createdAt,
        unlockAt: meta.unlockAt,
        visibility: meta.visibility,
        publicConsent: meta.publicConsent,
        ownerConfirmed: meta.ownerConfirmed,
        locked: meta.locked,
      };
    });
  }

  return {
    createCampaign,
    listCampaigns,
    dueReminders,
    recordReminderDeliveries,
    sealCapsule,
    readCapsule,
    readPublicCapsule,
    listPublicCapsules,
    listAdminLedger,
    unlockCapsule,
    updateVisibility,
    getSafeCapsuleHeader,
    getAuditLogs,
    getStats,
    findById,
    appendAudit,
  };
}
