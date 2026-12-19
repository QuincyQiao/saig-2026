import { stateFiles, writeTogether } from '../sqlite-store.mjs';
import fs from 'node:fs/promises';
import {checkEventPurpose} from './event-brief.mjs';
import {canJoin,isOpen,schedule,dueStage,inAppMessage,passPublicFields} from './event-flow.mjs';
import path from 'node:path';
import crypto from 'node:crypto';
import { buildSeedDataset } from './seeds.mjs';
import { generateActivityPlan, generateActivityPlanAsync, getDefaultPosterStyle } from './generator.mjs';
import {
  generateScopeToken,validateReminderMessage,
  computeScopedContactHash,
  maskContact,
  createAuditEntry,
  ticketPrefixFor
} from './isolation.mjs';
import { parseCsv, extractDeclaredActivityId, parseCheckInCell } from './csv.mjs';

/**
 * 进程内按键串行锁：同一活动的报名 / 签到 / 提醒 / 导入读改写严格排队，
 * 杜绝并发请求同时读到「还有余位」导致超卖或互相覆盖。
 */
export class KeyedMutex {
  constructor() {
    this.tails = new Map();
  }

  async run(key, fn) {
    const prev = this.tails.get(key) || Promise.resolve();
    let release;
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    const tail = prev.then(() => gate);
    this.tails.set(key, tail);
    await prev;
    try {
      return await fn();
    } finally {
      release();
      if (this.tails.get(key) === tail) this.tails.delete(key);
    }
  }
}

function httpError(status, code, message, extra = {}) {
  const err = new Error(message);
  err.status = status;
  err.code = code;
  Object.assign(err, extra);
  return err;
}

/**
 * 每场活动使用独立的名单和提醒记录，所有写入带版本校验。
 * 路径用于隔离场次和首次导入旧数据，业务数据以 SQLite 为准。
 */
export class ActivityStore {
  constructor(dataDir) {
    this.dataDir = dataDir;
    this.table = stateFiles(dataDir);
    this.activitiesFile = path.join(dataDir, 'activities.json');
    this.registrationsDir = path.join(dataDir, 'registrations');
    this.auditFile = path.join(dataDir, 'audit.json');
    this.initialized = false;
    this.mutex = new KeyedMutex();
    this._initPromise = null;
  }

  async init() {
    if (this.initialized) return;
    if (!this._initPromise) {
      this._initPromise = this._doInit().catch((err) => {
        this._initPromise = null;
        throw err;
      });
    }
    return this._initPromise;
  }

  _bucketLock(activityId, fn) {
    return this.mutex.run(`bucket:${activityId}`, fn);
  }

  async _doInit() {
    await fs.mkdir(this.registrationsDir, { recursive: true });

    if (this.table(this.activitiesFile).read()===undefined) {
      const seed = buildSeedDataset();
      const audit=[
        createAuditEntry({
          activityId: 'SYSTEM',
          action: 'INIT_ISOLATED_BUCKETS',
          outcome: 'ALLOWED',
          code: 'SCOPED_STORAGE_READY',
          detail: `初始化 ${seed.activities.length} 个江岸文化活动独立隔离存储桶，样例报名者全部为虚拟体验者。`,
          actor: 'system'
        })
      ];
      try {
        writeTogether([
          [this.table(this.activitiesFile),seed.activities,0],
          [this.table(this.auditFile),audit,0],
          ...Object.entries(seed.registrationsByActivity).map(([id,data])=>[this.table(this._regFilePath(id)),data,0])
        ]);
      } catch(e) {
        if(e.code!=='STORE_CONFLICT'||!this.table(this.activitiesFile).read()) throw e;
      }
    }
    this.initialized = true;
  }

  _regFilePath(activityId) {
    // 严格校验 activityId，防止路径穿越
    const safeId = String(activityId || '').replace(/[^a-zA-Z0-9_-]/g, '');
    if (!safeId || safeId !== activityId) {
      throw new Error('Invalid activityId');
    }
    return path.join(this.registrationsDir, `${safeId}.json`);
  }

  _readJson(filePath, fallback) {
    return this.table(filePath).read(fallback);
  }

  _writeJson(filePath, data) {
    this.table(filePath).write(data);
  }

