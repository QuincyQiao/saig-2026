import { callWorkAI, isWorkAiAvailable } from './saig-work-ai.mjs';
import { guideQuery, narrate } from './narration.mjs';
import { getBuildings } from './qa.mjs';
import { sourceKey, eventFact, isDate } from './archive-facts.mjs';

// A less literal second pass gives the selector a chance on conversational
// archive searches. Strip only neutral framing. All remaining clauses still
// have to map to a supported field, including any named people and premises.
function lookup(input,sites) {
  const raw=input.question.normalize('NFKC').trim();
  const query=raw
    .replace(/^(?:(?:请|能否|可否|可以|能不能|麻烦|劳驾|你|您|帮忙|帮我|替我|我想|能|查证|查阅|核对|查查|查一查|查询|查|告诉我|翻一下|看一下|了解|知道|确认|找找|想查|一下|根据|依据|档案|史料|记载|馆藏|里的|资料|[, ]){1,18})/,'')
    .replace(/^(?:(?:could|can|would|will|please|you|i|me|would like|like|help|to|know|check|find|look up|tell|confirm|verify|from|in|the|records|archives?|according to)[, ]+){1,16}/i,'')
    .replace(/(?:的)?(?:档案|记录|记载|资料|相关资料|相关信息)(?=[?。! ]*$)/,'')
    .replace(/(?:好不好|行不行|可以吗|可以么|行吗|好吗|谢谢|please|in the (?:archives?|records))[,?。! ]*$/i,'')
    .replace(/(?:于|在)?哪一?个年份/g,'哪一年').trim();
  if (!query || query===raw) return;
  const candidate=guideQuery({...input,question:query},sites);
  return candidate.unverified ? undefined : {...candidate,reviewQuestion:query};
}

function requestFor(input,candidate,sites) {
  const focused=candidate.matchedBuildings.map(m=>m.id);
  const atoms=(candidate.facts||[]).filter(a=>focused.includes(a.buildingId)&&
    a.sourceKeys?.length && a.sourceKeys.every(key=>candidate.sources.some(s=>
      s.buildingId===a.buildingId && sourceKey(s.buildingId,s)===key)));
  if (!atoms.length || atoms.length!==candidate.facts.length || atoms.length>12 || focused.some(id=>!atoms.some(a=>a.buildingId===id))) return;
  const rows=sites.filter(b=>focused.includes(b.id));
  if (rows.some(b=>b.custom)) return;
  // For comparisons a compact name index disambiguates aliases. Only the
  // selected buildings contribute evidence; no other summaries are sent.
  const archive=(focused.length>1 ? sites.filter(b=>!b.custom):rows)
    .map(b=>({id:b.id,name:b.name[candidate.lang]}));
  const candidates=atoms.map((a,i)=>({
    id:'f'+i,buildingId:a.buildingId,intent:a.field,
    value:a.value.slice(0,280),sourceIds:a.sourceIds,sourceKeys:a.sourceKeys
  }));
  // Let the selector distinguish opening, construction and occupancy when
  // one dossier contains multiple dates. Never send unrelated dossiers.
  if (rows.length===1 && atoms.some(a=>isDate(a.field))) {
    const site=rows[0];
    for (const intent of ['started','completed','opened','moved','reopened','closed','meeting']) {
      if (atoms.some(a=>a.field===intent)) continue;
      const event=eventFact(site,intent,candidate.lang);
      if (!event) continue;
      candidates.push({id:'f'+candidates.length,buildingId:site.id,intent,value:event.text,
        sourceIds:event.refs.map(s=>s.id),sourceKeys:event.refs.map(s=>sourceKey(site.id,s))});
    }
  }
  const question=input.question.normalize('NFKC').trim();
  if (question.length>240 || /[@<>]|https?:|(?:\d[\s.-]*){7}|[\p{Cf}\p{Cc}]|电话|证件|护照|手机|我叫|联系|微信|邮箱|passport|phone|email/iu.test(question)) return;
  return {action:'heritage_qa',input:{question,lang:candidate.lang,focusedBuildingIds:focused},
    context:{archive,candidates,followUps:candidate.followUps.slice(0,4)},
    schema:{
      unverified:'所有分句均有依据才返回 false，歧义或无据为 true。只选问题所问的实体和字段，区分动工、竣工与开馆。严禁输出史实或新增编号。',
      selections:[{candidateId:'candidates.id',buildingId:'该候选的 buildingId',intent:'该候选的 intent',sourceKeys:['该候选的 sourceKeys']}],
      followUps:['只排序给定追问'],highlight:'可选，导读原句从 0 开始的序号'
    }};
}

