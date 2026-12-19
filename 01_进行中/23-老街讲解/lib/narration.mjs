import { answerQuestion, getBuildings } from './qa.mjs';

const normalize = text => text.normalize('NFKC').toLowerCase().replace(/[’‘]/g,"'").replace(/\s+/g,' ').trim();
const quote = s => s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');

// Recognize whole neutral requests only. A familiar building name must
// never validate the rest of a question about a person, date or legend.
export function guideQuery(input,sites=getBuildings()) {
  const base=answerQuestion(input,sites);
  const raw=typeof input.question==='string'?input.question.trim():'';
  if(!base.unverified || !raw || raw.length>240 || /[@\u200b-\u200f\u202a-\u202e]/u.test(raw))return base;
  const focus=sites.find(b=>b.id===(input.buildingId||input.context?.buildingId));
  const words=new Map();
  for(const b of sites)for(const a of [...b.aliases,b.name.zh,b.name.en]){
    if(a)words.set(normalize(a),b);
  }
  const re=new RegExp([...words.keys()].sort((a,b)=>b.length-a.length).map(quote).join('|'),'gu');
  const names=[];
  const en=base.lang==='en';
  const shape=normalize(raw).replace(/[?!。.!]+$/u,'').replace(re,m=>{names.push(words.get(m));return '@'})
    .replace(/^(?:你好[, ]*|麻烦(?:你)?|请问(?:一下)?[, ]*|请(?:你)?|能不能|能否|please |(?:can|could|would) you (?:please )?)+/,'')
    .replace(/\s*,\s*/g,',').replace(/[呀呢啊吧]$/,'');
  const single=names[0]||focus;
  const answerFor=b=>answerQuestion({question:b.name[base.lang],lang:base.lang,buildingId:b.id},sites);
  if(names.length===2 && names[0]!==names[1] &&
    /^(?:比较|对比)(?:一下)?@(?:和|与|跟)@$|^(?:(?:带(?:爸妈|父母|家人|朋友|孩子))?(?:慢慢)?(?:逛(?:逛)?老街|散步|漫步|打卡)(?:时)?,)?(?:对比(?:一下)?|比较(?:一下)?)?@(?:和|与|跟)@(?:的)?(?:建筑风格|建筑|风格|看点)?(?:有(?:什么|哪些|何)(?:不同|区别|不一样)(?:的看点)?|各有什么看点|的区别|有什么看点)$|^(?:compare @ (?:and|with) @(?: for (?:a )?(?:slow |short )?walk)?|how do @ and @ differ(?: in (?:style|architecture))?|what(?:'s| is) the difference between @ and @)$/.test(shape)){
    const parts=names.map(answerFor);
    if(parts.some(x=>x.unverified))return base;
    return {...parts[0],answer:parts.map(x=>x.answer).join(' ').replace(/Xian'an Fang/gi,'Xian’an Fang'),
      context:null, facts:parts.flatMap(x=>x.facts||[]), matchedBuildings:parts.flatMap(x=>x.matchedBuildings),sources:parts.flatMap(x=>x.sources),
      followUps:[...new Set(parts.flatMap(x=>x.followUps.slice(0,2)))]};
  }
  if(names.length>1 || !single)return base;
  const simple=shape.replace(/(?:这栋|这座|这个)(?:楼|建筑|景点|房子)|this (?:building|site|place)|^it$/,'@');
  if(/^(?:带我(?:看看|逛逛|了解一下)|介绍一下|讲讲|给我讲讲|我想听听|我想了解)@(?:的)?(?:故事|历史|前世今生)?$|^@(?:有(?:哪些|什么|啥)看点|有什么特别的|有什么值得(?:一?看|关注|留意)(?:的)?|有何特色|有什么来头|值得看什么|有哪些亮点)$|^(?:(?:tell me (?:a (?:little|bit) |more )?about|describe|what is special about|what should i (?:see|look (?:out )?for) (?:at|in)) (?:the )?@|what(?:'s| is) (?:the )?@ (?:known|famous) for|what makes (?:the )?@ (?:special|interesting)|why is @ (?:special|famous))$/.test(simple)){
    return answerFor(single);
  }
  if(/^@(?:的)?(?:地址和交通|地址和交通方式|怎么坐地铁去|在哪,?坐地铁怎么去)$|^how (?:do|can) i (?:reach|get to) @ by (?:subway|metro)$/.test(simple)){
    return answerQuestion({question:en?'How do I get to '+single.name.en+' by metro?':'坐地铁怎么去'+single.name.zh+'？',lang:base.lang},sites);
  }
  return base;
}

const rotate=(rows,offset)=>!rows.length?[]:rows.slice(offset%rows.length).concat(rows.slice(0,offset%rows.length));
function rank(rows,keys,getKey){
  const preferred=Array.isArray(keys)?keys.slice(0,24).flatMap(key=>rows.filter(row=>getKey(row)===key)):[];
  return [...new Set([...preferred,...rows])];
}

export function narrate(local,input,selection,sites=getBuildings()){
  const n=Number.isSafeInteger(input.repeat)?Math.max(0,input.repeat):0;
  const lang=local.lang, en=lang==='en';
  const seed=Array.from(normalize(String(input.question||''))+'|'+lang+'|'+(input.buildingId||''))
    .reduce((acc,c)=>(acc*31+c.codePointAt(0))>>>0,17);
  const out={...local};
  out.sources=rank(local.sources,selection?.sourceIds,s=>s.id);
  out.followUps=rotate(rank(local.followUps||[],selection?.followUps,q=>q),n);
  if(local.unverified){
    if(n)out.answer=(en?'No verified historical record found. ':'暂无确切资料。')+
      (en?['The archive does not cover that detail.','I can only confirm what the records document.','That point is still unverified.']:
        ['手头的档案没有写明这个细节。','这条说法还没有可以核实的出处。','现有资料不足以确认这一点。'])[(seed+n)%3];
    return out;
  }
  const site=local.matchedBuildings.length===1 && sites.find(b=>b.id===local.matchedBuildings[0].id);
  const chapter=site?.summary?.[lang];
  const broad= !/(?:多少|哪|什么(?:时候|银行|机构|店|用途|业态|乐曲|钟曲|文物|风格|结构)|何时|以前|现在|原来|原先|年份|有多|怎么|年代|时间|建筑风格|who |when |where |which |how |what (?:did|was)|style|built|used |clock)/i.test(input.question);
  // A new angle is a whole existing sentence. Never paraphrase dates
  // or move an excerpt to a different building's list of sources.
  if(chapter && broad && out.answer.includes(chapter) && (n||Number.isInteger(selection?.highlight))){
    const sentences=Array.from(new Intl.Segmenter(lang,{granularity:'sentence'}).segment(chapter),s=>s.segment.trim()).filter(Boolean);
    if(sentences.length>1){
      const selected=selection?.highlight;
      const index=(Number.isInteger(selected)&&selected>=0&&selected<sentences.length?selected:seed);
      const angle=sentences[(index+n)%sentences.length];
      if(n)out.answer=out.answer.replace(chapter,()=>angle);
      else if(angle!==sentences[0])out.answer=out.answer.replace(chapter,()=>[angle,...sentences.filter(s=>s!==angle)].join(en?' ':''));
    }
  }
  if(n && out.answer===local.answer){
    const reference=out.sources[0];
    const label=reference?.page?(en?'Page '+reference.page:'第'+reference.page+'页'):reference?.doc;
    const intros=en?['The record gives this detail. ','Here is the documented information. ','From the archive'+(label?' ('+label+')':'')+'. ']:
      ['可以从这段记载看起。','资料里有这样一条记录。','再对照一下'+(label?'「'+label+'」':'原文')+'。'];
    out.answer=intros[(seed+n)%intros.length]+local.answer;
  }
  return out;
}