  _commitBucket(bucket, entry, guards=[]) {
    const audit=this.table(this.auditFile);
    const list=audit.read([]);
    list.unshift(createAuditEntry(entry));
    list.length=Math.min(list.length,500);
    writeTogether([[this.table(this._regFilePath(bucket.activityId)),bucket],[audit,list]],guards);
  }

  _statsFor(act, bucket) {
    const regs = bucket.registrations || [];
    return {
      registeredCount: regs.length,
      checkedInCount: regs.filter((r) => r.checkedIn).length,
      remainingSlots: Math.max(0, Number(act.capacity) - regs.length),
      reminderBatches: (bucket.reminders || []).length,
      publicViews: Number(bucket.publicViews) || 0
    };
  }

  async listActivities() {
    await this.init();
    const activities = await this._readJson(this.activitiesFile, []);
    // 仅附加每个活动聚合计数（不暴露任何报名明细，确保列表层面最小化数据）
    const enriched = [];
    for (const act of activities) {
      const bucket = await this._readBucket(act.id);
      enriched.push({ ...act, stats: this._statsFor(act, bucket) });
    }
    return enriched;
  }

  async getActivity(activityId) {
    await this.init();
    const activities = await this._readJson(this.activitiesFile, []);
    const act = activities.find((a) => a.id === activityId);
    if (!act) return null;
    const bucket = await this._readBucket(act.id);
    return { ...act, stats: this._statsFor(act, bucket) };
  }

  async createActivity(input, { env = process.env,draft=true } = {}) {
    checkEventPurpose(input);
    await this.init();
    const title = String(input.title || '').trim();
    const dateText = String(input.dateText || '').trim();
    const location = String(input.location || '').trim();
    const capacity = Math.max(5, Math.min(200, Number(input.capacity) || 24));
    const host = String(input.host || '江岸区墨以文化').trim() || '江岸区墨以文化';
    const customNotes = String(input.customNotes || '').trim();
    const subtitle = String(input.subtitle || '').trim();

    if (!title || !dateText || !location) {
      const err = new Error('请填写完整的活动主题、时间与地点。');
      err.status = 400;
      err.code = 'VALIDATION_ERROR';
      throw err;
    }

    const plan = await generateActivityPlanAsync(
      {
        title,
        subtitle,
        dateText,
        location,
        capacity,
        category: input.category || '',
        host,
        customNotes,
        budget: input.budget || '',
        audience: input.audience || '',
        repeat: Number.isSafeInteger(input.repeat)?input.repeat:0,
        preferLocal: Boolean(input.preferLocal)
      },
      { env }
    );

    const suffix = crypto.randomBytes(2).toString('hex');
    const id = `act-${Date.now().toString(36)}-${suffix}`;
    const scopeToken = generateScopeToken(id);
    const posterStyle = ['magazine', 'exhibition', 'market'].includes(input.posterStyle)
      ? input.posterStyle
      : getDefaultPosterStyle(plan.category);

    const activity = {
      id,
      title,
      subtitle: plan.subtitle,
      dateText,
      location,
      capacity,
      category: plan.category,
      posterStyle,
      host,
      scopeToken,
      // 凭证号前缀取随机段，避免同一时段新建的活动凭证号前缀相同而互相混淆
      ticketPrefix: suffix.toUpperCase(),
      status: 'active',
      publication:draft?{state:'draft'}:{state:'sample'},sample:!draft,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      plan,
      summaryNote: ''
    };

    await this.mutex.run('activities', async () => {
      const activities = await this._readJson(this.activitiesFile, []);
      activities.unshift(activity);
      writeTogether([
        [this.table(this._regFilePath(id)),{activityId:id,publicViews:0,registrations:[],reminders:[]},0],
        [this.table(this.activitiesFile),activities]
      ]);
    });

    await this.appendAudit({
      activityId: id,
      action: 'CREATE_ACTIVITY',
      outcome: 'ALLOWED',
      code: 'ACTIVITY_CREATED',
      detail: `新建活动「${title}」，已分配独立隔离存储桶与专属 scopeToken。`
    });

    return {
      ...activity,
      stats: {
        registeredCount: 0,
        checkedInCount: 0,
        remainingSlots: capacity,
        reminderBatches: 0,
        publicViews: 0
      }
    };
  }