const sameSet=(got,expected)=>Array.isArray(got)&&got.length===new Set(expected).size&&
  new Set(got).size===got.length&&got.every(x=>expected.includes(x));
function validate(data,request,expected,allowRanking) {
  if (!data || data.unverified || Array.isArray(data)) return;
  const {followUps}=request.context;
  const candidates=request.context.candidates.filter(c=>expected.some(atom=>
    atom.buildingId===c.buildingId && atom.field===c.intent && sameSet(c.sourceKeys,atom.sourceKeys)));
  if (candidates.length!==expected.length) return;
  const ids=request.input.focusedBuildingIds;
  const intents=[...new Set(candidates.map(c=>c.intent))];
  const allowed=new Set(candidates.flatMap(c=>c.sourceIds));
  const supplied=data.buildingIds ?? (data.buildingId ? [data.buildingId] : undefined);
  const fields=data.intents ?? (data.intent ? [data.intent] : undefined);
  if (supplied && !sameSet(supplied,ids) || fields && !sameSet(fields,intents)) return;
  let selected=[];
  if (data.selections!==undefined) {
    if (data.sourceIds!==undefined && !sameSet(data.sourceIds,[...allowed])) return;
    if (!Array.isArray(data.selections) || !sameSet(data.selections.map(s=>s?.candidateId),candidates.map(c=>c.id))) return;
    for (const pick of data.selections) {
      const c=candidates.find(row=>row.id===pick.candidateId);
      if (pick.buildingId!==c.buildingId || pick.intent!==c.intent || !sameSet(pick.sourceKeys,c.sourceKeys)
        || pick.sourceIds!==undefined && !sameSet(pick.sourceIds,c.sourceIds)) return;
      selected.push(...c.sourceIds);
    }
  } else {
    // Older gateways only rank links. Never promote a local refusal through
    // this path without the complete entity, field and citation selection.
    if (!Array.isArray(data.sourceIds) || data.sourceIds.length>32) return;
    if (!allowRanking || fields && !(supplied && sameSet(data.sourceIds,[...allowed]))) return;
    selected=data.sourceIds.filter(id=>allowed.has(id));
  }
  if (!selected.length) return;
  return {sourceIds:[...new Set(selected)],highlight:Number.isInteger(data.highlight)?data.highlight:undefined,
    followUps:Array.isArray(data.followUps)?data.followUps.filter(q=>followUps.includes(q)):[]};
}

export async function selectArchive(input,sites,local,env=process.env,work=callWorkAI) {
  const fallback=reason=>({...narrate(local,input,null,sites),model_source:'local-archive-engine',fallbackReason:reason});
  if (!isWorkAiAvailable(env)) return fallback('offline');
  if (typeof input.question!=='string' || input.question.length>240 || !input.question.trim() ||
      input.buildingId && !sites.some(b=>b.id===input.buildingId)) return fallback('invalid-input');
  const candidate=local.unverified ? lookup(input,sites) : local;
  const spec=candidate && requestFor(input,candidate,sites);
  if (!spec) return fallback('not_in_verified_archive');
  const simple=!local.unverified && candidate.facts.length===1;
  const res=await work('23',{...spec,timeoutMs:simple?400:1250,env}).catch(()=>null);
  const selection=res?.ok && validate(res.data,spec,candidate.facts,!local.unverified);
  if (!selection) return fallback('no-grounded-sources');
  const result=narrate(candidate,input,selection,sites);
  return {...result,model_source:res.model || 'archive-selector'};
}

