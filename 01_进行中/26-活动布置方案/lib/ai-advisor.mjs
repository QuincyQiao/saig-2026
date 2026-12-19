// 活动方案的 AI 核对建议与一句话改方案（服务端）：本地引擎保证可用，线上再请 AI 复核
import { adviseScene, adviseNumbers, layoutNotes } from '../src/advisor.js';
import { parseIntent, cnNumber } from '../src/intent.js';
import { fresh, venuePreset, defaultPrices, kinds, generate, setQty, countType, errors, CUSTOM_CAM } from '../src/design.js';
import { judge, merge, socketCall, safeSentence } from './ai-socket.mjs';

export function sceneFrom(input) {
  const sc = input?.scene;
  if (!sc || !Array.isArray(sc.pt) || ![sc.w,sc.d,sc.people].every(x=>Number.isFinite(x)&&x>0)) return null;
  const s = { ...fresh(0), ...sc };
  s.pt = sc.pt.filter((p) => p && kinds[p.type]).slice(0, 300).map((p) => ({ ...p, qty: Math.max(1, Math.min(500, Math.round(Number(p.qty) || 1))) }));
  if (!Array.isArray(s.prices) || !s.prices.length) s.prices = defaultPrices();
  return s;
}

export async function thinkAndJudge({ input = {}, env = process.env, callEnterpriseAi }) {
  const started = Date.now();
  const s = sceneFrom(input);
  let local;
  try {
    local = s ? adviseScene(s) : adviseNumbers(input);
  } catch {
    local = adviseNumbers(input);
  }
  local.confidence = local.risk_flags.length ? 0.86 : 0.93;
  local.needs_human_review = local.decision === 'CROWDED';
  local.auto_executed = false;
  const remote = await review({
    scenario: '活动布置方案核对：动线、座位、灯光与预算（只说人话，不猜尺寸，不宣称已验收）',
    input: s ? { venue: s.venue, kind: s.kind, size: `${s.w}x${s.d}`, people: s.people, budget: s.budget, total_yuan: local.totalCents / 100, aisle_m: local.aisle, seats: local.seats, items: s.pt.map((p) => `${p.name}x${p.qty}`).slice(0, 30).join('、') } : Object.fromEntries(['kind','w','d','people','budget','totalYuan','aisleWidth'].map(k => [k,input[k]])),
    context: { local_verdict: local.verdict_label, redlines: ['效果图仅为示意', '尺寸需现场复尺'] }
  }, env, callEnterpriseAi);
  return merge(local, remote, started);
}

export async function modifyWithAI({ text, state = {}, env = process.env, callEnterpriseAi }) {
  const started = Date.now();
  const intent = parseIntent(text, state);
  const local = {
    ...intent,
    decision: intent.createVariant ? 'NEW_VARIANT' : 'APPLY_CHANGES',
    verdict_label: '听懂了：' + intent.heard.join('、'),
    reasoning: intent.fallback ? '请说明物料、数量、灯光或预算，已保留当前方案' : '已把这句话拆成可执行的修改',
    evidence: intent.heard,
    risk_flags: intent.fallback ? ['loose_request'] : [],
    suggested_action: '立即更新效果图与清单',
    confidence: intent.fallback ? 0.6 : 0.92,
    auto_executed: !intent.fallback,
    needs_human_review: intent.fallback,
    summary: intent.heard.join('、')
  };
  const remote = await review({
    scenario: '把客户口语改图需求拆成布置动作（加/减物品、灯光、配色、预算、是否新增方案）',
    input: { text: String(text || '').slice(0, 200), current: { kind: state.kind, lighting: state.lighting, theme: state.theme, people: state.people } },
    context: { parsed: intent.heard }
  }, env, callEnterpriseAi);
  const out = merge(local, remote, started);
  out.summary = local.summary;
  return out;
}