  async publish(activityId, version) {
    await this.init();
    await this.mutex.run('activities',async()=>{
      const list=await this._readJson(this.activitiesFile,[]);
      const row=list.find(x=>x.id===activityId);
      if(!row)throw httpError(404,'ACTIVITY_NOT_FOUND','活动不存在');
      if(row.sample)throw httpError(409,'DEMO_ONLY','样例仅供预览，请从样例新建活动。');
      if(row.publication?.state==='published' && row.publication.version===version)return;
      if(!version||row.updatedAt!==version)throw httpError(409,'VERSION_CHANGED','内容已更新，请重新核对后发布。');
      const slot=schedule(row.dateText);
      if(!(slot?.start>Date.now()))throw httpError(422,'INVALID_TIME','请核对尚未开始的场次日期、星期和时间。');
      const venue=v=>v.normalize('NFKC').replace(/\s/g,'');
      for(const other of list){
        if(other.id===row.id || other.publication?.state!=='published' || venue(other.location)!==venue(row.location))continue;
        const prev=schedule(other.dateText);
        if(prev && slot.start<prev.start+Math.max(1,prev.duration)*60000 && prev.start<slot.start+Math.max(1,slot.duration)*60000)
          throw httpError(409,'VENUE_CONFLICT','同场地的已发布活动与本场时间重叠，请先调整时间或地点。');
      }
      const valid=validateReminderMessage(inAppMessage(row),row);
      if(!valid.ok)throw httpError(403,valid.code,'活动信息含有其他场次或营销内容，请修改。');
      const at=new Date().toISOString();
      row.publication={state:'published',at,version};
      row.updatedAt=at;
      await this._writeJson(this.activitiesFile,list);
      await this.appendAudit({activityId,action:'PUBLISH',outcome:'ALLOWED',code:'PUBLISHED',detail:'主办方已确认本场公开招募和票内提醒。'});
    });
    return this.getActivity(activityId);
  }

  async updateActivity(activityId, patch) {
    checkEventPurpose(patch);
    await this.init();
    const found = await this.mutex.run('activities', async () => {
      const activities = await this._readJson(this.activitiesFile, []);
      const idx = activities.findIndex((a) => a.id === activityId);
      if (idx === -1) return false;
      // 名额下调不得低于已报名人数（防止已确认名额被挤出）
      const bucket=await this._readBucket(activityId);
      const registered = bucket.registrations.length;
      if (patch.capacity!==undefined && Number(patch.capacity)<registered)
        throw httpError(422,'CAPACITY_BELOW_REGISTERED','名额不能低于本场已报名人数。');
      activities[idx] = this._applyPatch(activities[idx], patch, registered);
      this.table(this.activitiesFile).write(activities,undefined,[this.table(this._regFilePath(activityId)).guard(bucket)]);
      return true;
    });
    return found ? this.getActivity(activityId) : null;
  }