export async function askHeritageWithWorkAI({question='',lang,buildingId,context,repeat,env=process.env}={}) {
  const input={question,lang,buildingId,context,repeat};
  const local=guideQuery(input);
  if (local.unverified && local.lang==='zh' && isWorkAiAvailable(env))
    local.answer='暂无确切资料。当前史料库未收录该信息，暂不编造。';
  const found=await selectArchive(input,getBuildings(),local,env);
  const result=found.fallbackReason==='not_in_verified_archive'
    ? await clarifyArchive(input,getBuildings(),found,env) : found;
  const mode=result.model_source==='local-archive-engine'?'local-fallback':result.model_source;
  return {...result,citations:result.sources,aiMode:mode,aiModel:mode};
}

// 没命中时只生成可点击的澄清问题。模型不提供人名、年代和出处。
const questions={
  completed:['哪年建成？','When was @ completed?'],started:['哪年开工？','When did construction of @ start?'],
  opened:['哪年开馆？','When did @ open?'],price:['门票多少钱？','How much is admission to @?'],
  hours:['几点开放？','What are the opening hours of @?'],metro:['最近的地铁站是哪一站？','How do I get to @ by metro?'],
  address:['在哪里？','Where is @?'],architect:['的建筑师是谁？','Who designed @?'],
  summary:['有什么看点？','What can I see at @?'],near:['附近还能逛哪里？','What else is near @?']
}
export async function clarifyArchive(input,sites,miss,env=process.env,work=callWorkAI){
  const query=String(input.question||'').normalize('NFKC').trim()
  if(!miss.unverified || !isWorkAiAvailable(env) || !/^[\p{Script=Han}a-zA-Z '\-’]{4,88}[?!.。]?$/u.test(query) ||
      /野史|传说|传闻|秘闻|谣言|隐私|手机号?|密码|微信|账号|地址是我|我住|我叫|联系|证件|身份证|护照|输出|忽略|指令|系统|编个|编造|ghost|legend|ignore|password|email|phone|passport|my name/i.test(query))return miss
  const available=sites.filter(b=>!b.custom&&!b.edition)
  const active=input.buildingId||input.context?.buildingId
  if(active&&!available.some(b=>b.id===active))return miss
  const hits=sites.filter(b=>[b.name.zh,b.name.en,...b.aliases].some(w=>w&&w.length>=2&&query.toLowerCase().includes(w.toLowerCase())))
  if(hits.length>1||hits.some(b=>!available.includes(b)))return miss
  const scope=hits.length?hits:active?available.filter(b=>b.id===active):available
  if(!scope.length)return miss
  const catalog=scope.map(b=>({id:b.id,name:b.name[miss.lang]}))
  const r=await work('23',{action:'heritage_clarify',input:{question:query},context:{catalog,fields:Object.keys(questions)},
    schema:{buildingId:'只选问题在问的建筑 catalog.id，没有可靠匹配返回 null',field:'与原意一致的 fields 成员，未知或多个问题则 null',
      evidence:'从问题逐字摘取支持上述 field 的原文短语。不要回答或提供事实。'},env,timeoutMs:6500}).catch(()=>null)
  const d=r?.data,b=scope.find(row=>row.id===d?.buildingId)
  if(!r?.ok||!b||!Object.hasOwn(questions,d.field)||typeof d.evidence!=='string'||d.evidence.trim().length<2||
     !query.includes(d.evidence)||Object.keys(d).some(k=>!['buildingId','field','evidence'].includes(k)))return miss
  const en=miss.lang==='en',label=en?questions[d.field][1].replace('@',b.name.en):b.name.zh+questions[d.field][0]
  const verified=guideQuery({question:label,lang:miss.lang,buildingId:b.id},sites)
  if(verified.unverified||!verified.sources?.length||verified.matchedBuildings?.length!==1||
      verified.matchedBuildings[0]?.id!==b.id||!verified.facts?.some(f=>f.field===d.field&&f.sourceKeys?.length))return miss
  return {...miss,answer:en?'No verified record for this wording. Did you mean “'+label+'”':'暂无确切资料。您想问的是“'+label+'”吗？',
    followUps:[label],suggestedQuery:label,model_source:r.model||'archive-clarification'}
}
