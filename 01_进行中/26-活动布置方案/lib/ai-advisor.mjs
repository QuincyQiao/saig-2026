// 活动方案的 AI 核对建议与一句话改方案（服务端）：本地引擎保证可用，线上再请 AI 复核
import { adviseScene, adviseNumbers, layoutNotes } from '../src/advisor.js';
import { parseIntent } from '../src/intent.js';
import { applyBriefItems } from '../src/changes.js';
import { drawingReference } from '../src/ui/reference.js';
import { fresh, venuePreset, defaultPrices, kinds, generate, errors, CUSTOM_CAM } from '../src/design.js';
import { judge, merge, socketCall, safeSentence } from './ai-socket.mjs';

export function sceneFrom(input) {
  const sc = input?.scene;
  if (!sc || !Array.isArray(sc.pt) || ![sc.w,sc.d,sc.people].every(x=>Number.isFinite(x)&&x>0)) return null;
  const s = { ...fresh(0), ...sc };
  s.pt = sc.pt.filter((p) => p && Object.hasOwn(kinds,p.type)).slice(0, 300).map((p) => ({ ...p, qty: Math.max(1, Math.min(500, Math.round(Number(p.qty) || 1))) }));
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
  // 兼容旧接口的数值字段，只表示本地可核对的数据覆盖率。
  const fields=[s?.w??input.w,s?.d??input.d,s?.people??input.people,local.aisle??input.aisleWidth,local.totalCents??input.totalYuan]
  local.confidence=fields.filter(n=>Number.isFinite(n)&&n>=0).length/fields.length
  local.confidence_basis='场地宽深、人数、通道与报价五项的数据覆盖率'
  local.needs_human_review = local.decision === 'CROWDED';
  local.auto_executed = false;
  const remote = await review({
    scenario: '活动布置方案核对：动线、座位、灯光与预算（只说人话，不猜尺寸，不宣称已验收）',
    input: { layout:venuePreset(s?.kind), people:Number.isSafeInteger((s||input).people) && (s||input).people<=3000 ? (s||input).people : null,
      items:s ? [...new Set(s.pt.map(p=>p.type).filter(t=>typeof t==='string'))] : [], seats:local.seats, aisle_m:local.aisle },
    context: { flags:local.risk_flags, redlines: ['效果图仅为示意', '尺寸需现场复尺'] }
  }, env, callEnterpriseAi);
  return {...merge(local, remote, started), confidence:local.confidence};
}

export { modifyWithAI } from './ai-change.mjs'

async function review(payload, env, callEnterpriseAi, timeout = Number(env.SAIG_AI_TIMEOUT_MS || 12000)) {
  if (env.SAIG_AI_OFFLINE === '1') return null;
  timeout=Math.max(10,Math.min(Number(timeout)||1200,payload.context?.missing?7000:1250))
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
  const intent = parseIntent(intentText,{briefMode:true});
  const size = siteSize(t)
  const kind = t.match(/快闪|发布会|市集|展览|展会|沙龙|年会|论坛|婚礼|庆典|路演|会议(?!室)|开幕式/)?.[0] || '活动';
  const base = fresh(venuePreset(kind));
  const venue = t.match(/(?:场地|地点|地址|会场)(?:为|在|:)?([^\d,。;、]{2,36}?)(?=举办|办|,|。|;|$)/)?.[1] ||
    t.replace(/^(?:.*?(?:周[一二三四五六日天]|星期[一二三四五六日天]|\d+[日号]|在))?/, '')
      .match(/^(?:在)?([^,。;、]{2,32}?)(?=举办|办|举行|\d+人)/)?.[1] || '场地待定';
  const title = t.match(/(?:活动名称|标题|主题)[:为]([^,。;]{1,32})/)?.[1] ||
    t.match(/(?:人|位|举办|办)([^,。;]{0,12}?(?:快闪|发布会|市集|展览|展会|沙龙|年会|论坛|婚礼|庆典|路演|会议(?!室)|开幕式)(?:活动)?)/)?.[1] || kind;
  const brief = { title, venue, kind, w:size?.[0]??null, d:size?.[1]??null,
    people: intent.people,
    budget: intent.budget || 0,
    theme: intent.theme ?? base.theme, lighting: intent.lighting || base.lighting, intentText };
  if (size && !size.every(x => x >= 4 && x <= 80) || brief.people!=null && !(brief.people>0 && brief.people<=3000) || !Number.isFinite(brief.budget))
    throw Object.assign(Error('请检查场地尺寸、人数与预算'), { status: 422 });
  const missing = [!size && '场地宽度和进深',!brief.people && '预计人数'].filter(Boolean)
  const scene = missing.length ? null : generate({ ...base, ...brief, ...catalog, brief: intentText, venueIndex: -1, photo: '', credit: '', cam: { ...CUSTOM_CAM } });
  const warnings = scene ? [...applyBriefItems(scene,intent),...errors(scene)] : ['请补充'+missing.join('、')+'后再生成布置',...intent.issues]
  const { people, lighting } = brief;
  const remote = await review({ scenario: '根据活动类型与配置补充一条可行的布置建议',
    input: { kind, people, lighting, items:[...new Set(scene?.pt.map(p => p.type)||[])] }, context: { missing, layoutWarnings:warnings.length } },
    env, callEnterpriseAi, 7000);
  const verdict = merge({ reasoning: warnings[0] || layoutNotes(scene)[0] }, remote, start);
  return { ok: true, brief, scene, warnings, missing, suggestion: warnings[0] || verdict.verdict_label || verdict.reasoning,
    model_source: verdict.model_source, latency_ms: verdict.latency_ms };
}

// 仅按本次勾选的同意范围读取单张场地图，不读取项目内其他附件。
export async function readVenue(body,env) {
  const {jpg,consent}=body
  if (body.plan || body.drawing || body.blueprint || drawingReference({name:body.filename||body.fileName}) ||
      body.kind!=null && body.kind!=='photo' || body.purpose!=null && body.purpose!=='venue')
    throw Object.assign(Error('平面或施工图仅在本机核对，请只提交经授权的场地实拍图'),{status:422})
  const image=consent===true && typeof jpg==='string' && jpg.length<=2100000 && /^\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(jpg)
    ? Buffer.from(jpg,'base64') : null
  if(!image || image.at(-2)!==0xff || image.at(-1)!==0xd9)
    throw Object.assign(Error('请确认仅提交获得授权的场地参考图'),{status:422})
  const payload={consent:true,engine:'cloud',jpg,title:'场地布置研判',venue:'活动场地',
    brief:'只描述照片中可见的出入口、遮挡与布置动线，给出准备工作，禁止推断尺寸、人数或批准施工。',
    points:[],plan:false,change:''}
  const remote=await socketCall('/26',payload,env,19000).catch(()=>null)
  if (!remote || remote.error || remote.ok===false) return {ok:true,lines:[]}
  const lines=[...new Set([remote?.concept,remote?.note,...(Array.isArray(remote?.steps)?remote.steps.map(s=>s?.action):[])].map(safeSentence)
    .filter(s=>s && /出入|入口|出口|门|遮挡|人流|排队|动线|净空|通道|走线|障碍|疏散|立柱|视线|转角|台阶|反光|采光|坡道|电梯|布置|复尺/.test(s)))].slice(0,3)
  return {ok:true,lines}
}