  _applyPatch(current, patch, registered = 0) {
    if(patch.plan){
      const keys=['coreValue','targetAudience'];
      const {positioning,copywriting}=patch.plan;
      const values=[...keys.map(k=>positioning?.[k]),copywriting?.xiaohongshu?.title,
        copywriting?.xiaohongshu?.body,copywriting?.moments?.body];
      if(values.some(x=>typeof x!=='string'||!x.trim()))throw httpError(422,'MISSING_COPY','活动定位、受众与宣传文案均需要填写。');
      for(const value of values)passPublicFields({title:value});
      if(values.slice(-2).some(x=>!/(?:AI|人工智能)/i.test(x)||!/(?:仅用于|仅限|仅供)(?:本场|本次|本)活动/.test(x)))
        throw httpError(422,'DISCLOSURE_REQUIRED','两份文案都须保留 AI 标识和本次活动用途说明。');
      const plan=structuredClone(current.plan);
      for(const k of keys)plan.positioning[k]=positioning[k];
      plan.copywriting.xiaohongshu={title:copywriting.xiaohongshu.title,body:copywriting.xiaohongshu.body};
      plan.copywriting.moments.body=copywriting.moments.body;
      patch={...patch,plan};
    }
    const updated = {
      ...current,
      artUrl:/^\.\/art\/24-(?:salon-lhuangpi|bayi-study|riverfront-market)\.jpg$/.test(patch.artUrl)?patch.artUrl:current.artUrl,
      title: patch.title !== undefined ? String(patch.title).trim() || current.title : current.title,
      subtitle: patch.subtitle !== undefined ? String(patch.subtitle).trim() : current.subtitle,
      dateText: patch.dateText !== undefined ? String(patch.dateText).trim() || current.dateText : current.dateText,
      location: patch.location !== undefined ? String(patch.location).trim() || current.location : current.location,
      capacity:
        patch.capacity !== undefined
          ? Math.max(5, registered, Math.min(200, Number(patch.capacity) || current.capacity))
          : current.capacity,
      posterStyle: ['magazine', 'exhibition', 'market'].includes(patch.posterStyle) ? patch.posterStyle : current.posterStyle,
      summaryNote: patch.summaryNote !== undefined ? String(patch.summaryNote) : current.summaryNote,
      plan: patch.plan ? { ...current.plan, ...patch.plan } : current.plan,
      updatedAt: new Date().toISOString()
    };

    // 严禁通过更新接口篡改 id 或 scopeToken
    updated.id = current.id;
    updated.scopeToken = current.scopeToken;
    if (current.ticketPrefix) updated.ticketPrefix = current.ticketPrefix;
    const revised=['title','subtitle','location','dateText','capacity'].some(k=>updated[k]!==current[k]);
    if(revised)updated.plan=generateActivityPlan({...updated,category:''});
    if(current.publication?.state==='published'&&(revised||['plan','posterStyle','artUrl'].some(k=>updated[k]!==current[k]))){
      if(registered)throw httpError(409,'ALREADY_REGISTERED','已有报名，请勿更改本场时间、地点或活动内容。');
      updated.publication={state:'draft'};
    }
    return updated;
  }

  async _readBucket(activityId) {
    try {
      const fp = this._regFilePath(activityId);
      const data = await this._readJson(fp, null);
      if(data && data.activityId!==activityId)throw httpError(409,'BUCKET_MISMATCH','活动与名单不匹配，已停止操作。');
      if (data && data.activityId === activityId) {
        data.registrations = Array.isArray(data.registrations) ? data.registrations : [];
        data.reminders = Array.isArray(data.reminders) ? data.reminders : [];
        data.publicViews = Number(data.publicViews) || 0;
        return data;
      }
    } catch (error) {if(error.message!=='Invalid activityId')throw error}
    return { activityId, publicViews: 0, registrations: [], reminders: [] };
  }

  /**
   * 仅在通过红线隔离校验后由路由层调用，读取单活动报名名单与提醒日志
   */
  async getScopedBucket(activityId) {
    await this.init();
    return this._readBucket(activityId);
  }

  /**
   * 仅查询单张电子票状态与本场已发提醒（严格隔离单活动单票，绝不返回其他报名者信息）
   */
  async getPublicTicketStatus(activityId, ticketCode) {
    await this.init();
    const activity = await this.getActivity(activityId);
    if (!activity) return { status: 'ACTIVITY_NOT_FOUND' };
    const code = String(ticketCode || '').trim().toUpperCase();
    if (!code) return { status: 'TICKET_NOT_FOUND', activity };

    const bucket = await this._readBucket(activityId);
    const reg = bucket.registrations.find(
      (r) => String(r.ticketCode || '').trim().toUpperCase() === code
    );
    if (!reg) return { status: 'TICKET_NOT_FOUND', activity };

    // 仅保留本场提醒文本与时点，剥离 receipts 防止泄露他人信息
    const reminders = (bucket.reminders || [])
      .filter((b) => {
        if (!Array.isArray(b.receipts) || b.receipts.length === 0) return false;
        return b.receipts.some(
          (rc) =>
            (rc.registrationId && rc.registrationId === reg.id) ||
            (rc.ticketCode && String(rc.ticketCode).trim().toUpperCase() === code)
        );
      })
      .map((b) => ({
        id: b.id,
        timing: b.timing,
        timingLabel: b.timingLabel,
        message: b.message,
        sentAt: b.sentAt
      }));

    return {
      status: 'OK',
      activity: {
        id: activity.id,
        title: activity.title,
        subtitle: activity.subtitle,
        dateText: activity.dateText,
        location: activity.location,
        host: activity.host
      },
      ticket: {
        ticketCode: reg.ticketCode,
        name: reg.name,
        contactMasked: reg.contactMasked,
        checkedIn: Boolean(reg.checkedIn),
        checkInType: reg.checkInType || null,
        checkedInAt: reg.checkedInAt || null,
        createdAt: reg.createdAt,
        consentCurrentActivityOnly: Boolean(reg.consentCurrentActivityOnly)
      },
      reminders
    };
  }

