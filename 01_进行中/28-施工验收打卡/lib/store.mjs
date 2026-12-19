import {clean,digest,prepareRoster,inspectField,refuse} from './field.mjs';
// 数据持久化（data/）+ 项目作用域令牌 + 审计日志 + 进度实时重算
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { POINTS, POINT_MAP, CREWS, MANAGER, ZONES, shotOpts } from './points.mjs';
import { render } from './raster.mjs';
import { analyze } from './engine.mjs';
import { encodePNG, decodePNG } from './png.mjs';
import { WATERMARK, AIGC_SIM_LABEL } from './svg.mjs';
import { sanitizeInternalText } from './ai-judge.mjs';

export const STATUS_LABEL = { done: '已完成', in_progress: '施工中', pending: '待施工', missing: '缺项告警', mismatch: '与效果图不符' };

const PROJECTS = [
  { id: 'P28-JA', name: '江岸冬日市集 · 布置验收', site: '江岸区 · 活动现场', crewCode: '8828', managerCode: 'PM8828', seed: true },
  { id: 'P28-HK', name: '隔离演示项目 · 汉口展厅', site: '江汉区 · 展厅', crewCode: '1111', managerCode: 'PM1111', seed: false },
];

const hashCode = (code, salt) => crypto.scryptSync(String(code), salt, 32).toString('hex');
const b64u = (b) => Buffer.from(b).toString('base64url');

const inferHazardLevel = (note = '', issues = []) => {
  const txt = String(note || '');
  if (/P0|停工|强电|裸露|配重|消防|通道|失稳|高空|触电/i.test(txt)) return 'P0';
  if ((issues || []).some((i) => i.type === 'missing' && /配重|桁架|立柱|消防|强电|线缆/.test(i.detail || ''))) return 'P0';
  if (/P2|收尾|清洁|灰尘/i.test(txt) && !(issues || []).length) return 'P2';
  return 'P1';
};

const defaultDeadline = (hl) => (
  hl === 'P0' ? '立即停工，30 分钟内完成安全整改并复拍'
    : hl === 'P2' ? '开场前 1 小时完成收尾并补拍确认'
      : '2 小时内完成质量整改并重拍提交'
);

export class Store {
  constructor(dir) {
    this.dir = dir;
    this.photoDir = path.join(dir, 'photos');
    fs.mkdirSync(this.photoDir, { recursive: true });
    const keyFile = path.join(dir, 'secret.key');
    if (!fs.existsSync(keyFile)) fs.writeFileSync(keyFile, crypto.randomBytes(32).toString('hex'), { mode: 0o600 });
    this.secret = Buffer.from(fs.readFileSync(keyFile, 'utf8').trim(), 'hex');
    this.dbFile = path.join(dir, 'db.json');
    this.auditFile = path.join(dir, 'audit.log');
    if (fs.existsSync(this.dbFile)) {
      this.db = JSON.parse(fs.readFileSync(this.dbFile, 'utf8'));
      for (const proj of Object.values(this.db.projects || {})) {
        if (!Array.isArray(proj.reworks)) proj.reworks = [];
        if (!proj.signoffs || typeof proj.signoffs !== 'object') proj.signoffs = {};
        if (proj.importedPlan === undefined) proj.importedPlan = null;
      }
    } else this.init();
  }

  init() {
    this.db = { version: 1, createdAt: new Date().toISOString(), projects: {}, photos: {} };
    for (const p of PROJECTS) {
      const salt = crypto.randomBytes(8).toString('hex');
      this.db.projects[p.id] = {
        id: p.id, name: p.name, site: p.site, salt,
        codes: { crew: hashCode(p.crewCode, salt), manager: hashCode(p.managerCode, salt) },
        checkins: [], reviews: [], reworks: [], signoffs: {}, importedPlan: null,
      };
      if (p.seed) this.seed(p.id, false);
    }
    this.save();
  }