async function review(payload, env, callEnterpriseAi, timeout = Number(env.SAIG_AI_TIMEOUT_MS || 12000)) {
  if (env.SAIG_AI_OFFLINE === '1') return null;
  timeout=Math.max(10,Math.min(Number(timeout)||1200,1250))
  const start = Date.now();
  const remote = await judge('26', payload, env, timeout).catch(() => null);
  if (remote && !remote.error && (remote.verdict_label || remote.reasoning || remote.evidence?.length)) return remote;
  const timeoutMs = timeout - (Date.now() - start);
  if (!callEnterpriseAi || timeoutMs <= 0) return null;
  try {
    let timer
    const answer = await Promise.race([callEnterpriseAi({
      system: '你是活动布置顾问。只输出 JSON，字段 verdict_label、reasoning 和 evidence（字符串数组）。简短补充建议，不代替现场复尺或改动数字。',
      prompt: JSON.stringify(payload), timeoutMs, maxTokens: 320
    }),new Promise(resolve=>{timer=setTimeout(()=>resolve(null),timeoutMs)})]).finally(()=>clearTimeout(timer));
    if (!answer?.trim()) return null;
    let parsed;
    try { parsed = JSON.parse(answer.trim().replace(/^```(?:json)?|```$/gi, '')); }
    catch { parsed = { reasoning: answer }; }
    if (!parsed?.verdict_label && !parsed?.reasoning && !parsed?.evidence?.length) return null;
    return { ...parsed, model: 'enterprise-byok' };
  } catch { return null; }
}

// 仅采用场地名词直接限定的单组实测尺寸。其他物件、画面分辨率和多场地歧义留给用户复尺。
function siteSize(t) {
  const venue=/(?:场地|会场|大厅|空间|现场|场馆|展厅|宴会厅|会议室|报告厅|中庭|活动区|场地净)(?:大小|宽深|长宽|尺寸|净尺寸|为|是|:|实测|净)*$/i
  const unit='(毫米|厘米|公分|米|mm|cm|m)'
  const n='(\\d+(?:\\.\\d+)?)'
  const meters=(x,u)=>+x/(/^(毫米|mm)$/i.test(u)?1000:/^(厘米|公分|cm)$/i.test(u)?100:1)
  const values=[]
  const suffix=/^(?:m|米|cm|px|毫米|厘米|像素|分辨率|的?(?:背板|背景板|主背景|海报架|宣传牌|屏风|拱门|横幅|灯箱|画面|屏幕|海报|背景墙|展板|舞台|桌|大屏|展位|地毯|易拉宝|打卡墙|照片|画布|桁架|喷绘|幕布))/i
  const pair=new RegExp(n+unit+'?(?:[x×*✕]|乘以?)'+n+unit+'?','ig')
  for(const m of t.matchAll(pair)){
    if(!venue.test(t.slice(0,m.index).replace(/(?:净宽|宽)$/,''))||suffix.test(t.slice(m.index+m[0].length)))continue
    if(!m[4])return null
    values.push([meters(m[1],m[2]||m[4]),meters(m[3],m[4])])
  }
  const side='(面宽|宽度|宽|进深|深度|深|长度|长)(?:为|:)?'
  const specified=new RegExp(side+n+unit+'[,、]?'+side+n+unit,'ig')
  for(const m of t.matchAll(specified)){
    if(!venue.test(t.slice(0,m.index))||suffix.test(t.slice(m.index+m[0].length)))continue
    const wide=m[1].includes('宽')
    if(wide===m[4].includes('宽'))return null
    const first=meters(m[2],m[3]),second=meters(m[5],m[6])
    values.push(wide?[first,second]:[second,first])
  }
  return values.length===1?values[0]:null
}