  /**
   * 公开 H5 报名提交（带严格授权校验、名额上限校验、单活动内防重校验）
   */
  async submitRegistration(activityId, payload) {
    await this.init();
    const activity = await this.getActivity(activityId);
    if (!activity) {
      const err = new Error('活动不存在或已下线。');
      err.status = 404;
      err.code = 'ACTIVITY_NOT_FOUND';
      throw err;
    }

    if(!isOpen(activity))throw httpError(404,'NOT_PUBLISHED','本场尚未开放报名。');
    // 红线硬校验：必须明确勾选「仅授权用于本次活动通知」
    if (payload.consentCurrentActivityOnly !== true) {
      await this.appendAudit({
        activityId,
        action: 'SUBMIT_REGISTRATION',
        outcome: 'BLOCKED',
        code: 'CONSENT_REQUIRED',
        detail: '报名提交被拒绝：未勾选「仅授权用于本次活动通知」。',
        actor: 'participant'
      });
      const err = new Error('请先勾选「仅授权用于本次活动通知」，确认后方可提交报名。');
      err.status = 400;
      err.code = 'CONSENT_REQUIRED';
      throw err;
    }

    const rawName = String(payload.name || '').trim();
    if(rawName.length>48||String(payload.contact||'').length>128)throw httpError(422,'TOO_LONG','称呼或联系方式过长。');
    if(/(?:1[3-9][0-9]{9}|[\w.+-]+@[\w.-]+|[0-9]{16,}|[\r\n\t])/.test(rawName+String(payload.note||'')))
      throw httpError(422,'PRIVATE_DETAILS','请勿在称呼或备注中填写联系方式等隐私信息。');
    const rawContact = String(payload.contact || '').normalize('NFKC').trim();
    const note = String(payload.note || '').trim().slice(0, 120);
    passPublicFields({title:rawName,customNotes:note});

    if (!rawName || rawName.length < 2) {
      const err = new Error('请填写至少 2 个字的称呼或昵称。');
      err.status = 400;
      err.code = 'INVALID_NAME';
      throw err;
    }
    if(activity.publication?.state==='published'&&(!/^\+?[\d ()-]{6,25}$/.test(rawContact)||rawContact.replace(/\D/g,'').length<6))
      throw httpError(422,'INVALID_CONTACT','请填写有效的联系电话。');
    if (!rawContact || rawContact.length < 4) {
      const err = new Error('请填写用于本次活动行前提醒的有效联系方式。');
      err.status = 400;
      err.code = 'INVALID_CONTACT';
      throw err;
    }

    return this._bucketLock(activityId, () => this._commitRegistration(activityId, payload, rawName, rawContact, note));
  }