  save() {
    const tmp = this.dbFile + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(this.db), {mode:0o600});
    fs.renameSync(tmp, this.dbFile);
  }

  // —— 演示数据：9 完成 / 2 施工中 / 1 缺项 / 2 不符 / 6 待施工 ——
  seed(pid, persist = true) {
    const proj = this.db.projects[pid];
    for (const c of proj.checkins) this.removePhoto(c.photoId);
    proj.checkins = []; proj.reviews = []; proj.reworks = []; proj.signoffs = {}; proj.importedPlan = null;
    const plan = [
      ['S01', 'ok'], ['S02', 'ok'], ['S03', 'ok'], ['G01', 'ok'], ['G02', 'ok'], ['M01', 'ok'], ['M02', 'ok'], ['D01', 'ok'], ['D02', 'ok'],
      ['S04', 'missing'], ['G03', 'color'], ['M03', 'tilt'], ['M04', 'ok', 'progress'], ['D03', 'ok', 'progress'],
    ];
    const base = Date.now() - plan.length * 6 * 60000;
    plan.forEach(([pointId, scenario, stage = 'done'], i) => {
      const point = POINT_MAP.get(pointId);
      const img = this.simImage(pointId, scenario);
      const png = encodePNG(img, { AIGC: AIGC_SIM_LABEL });
      this.addCheckin(pid, { pointId, png, crew: point.crew, stage, remark: stage === 'progress' ? '骨架已立，待挂画面' : '', selfCheck: {}, at: new Date(base + i * 6 * 60000).toISOString(), scenario });
    });
    // 预置 1 条待整改工单（仅演示闭环推回师傅手机，不影响既有进度统计与复核计数）
    const s04 = POINT_MAP.get('S04');
    const s04Last = this.latest(proj, 'S04');
    if (s04 && s04Last) {
      proj.reworks.push({
        id: 'rw_seed_s04',
        pointId: 'S04',
        pointName: s04.name,
        zone: s04.zone,
        crew: s04.crew,
        checkinId: s04Last.id,
        reviewId: null,
        hazardLevel: 'P1',
        reason: '侧灯箱缺装 1 台，请补齐安装并核对配重后重拍提交',
        deadline: defaultDeadline('P1'),
        issues: (s04Last.result?.issues || []).map((i) => ({ type: i.type, label: i.label, detail: sanitizeInternalText(i.detail) })),
        status: 'open',
        issuedBy: MANAGER.code,
        issuedAt: new Date(base + 14 * 6 * 60000).toISOString(),
        resolvedAt: null,
        resolvedByCheckinId: null,
      });
    }
    proj.signoffHistory=[]
    proj.operations=[]
    if (persist) this.save();
  }

  roster(pid){return this.db.projects[pid]?.roster||POINTS}
  point(pid,id){return this.roster(pid).find(v=>v.id===id)}
  isField(pid){return Array.isArray(this.db.projects[pid]?.roster)}
  createProject({name,site,crewCode,managerCode,points,requestKey}) {
    name=clean(name);site=clean(site)
    if(!name||!site)refuse(400,'请填写项目名称和现场位置。')
    if(![crewCode,managerCode].every(v=>typeof v==='string'&&v.trim().length>=6&&v.length<=64)||crewCode.trim()===managerCode.trim())refuse(400,'请设置两个不同的项目口令，分别至少 6 位。')
    const roster=prepareRoster(points)
    const key=typeof requestKey==='string'&&/^[\w-]{12,90}$/.test(requestKey)?digest(requestKey):null
    const existing=key&&Object.values(this.db.projects).find(r=>r.createKey===key)
    if(existing){
      if(existing.name!==name||existing.site!==site||existing.codes.manager!==hashCode(managerCode,existing.salt)||existing.codes.crew!==hashCode(crewCode,existing.salt)||existing.rosterHash!==digest(JSON.stringify(roster)))refuse(409,'新建请求已变更，请重新创建。')
      return existing.id
    }
    const salt=crypto.randomBytes(12).toString('hex'),id='FN-'+crypto.randomBytes(6).toString('hex').toUpperCase()
    this.db.projects[id]={id,name,site,roster,rosterHash:digest(JSON.stringify(roster)),createKey:key,salt,
      codes:{crew:hashCode(crewCode,salt),manager:hashCode(managerCode,salt)},
      checkins:[],reviews:[],reworks:[],signoffs:{},importedPlan:null}
    this.save()
    return id
  }

  setReference(pid,point,png){
    const img=decodePNG(png)
    if(img.meta.AIGC===AIGC_SIM_LABEL)refuse(409,'不能将练习照片作为项目实拍。')
    const id='ref_'+digest(img.data).slice(0,24)
    if(point.reference===id)return id
    const proj=this.db.projects[pid]
    if(this.latest(proj,point.id))refuse(409,'本点位已有打卡，不能替换核验依据。')
    fs.mkdirSync(path.join(this.photoDir,pid),{recursive:true})
    fs.writeFileSync(this.photoPath(pid,id),encodePNG(img,{Watermark:WATERMARK,Isolation:'project:'+pid,...(img.meta.AIGC?{AIGC:'合成参照图'}:{})}),{mode:0o600})
    point.reference=id
    this.save()
    return id
  }

  simImage(pointId, scenario, n = 0) {
    const point = POINT_MAP.get(pointId);
    const sc = point.scenarios[scenario];
    if (!sc) throw Object.assign(new Error('未知场景'), { status: 400 });
    return render(point.spec, { ...shotOpts(pointId, scenario, n), ...sc.opts });
  }

  // —— 令牌：项目作用域，HMAC 签名，不进 URL ——
  login({ projectId, role, accessCode, crew, sample }) {
    const proj = this.db.projects[projectId];
    if (!proj?.codes || !['crew', 'manager'].includes(role)) return null;
    if(sample===true&&!this.isField(projectId))accessCode=PROJECTS.find(v=>v.id===projectId)?.[role+'Code']
    const expect = Buffer.from(proj.codes[role], 'hex');
    const got = Buffer.from(hashCode(accessCode || '', proj.salt), 'hex');
    if (!crypto.timingSafeEqual(expect, got)) return null;
    let crewCode = MANAGER.code;
    if (role === 'crew') {
      if (!CREWS.some((c) => c.code === crew)) return null;
      crewCode = crew;
    }
    const payload = { pid: projectId, role, crew: crewCode, exp: Date.now() + 12 * 3600 * 1000, n: crypto.randomBytes(6).toString('hex') };
    const body = b64u(JSON.stringify(payload));
    const sig = crypto.createHmac('sha256', this.secret).update(body).digest('base64url');
    return { token: `${body}.${sig}`, ...payload, field:this.isField(projectId),projectName:proj.name,site:proj.site };
  }

  verify(token) {
    if (!token || typeof token !== 'string') return null;
    const [body, sig] = token.split('.');
    if (!body || !sig || token.split('.').length!==2) return null;
    const expect = crypto.createHmac('sha256', this.secret).update(body).digest();
    const got = Buffer.from(sig, 'base64url');
    if (got.length !== expect.length || !crypto.timingSafeEqual(got, expect)) return null;
    try {
      const p = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
      if (!p.exp || p.exp < Date.now() || !this.db.projects[p.pid]||this.db.revoked?.[p.n]) return null;
      return p;
    } catch { return null; }
  }

  logout(session){
    const blacklist=this.db.revoked??={}
    for(const [n,expiry] of Object.entries(blacklist))if(expiry<Date.now())delete blacklist[n]
    blacklist[session.n]=session.exp
    this.save()
  }

  audit(entry) {
    const line = { at: new Date().toISOString(), ...entry };
    fs.appendFileSync(this.auditFile, JSON.stringify(line) + '\n');
    return line;
  }

  readAudit(pid, limit = 60) {
    if (!fs.existsSync(this.auditFile)) return [];
    const lines = fs.readFileSync(this.auditFile, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l));
    return lines.filter(l=>l.pid===pid||(!l.pid&&l.targetPid===pid)).slice(-limit).reverse();
  }

  // —— 照片：按项目目录隔离存储，写入内部留存隐式标记 ——
  photoPath(pid, photoId) { return path.join(this.photoDir, pid, `${photoId}.png`); }
  removePhoto(photoId) {
    const meta = this.db.photos[photoId];
    if (!meta) return;
    fs.rmSync(this.photoPath(meta.pid, photoId), { force: true });
    delete this.db.photos[photoId];
  }

  addCheckin(pid, { pointId, png, crew, stage = 'done', remark = '', selfCheck = {}, at, scenario = null, requestKey=null,requestHash=null }) {
    const proj = this.db.projects[pid];
    const point = this.point(pid,pointId);
    const img = decodePNG(png);
    const field=this.isField(pid)
    if(field&&img.meta.AIGC===AIGC_SIM_LABEL)refuse(409,'请提交当前现场实拍。')
    if(!field&&img.meta.AIGC!==AIGC_SIM_LABEL)refuse(409,'样例只接受预置照片。请先新建内部项目，再拍摄现场照片。')
    const ref=point.reference?decodePNG(fs.readFileSync(this.photoPath(pid,point.reference))):null
    const result=stage==='progress'?null:field?inspectField(point,img,ref,selfCheck):analyze(point,img,selfCheck);
    const fingerprint=field?digest(img.data):null
    if(field&&result&&proj.checkins.some(c=>c.fingerprint===fingerprint)){
      result.issues.push({type:'global',label:'重复照片',detail:'现场图与既有打卡一致，须重新拍摄本次进度。'})
      result.verdict='mismatch';result.needsReview=true;result.verdictLabel='照片重复，需重拍'
    }

    const synthetic = Boolean(img.meta.AIGC);
    const photoId = 'ph_' + crypto.randomBytes(9).toString('base64url');
    const meta = { Watermark: WATERMARK, Isolation: `project:${pid}`, PhotoId: photoId, Point: pointId };
    if (synthetic) meta.AIGC = field?'合成内容标识':AIGC_SIM_LABEL;
    fs.mkdirSync(path.join(this.photoDir, pid), { recursive: true });
    fs.writeFileSync(this.photoPath(pid, photoId), encodePNG(img, meta),{mode:0o600});
    this.db.photos[photoId] = { pid, pointId, width: img.width, height: img.height, synthetic, at: at || new Date().toISOString() };

    const checkin = {
      id: 'ci_' + crypto.randomBytes(6).toString('hex'), pointId, crew, stage, remark: String(remark).slice(0, 300),
      selfCheck, fingerprint, at: at || new Date().toISOString(), photoId, synthetic, scenario,requestKey,requestHash,reference:point.reference||null,
      result: result && {
        verdict: result.verdict, verdictLabel: result.verdictLabel, needsReview: result.needsReview, similarity: result.similarity,
        hueOverlap: result.hueOverlap, issues: result.issues, explain: result.explain, engine: result.engine,
        checks: result.checks.map((c) => ({ key: c.key, label: c.label, result: c.result, matchRatio: c.matchRatio, tiltDeg: c.tiltDeg })),
      },
    };
    proj.checkins.push(checkin);
    if(proj.signoffs[pointId])delete proj.signoffs[pointId]
    if (stage === 'done') {
      // 初审合格则自动关闭该点位待整改工单
      if (checkin.result?.verdict === 'pass'&&!field) {
        for (const rw of proj.reworks || []) {
          if (rw.pointId === pointId && rw.status === 'open') {
            rw.status = 'resolved';
            rw.resolvedAt = checkin.at;
            rw.resolvedByCheckinId = checkin.id;
          }
        }
      }
    }
    return checkin;
  }

  addReview(pid, { pointId, action, note, by, hazardLevel, deadline }) {
    const proj = this.db.projects[pid];
    const point = this.point(pid,pointId);
    const last = this.latest(proj, pointId);
    if (!last || last.stage !== 'done') throw Object.assign(new Error('该点位暂无可复核的完工打卡'), { status: 409 });
    const safeNote = sanitizeInternalText(note || '').slice(0, 200);
    const review = { id: 'rv_' + crypto.randomBytes(5).toString('hex'), pointId, checkinId: last.id, action, note: safeNote, by, at: new Date().toISOString() };
    if(action==='approve'&&last.result?.issues.some(i=>['重复图片','重复照片'].includes(i.label)))refuse(409,'照片与参照图或旧照片相同，请先补拍。')
    if(action==='approve'&&proj.signoffs[pointId]?.checkinId===last.id)refuse(409,'已签认，不能覆盖质量复核记录。')
    if(action==='approve'&&!safeNote)refuse(400,'请填写现场复核依据。')
    if(action==='approve'&&proj.reworks.some(v=>v.pointId===pointId&&v.status==='open'&&v.checkinId===last.id))refuse(409,'已要求整改，需班组重新拍照提交。')
    proj.reviews.push(review);
    if (action === 'rework') {
      for (const rw of proj.reworks) {
        if (rw.pointId === pointId && rw.status === 'open') {
          rw.status = 'resolved';
          rw.resolvedAt = review.at;
          rw.resolvedNote = '已被新整改单替代';
        }
      }
      const issues = (last.result?.issues || []).map((i) => ({ type: i.type, label: i.label, detail: sanitizeInternalText(i.detail) }));
      const hl = ['P0', 'P1', 'P2'].includes(hazardLevel) ? hazardLevel : inferHazardLevel(safeNote, issues);
      const reason = safeNote || issues.map((i) => i.detail).slice(0, 2).join('；') || '请按效果图整改后重拍提交';
      const rework = {
        id: 'rw_' + crypto.randomBytes(5).toString('hex'),
        pointId,
        pointName: point?.name || pointId,
        zone: point?.zone || '',
        crew: CREWS.some(c=>c.code===point?.crew)?point.crew:last.crew,
        checkinId: last.id,
        reviewId: review.id,
        hazardLevel: hl,
        reason: sanitizeInternalText(reason).slice(0, 240),
        deadline: sanitizeInternalText(deadline || defaultDeadline(hl)).slice(0, 80),
        issues,
        status: 'open',
        issuedBy: by,
        issuedAt: review.at,
        resolvedAt: null,
        resolvedByCheckinId: null,
      };
      proj.reworks.push(rework);
      if (proj.signoffs?.[pointId]) delete proj.signoffs[pointId];
    } else if (action === 'approve') {
      for (const rw of proj.reworks) {
        if (rw.pointId === pointId && rw.status === 'open') {
          rw.status = 'resolved';
          rw.resolvedAt = review.at;
          rw.resolvedByReviewId = review.id;
        }
      }
    }
    return review;
  }

  addSignoff(pid, { pointId, by, note,operator }) {
    const proj = this.db.projects[pid];
    const st = this.pointState(pid, pointId);
    if (!st.last || st.status !== 'done') {
      throw Object.assign(new Error('该点位尚未达标完工，请先等待打卡合格或执行复核通过后再签认'), { status: 409 });
    }
    if(st.openRework)refuse(409,'整改尚未完成，不能签认。')
    const at = new Date().toISOString();
    const safeNote = clean(note,200)
    if(!safeNote)refuse(400,'请本人填写现场检查结论。')
    if(st.signoff){
      if(st.signoff.note!==safeNote||(st.signoff.operator||st.signoff.by)!==(clean(operator,40)||by))refuse(409,'本次打卡已经签认，不能改写。')
      return st.signoff
    }
    const signoff = {
      id: 'so_' + crypto.randomBytes(5).toString('hex'),
      pointId,
      checkinId: st.last.id,
      by,
      note: safeNote,
      at,
      via:'signoff',operator:clean(operator,40)||by,
    };
    proj.signoffs[pointId] = signoff;
    ;(proj.signoffHistory??=[]).push(signoff)
    for (const rw of proj.reworks) {
      if (rw.pointId === pointId && rw.status === 'open') {
        rw.status = 'resolved';
        rw.resolvedAt = at;
        rw.resolvedNote = '负责人已现场签认结案';
      }
    }
    return signoff;
  }

  reworks(pid, { status = 'open', crew = null } = {}) {
    const proj = this.db.projects[pid];
    const list = (proj.reworks || [])
      .filter((rw) => status === 'all' || rw.status === status)
      .map((rw) => ({
        id: rw.id,
        pointId: rw.pointId,
        pointName: rw.pointName,
        zone: rw.zone,
        crew: rw.crew,
        hazardLevel: rw.hazardLevel,
        reason: sanitizeInternalText(rw.reason),
        deadline: sanitizeInternalText(rw.deadline),
        issues: (rw.issues || []).map((i) => ({ type: i.type, label: i.label, detail: sanitizeInternalText(i.detail) })),
        status: rw.status,
        issuedBy: rw.issuedBy,
        issuedAt: rw.issuedAt,
        resolvedAt: rw.resolvedAt || null,
        isMine: crew ? rw.crew === crew : false,
      }));
    list.sort((a, b) => {
      if (crew && a.isMine !== b.isMine) return a.isMine ? -1 : 1;
      const rank = { P0: 3, P1: 2, P2: 1 };
      if ((rank[b.hazardLevel] || 0) !== (rank[a.hazardLevel] || 0)) return (rank[b.hazardLevel] || 0) - (rank[a.hazardLevel] || 0);
      return a.issuedAt < b.issuedAt ? 1 : -1;
    });
    return list;
  }

  importPlan(pid, rawPayload = {}, { by } = {}) {
    const proj = this.db.projects[pid];
    const payload = rawPayload && typeof rawPayload.plan === 'object' ? rawPayload.plan : rawPayload;
    if (!payload || typeof payload !== 'object') throw Object.assign(new Error('交接单格式需为 JSON 对象'), { status: 400 });
    const rawItems = Array.isArray(payload.points) && payload.points.length
      ? payload.points
      : Array.isArray(payload.quote?.rows) && payload.quote.rows.length
        ? payload.quote.rows
        : null;
    if (!rawItems) throw Object.assign(new Error('交接单缺少 points 或 quote.rows 明细'), { status: 400 });

    const items = rawItems.slice(0, 60).map((it, idx) => {
      const id = sanitizeInternalText(it.id || `UP-${String(idx + 1).padStart(2, '0')}`).slice(0, 24);
      const name = sanitizeInternalText(it.name || `上游点位 #${idx + 1}`).slice(0, 60);
      const zone = sanitizeInternalText(it.zone || '待分配区域').slice(0, 24);
      const size = sanitizeInternalText(
        it.size || (it.length && it.width ? `${it.length}m×${it.width}m×${it.qty || '数量待核'}` : it.qty ? `×${it.qty}` : '按图纸核对')
      ).slice(0, 40);
      const materials = Array.isArray(it.materials)
        ? it.materials.map((m) => sanitizeInternalText(m).slice(0, 40)).filter(Boolean)
        : it.material
          ? [sanitizeInternalText(it.material).slice(0, 40)]
          : [];
      const checklist = Array.isArray(it.checklist)
        ? it.checklist.map((c) => sanitizeInternalText(c).slice(0, 60)).filter(Boolean)
        : [];
      const crew = sanitizeInternalText(it.crew || CREWS.find((c) => c.zone === zone)?.code || '待现场分派').slice(0, 16);
      const exactMatch = this.point(pid,id.toUpperCase())
      const zoneMatch=exactMatch?.name===name?exactMatch:this.roster(pid).find(p=>p.name===name&&p.zone===zone)
      return {
        id, name, zone, size, materials, crew, checklist,
        matchedPointId: zoneMatch?.id || null,
        matchedPointName: zoneMatch?.name || null,
      };
    });

    const plan = {
      source: sanitizeInternalText(payload.source || 'saig26-handoff').slice(0, 32),
      projectName: sanitizeInternalText(payload.projectName || payload.event || '上游布置/核价方案').slice(0, 80),
      site: sanitizeInternalText(payload.site || payload.venue || proj.site).slice(0, 60),
      powerSummary: sanitizeInternalText(payload.powerSummary || '').slice(0, 80),
      generatedAt: sanitizeInternalText(payload.generatedAt || '').slice(0, 40),
      importedAt: new Date().toISOString(),
      importedBy: by || MANAGER.code,
      itemCount: items.length,
      items,
    };
    if(this.isField(pid)&&!proj.checkins.length&&!proj.roster.some(p=>p.reference)){
      if(rawItems.length>60)refuse(400,'单项目支持 60 个点位，请按区域分批建项。')
      proj.roster=prepareRoster(items)
      for(const [i,it] of items.entries()){
        it.matchedPointId=proj.roster[i].id
        it.matchedPointName=proj.roster[i].name
      }
    }
    proj.importedPlan = plan;
    return plan;
  }

  latest(proj, pointId) {
    let last = null;
    for (const c of proj.checkins) if (c.pointId === pointId && (!last || c.at >= last.at)) last = c;
    return last;
  }

  pointState(pid, pointId) {
    const proj = this.db.projects[pid];
    const last = this.latest(proj, pointId);
    if (!last) return { status: 'pending', last: null, review: null, signoff: null, openRework: null };
    const review = proj.reviews.filter((r) => r.checkinId === last.id).at(-1) || null;
    let status;
    if (last.stage === 'progress') status = 'in_progress';
    else if (review && review.action === 'approve') status = 'done';
    else if(review?.action==='rework'&&last.result.verdict==='pass')status='in_progress';
    else status = last.result.verdict === 'pass' ? 'done' : last.result.verdict;
    const rawSignoff = proj.signoffs?.[pointId] || null;
    const signoff = status === 'done' && rawSignoff?.via==='signoff' && !rawSignoff.id?.startsWith('so_seed_') && rawSignoff.checkinId===last.id ? rawSignoff : null;
    const openRework = (proj.reworks || []).find((rw) => rw.pointId === pointId && rw.status === 'open') || null;
    return { status, last, review, signoff, openRework };
  }

  /** 每次调用都从打卡/复核原始记录实时重算，不缓存计数 */
  progress(pid) {
    const proj = this.db.projects[pid];
    const rows = this.roster(pid).map((p) => {
      const st = this.pointState(pid, p.id);
      return {
        id: p.id, zone: p.zone, name: p.name, size: p.size, materials: p.materials, crew: p.crew,
        status: st.status, statusLabel: STATUS_LABEL[st.status],
        lastId:st.last?.id||null,lastAt: st.last?.at || null, lastCrew: st.last?.crew || null, photoId: st.last?.photoId || null,
        verdict: st.last?.result?.verdict || null, similarity: st.last?.result?.similarity ?? null,
        issues: (st.last?.result?.issues || []).map((i) => ({ type: i.type, label: i.label, detail: i.detail })),
        review: st.review ? { action: st.review.action, note: st.review.note, at: st.review.at } : null,
        signedOff: Boolean(st.signoff),
        signoff: st.signoff ? { by: st.signoff.by,operator:st.signoff.operator, at: st.signoff.at, note: st.signoff.note } : null,
        openRework: st.openRework ? { id: st.openRework.id, hazardLevel: st.openRework.hazardLevel, reason: st.openRework.reason, deadline: st.openRework.deadline, issuedAt: st.openRework.issuedAt } : null,
        needsReview: ['missing', 'mismatch'].includes(st.status) && !(st.review && st.review.action === 'rework'),
      };
    });
    const count = (s) => rows.filter((r) => r.status === s).length;
    const summary = {
      total: rows.length, done: count('done'), inProgress: count('in_progress'), pending: count('pending'),
      missing: count('missing'), mismatch: count('mismatch'),
    };
    summary.alerts = summary.missing + summary.mismatch;
    summary.awaitingReview = rows.filter((r) => r.needsReview).length;
    summary.signedOff = rows.filter((r) => r.signedOff).length;
    summary.openReworks = (proj.reworks || []).filter((rw) => rw.status === 'open').length;
    summary.completionRate = Math.round((summary.done / summary.total) * 1000) / 10;
    summary.updatedAt = new Date().toISOString();
    const byZone = [...new Set(rows.map(r=>r.zone))].map((z) => {
      const zr = rows.filter((r) => r.zone === z);
      const d = zr.filter((r) => r.status === 'done').length;
      return { zone: z, total: zr.length, done: d, alerts: zr.filter((r) => ['missing', 'mismatch'].includes(r.status)).length, rate: Math.round((d / zr.length) * 1000) / 10 };
    });
    return { project: { id: pid, name: proj.name,strict:!!proj.strict,field:this.isField(pid) }, summary, byZone, rows, importedPlan: proj.importedPlan || null };
  }

  timeline(pid, pointId) {
    const proj = this.db.projects[pid];
    const items = [
      ...proj.checkins.filter((c) => c.pointId === pointId).map((c) => ({ kind: 'checkin', ...c })),
      ...proj.reviews.filter((r) => r.pointId === pointId).map((r) => ({ kind: 'review', ...r })),
    ];
    const so = proj.signoffs?.[pointId];
    const signed=(proj.signoffHistory||[]).filter(v=>v.pointId===pointId)
    if(so?.via==='signoff'&&!so.id?.startsWith('so_seed_')&&!signed.some(v=>v.id===so.id))signed.push(so)
    for(const record of signed)items.push({kind:'signoff',...record,current:so?.id===record.id})
    return items.sort((a, b) => (a.at < b.at ? 1 : -1));
  }
}