export async function parseBrief({ text, catalog, env = process.env, callEnterpriseAi }) {
  const start = Date.now();
  if (typeof text !== 'string' || !text.trim() || text.length > 4000)
    throw Object.assign(Error('请填写 1 至 4000 字客户需求'), { status: 400 });
  const intentText = text.trim(), t = intentText.normalize('NFKC').replace(/\s+/g, '');
  const intent = parseIntent(intentText);
  const size = siteSize(t)
  const count = t.match(/(\d+|[一二两三四五六七八九十百千]+)(?:位(?!置)|人(?!天|工))/);
  const price = t.match(/(?:预算|经费|总价)(?:约|为|在|控制在|[:¥])*(\d+(?:\.\d+)?)(万|千|[wW])?/);
  const kind = t.match(/快闪|发布会|市集|展览|展会|沙龙|年会|论坛|婚礼|庆典|路演|会议(?!室)|开幕式/)?.[0] || '活动';
  const base = fresh(venuePreset(kind));
  const venue = t.match(/(?:场地|地点|地址|会场)(?:为|在|:)?([^\d,。;、]{2,36}?)(?=举办|办|,|。|;|$)/)?.[1] ||
    t.replace(/^(?:.*?(?:周[一二三四五六日天]|星期[一二三四五六日天]|\d+[日号]|在))?/, '')
      .match(/^(?:在)?([^,。;、]{2,32}?)(?=举办|办|举行|\d+人)/)?.[1] || '场地待定';
  const title = t.match(/(?:活动名称|标题|主题)[:为]([^,。;]{1,32})/)?.[1] ||
    t.match(/(?:人|位|举办|办)([^,。;]{0,12}?(?:快闪|发布会|市集|展览|展会|沙龙|年会|论坛|婚礼|庆典|路演|会议(?!室)|开幕式)(?:活动)?)/)?.[1] || kind;
  const brief = { title, venue, kind, w:size?.[0]??null, d:size?.[1]??null,
    people: count ? cnNumber(count[1]) : null,
    budget: price ? Number(price[1]) * (price[2] === '千' ? 1000 : price[2] ? 10000 : 1) : intent.budget || 0,
    theme: intent.theme ?? base.theme, lighting: intent.lighting || base.lighting, intentText };
  if (size && !size.every(x => x >= 4 && x <= 80) || count && !(brief.people>0 && brief.people<=3000) || !Number.isFinite(brief.budget))
    throw Object.assign(Error('请检查场地尺寸、人数与预算'), { status: 422 });
  const missing = [!size && '场地宽度和进深',!count && '预计人数'].filter(Boolean)
  const scene = missing.length ? null : generate({ ...base, ...brief, ...catalog, brief: intentText, venueIndex: -1, photo: '', credit: '', cam: { ...CUSTOM_CAM } });
  if(scene)for (const { op, type, qty } of intent.actions)
    setQty(scene, type, op === 'remove' ? 0 : qty ?? (countType(scene, type) || 1));
  const warnings = scene?errors(scene):['请补充'+missing.join('、')+'后再生成布置']
  const { w, d, people, budget, lighting } = brief;
  const remote = await review({ scenario: '根据活动类型与配置补充一条可行的布置建议',
    input: { kind, w, d, people, budget, lighting, items: scene?.pt.map(p => p.type)||[] }, context: { warnings } },
    env, callEnterpriseAi, 1200);
  const verdict = merge({ reasoning: warnings[0] || layoutNotes(scene)[0] }, remote, start);
  return { ok: true, brief, scene, warnings, missing, suggestion: warnings[0] || verdict.verdict_label || verdict.reasoning,
    model_source: verdict.model_source, latency_ms: verdict.latency_ms };
}

// 仅按本次勾选的同意范围读取单张场地图，不读取项目内其他附件。
export async function readVenue(body,env) {
  const {jpg,consent}=body
  if(consent!==true||typeof jpg!=='string'||!/^\/9j\/[\w+/]+=*$/.test(jpg)||jpg.length>2100000)
    throw Object.assign(Error('请确认仅提交获得授权的场地参考图'),{status:422})
  const payload={consent:true,engine:'cloud',jpg,title:'场地布置研判',venue:'活动场地',
    brief:'只描述照片中可见的出入口、遮挡与布置动线，给出准备工作，禁止推断尺寸、人数或批准施工。',
    w:body.w,d:body.d,people:body.people,points:[],plan:body.plan===true,change:''}
  const remote=await socketCall('/26',payload,env,1150).catch(()=>null)
  const lines=[...new Set([remote?.concept,remote?.note,...(Array.isArray(remote?.steps)?remote.steps.map(s=>s?.action):[])].map(safeSentence)
    .filter(s=>s&&!/\d+\s*(?:[米人个]|厘米|毫米|[mM]|㎡)/.test(s)))].slice(0,3)
  return {ok:true,lines}
}