  async _commitRegistration(activityId, payload, rawName, rawContact, note) {
    // 锁内重新读取活动与存储桶：名额判断与写入是原子的，并发请求不会超卖
    const catalog=this.table(this.activitiesFile);
    const list=catalog.read([]);
    const activity=list.find(a=>a.id===activityId);
    if(!activity) throw httpError(404,'ACTIVITY_NOT_FOUND','活动不存在');
    const bucket = await this._readBucket(activityId);
    if(!canJoin(activity))throw httpError(409,'REGISTRATION_CLOSED','本场报名已经结束。');
    const contactHash = computeScopedContactHash(activityId, rawContact);
    // 兼容旧写法存下的哈希；查重先于名额判断，已报名者满员时仍被告知用已有电子票
    const legacyHash = computeScopedContactHash(activityId, rawContact, { legacy: true });
    const duplicate = bucket.registrations.find((r) => r.contactHash === contactHash || r.contactHash === legacyHash);
    if (duplicate) {
      const err = new Error(`您已报名本场活动，请使用已保存的电子票。`);
      err.status = 409;
      err.code = 'DUPLICATE_REGISTRATION';
      throw err;
    }

    if (bucket.registrations.length >= Number(activity.capacity)) {
      await this.appendAudit({
        activityId,
        action: 'SUBMIT_REGISTRATION',
        outcome: 'BLOCKED',
        code: 'CAPACITY_FULL',
        detail: `名额已满（${bucket.registrations.length}/${activity.capacity}），拒绝超额报名。`,
        actor: 'participant'
      });
      throw httpError(409, 'CAPACITY_FULL', `本活动名额已满（上限 ${activity.capacity} 人），无法继续报名。`);
    }

    const isVirtual = activity.publication?.state==='published'?false:payload.isVirtualParticipant !== false;
    const displayName = isVirtual && !rawName.includes('虚拟') ? `${rawName}（虚拟体验者）` : rawName;
    const entropy=crypto.randomBytes(12).toString('hex').toUpperCase();

    const record = {
      id: `reg-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`,
      activityId,
      name: displayName,
      isVirtualParticipant: isVirtual,
      contactMasked: `${maskContact(rawContact)}${isVirtual ? '（虚拟号）' : ''}`,
      contactHash,
      note,
      consentCurrentActivityOnly: true,
      consentText: '已勾选：仅授权用于本次活动签到核验与行前通知，不跨活动复用',
      createdAt: new Date().toISOString(),
      checkedIn: false,
      checkInType: null,
      checkedInAt: null,
      ticketCode: `${ticketPrefixFor(activity)}-${entropy}`
    };

    bucket.registrations.push(record);
    this._commitBucket(bucket,{
      activityId,
      action: 'SUBMIT_REGISTRATION',
      outcome: 'ALLOWED',
      code: 'REGISTRATION_ACCEPTED',
      detail: `新增单活动授权报名：凭证 ${record.ticketCode}，写入本场独立名单（审计日志不记录姓名与联系方式）。`,
      actor: 'participant'
    },[catalog.guard(list)]);

    return {
      registration: record,
      remainingSlots: Math.max(0, Number(activity.capacity) - bucket.registrations.length)
    };
  }

  /**
   * 现场签到（支持按 registrationId 或 ticketCode，严格限定本活动）
   */
  async toggleCheckIn(activityId, input) {
    await this.init();
    return this._bucketLock(activityId, () => this._toggleCheckIn(activityId, input || {}));
  }

  async _toggleCheckIn(activityId, { registrationId, ticketCode, checkedIn = true, checkInType = 'ontime' }) {
    const bucket = await this._readBucket(activityId);
    const target = bucket.registrations.find(
      r=>(registrationId||ticketCode)&&(!registrationId||r.id===registrationId)&&(!ticketCode||r.ticketCode.toUpperCase()===String(ticketCode).trim().toUpperCase())
    );
    if (!target) {
      const err = new Error('未在本活动报名名单中找到对应凭证，严禁核验其他活动凭证。');
      err.status = 404;
      err.code = 'REGISTRATION_NOT_FOUND_IN_ACTIVITY';
      throw err;
    }

    if(typeof checkedIn!=='boolean')throw httpError(422,'BAD_CHECKIN','请确认签到状态。');
    if(target.checkedIn===checkedIn && (!checkedIn || target.checkInType===checkInType))return target;
    target.checkedIn = Boolean(checkedIn);
    target.checkInType = target.checkedIn ? (checkInType === 'late' ? 'late' : 'ontime') : null;
    target.checkedInAt = target.checkedIn ? new Date().toISOString() : null;

    this._commitBucket(bucket,{
      activityId,
      action: 'CHECK_IN',
      outcome: 'ALLOWED',
      code: target.checkedIn ? 'CHECKED_IN' : 'CHECK_IN_REVOKED',
      detail: `凭证 ${target.ticketCode} ${target.checkedIn ? '完成本活动签到' : '取消签到'}。`
    });
    return target;
  }

  /**
   * 记录本活动专属提醒发送回执
   */
  async dispatchDue(activityId,now=Date.now()){
    const activity=await this.getActivity(activityId);
    const timing=dueStage(activity,now);
    if(!timing)return null;
    const message=inAppMessage(activity);
    if(!validateReminderMessage(message,activity).ok)return null;
    return this.recordReminderBatch(activityId,{timing,timingLabel:timing==='before24h'?'行前提醒':'出发提醒',message,automatic:true});
  }

  async recordReminderBatch(activityId, input) {
    await this.init();
    return this._bucketLock(activityId, () => this._recordReminderBatch(activityId, input || {}));
  }

  async _recordReminderBatch(activityId, { timing, timingLabel, message, registrationIds = null,automatic=false }) {
    const bucket = await this._readBucket(activityId);

    // 若指定了 registrationIds，必须全部属于本活动，否则直接红线拦截！
    let targets = bucket.registrations.filter((r) => r.consentCurrentActivityOnly === true);
    if (Array.isArray(registrationIds) && registrationIds.length > 0) {
      const validIds = new Set(bucket.registrations.map((r) => r.id));
      const alien = registrationIds.find((id) => !validIds.has(id));
      if (alien) {
        await this.appendAudit({
          activityId,
          action: 'SEND_REMINDER',
          outcome: 'BLOCKED',
          code: 'CROSS_ACTIVITY_REMINDER_DENIED',
          detail: `红线硬拦截：尝试向非本活动报名者（${alien}）发送提醒！`
        });
        const err = new Error(`红线硬拦截：目标接收者「${alien}」不属于当前活动，禁止跨活动发送提醒！`);
        err.status = 403;
        err.code = 'CROSS_ACTIVITY_REMINDER_DENIED';
        throw err;
      }
      const wanted = new Set(registrationIds);
      targets = targets.filter((r) => wanted.has(r.id));
    }

    if(automatic){
      const previous=new Set(bucket.reminders.filter(row=>row.timing===timing)
        .flatMap(row=>row.receipts||[]).map(rc=>rc.registrationId));
      targets=targets.filter(r=>!r.checkedIn&&!previous.has(r.id));
      if(!targets.length)return null;
    }
    const batch = {
      automatic,
      id: `rem-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`,
      activityId,
      timing: timing || 'before24h',
      timingLabel: timingLabel || '活动前提醒',
      channel: '本场电子票内通知（仅限已授权参与者）',
      message,
      sentAt: new Date().toISOString(),
      recipientCount: targets.length,
      receipts: targets.map((r) => ({
        registrationId: r.id,
        name: r.name,
        ticketCode: r.ticketCode,
        status: 'DELIVERED_SIMULATED'
      }))
    };

    bucket.reminders.unshift(batch);
    this._commitBucket(bucket,{
      activityId,
      action: 'SEND_REMINDER',
      outcome: 'ALLOWED',
      code: 'REMINDER_DISPATCHED',
      detail: `向本活动 ${targets.length} 位已授权体验者写入「${batch.timingLabel}」票内通知。`
    });
    return batch;
  }

  /**
   * 公开报名页访问计数（只记总数，不记访客任何信息），用于复盘「报名转化率」
   */
  async recordPublicView(activityId) {
    await this.init();
    return this._bucketLock(activityId, async () => {
      const bucket = await this._readBucket(activityId);
      bucket.publicViews = (Number(bucket.publicViews) || 0) + 1;
      await this._writeJson(this._regFilePath(activityId), bucket);
      return bucket.publicViews;
    });
  }

  /**
   * 导入签到名单 CSV（线下纸质签到回填）：
   * - 只按凭证号回填本活动已有报名者的签到状态，不新增、不覆盖任何报名人信息；
   * - CSV 用途声明属于其他活动，或混入其他活动前缀凭证号 → 整单拒绝（红线：不跨活动复用）。
   */
  async importCheckInCsv(activity, csvText) {
    await this.init();
    const activityId = activity.id;
    const { comments, rows } = parseCsv(csvText);
    const declared = extractDeclaredActivityId(comments);
    if (declared && declared !== activityId) {
      throw httpError(403, 'CROSS_ACTIVITY_REUSE_FORBIDDEN', `红线硬拦截：该 CSV 声明属于活动 ${declared}，禁止导入到「${activity.title}」。`, {
        auditDetail: `CSV 用途声明为其他活动（${declared}），整单拒绝导入。`
      });
    }
    if (rows.length < 2) {
      throw httpError(400, 'CSV_EMPTY', 'CSV 至少需要表头和一行数据（可先导出本活动核验单再填写签到列）。');
    }
    const header = rows[0].map((h) => h.trim().toLowerCase());
    const ticketCol = header.findIndex((h) => /凭证|ticket/.test(h));
    const statusCol = header.findIndex((h) => /签到状态|签到|checkin|checked/.test(h));
    if (ticketCol === -1 || statusCol === -1) {
      throw httpError(400, 'CSV_COLUMNS_MISSING', 'CSV 缺少「凭证号」或「签到状态」列。');
    }

    const ownPrefix = ticketPrefixFor(activity);
    const parsed = rows.slice(1).map((cells, i) => ({
      line: i + 2,
      ticketCode: String(cells[ticketCol] || '').trim().toUpperCase(),
      status: parseCheckInCell(cells[statusCol])
    }));
    const foreign = parsed.find((r) => r.ticketCode && r.ticketCode.split('-')[0] !== ownPrefix);
    if (foreign) {
      throw httpError(
        403,
        'CROSS_ACTIVITY_REUSE_FORBIDDEN',
        `红线硬拦截：第 ${foreign.line} 行凭证号 ${foreign.ticketCode} 不属于本活动，整单拒绝导入，报名信息不得跨活动复用。`,
        { auditDetail: `CSV 第 ${foreign.line} 行混入非本活动凭证（${foreign.ticketCode}），整单拒绝导入。` }
      );
    }

    return this._bucketLock(activityId, async () => {
      const bucket = await this._readBucket(activityId);
      const byTicket = new Map(bucket.registrations.map((r) => [String(r.ticketCode).toUpperCase(), r]));
      const result = { applied: 0, unchanged: 0, rejected: [] };
      const now = new Date().toISOString();
      for (const row of parsed) {
        if (!row.ticketCode) {
          result.rejected.push({ line: row.line, ticketCode: '', reason: '缺少凭证号（导入不新增报名人）' });
          continue;
        }
        const reg = byTicket.get(row.ticketCode);
        if (!reg) {
          result.rejected.push({ line: row.line, ticketCode: row.ticketCode, reason: '本活动无此凭证' });
          continue;
        }
        if (row.status === undefined) {
          result.rejected.push({ line: row.line, ticketCode: row.ticketCode, reason: '无法识别签到状态' });
          continue;
        }
        // 留空 / 待签到：不撤销已有签到，避免纸质表漏勾导致误删
        if (row.status === null || (reg.checkedIn && reg.checkInType === row.status)) {
          result.unchanged += 1;
          continue;
        }
        reg.checkedIn = true;
        reg.checkInType = row.status;
        reg.checkedInAt = reg.checkedInAt || now;
        result.applied += 1;
      }
      if (result.applied > 0) {
        await this._writeJson(this._regFilePath(activityId), bucket);
      }
      await this.appendAudit({
        activityId,
        action: 'IMPORT_CHECKIN_CSV',
        outcome: 'ALLOWED',
        code: 'SCOPED_IMPORT_APPLIED',
        detail: `导入本活动签到名单：回填 ${result.applied} 条，未变化 ${result.unchanged} 条，拒收 ${result.rejected.length} 条（仅更新签到状态，不新增报名人）。`
      });
      return {
        ...result,
        checkedInCount: bucket.registrations.filter((r) => r.checkedIn).length,
        registeredCount: bucket.registrations.length
      };
    });
  }

  async appendAudit(entryInput) {
    await this.init();
    return this.mutex.run('audit', async () => {
      const entry = createAuditEntry(entryInput);
      this.table(this.auditFile).update(list=>{
        list.unshift(entry);
        list.length=Math.min(list.length,500);
      },[]);
      return entry;
    });
  }

  async listAuditLogs(activityId = null) {
    await this.init();
    const list = await this._readJson(this.auditFile, []);
    if (!activityId) return list.slice(0, 50);
    return list.filter((x) => x.activityId === activityId || x.activityId === 'GLOBAL' || x.activityId === 'SYSTEM').slice(0, 50);
  }
}
