import {weatherName,suitableCopy} from './suggestions.mjs';
import http from 'node:http';
import {audit, maskPII, oneOf, str} from './compliance.mjs';
import {recommend} from './dietary-solver.mjs';
import {parseVoice} from './kitchen-forecast.mjs';
import {classifyReview} from './review-engine.mjs';
import {checkCopy} from './poster-engine.mjs';
import {canSend} from './loyalty-engine.mjs';

const actions={
  17:['根据已核价的组合给出一句用餐提示，不添加菜品和价格','note'],
  18:['依据数量和波动给出操作提醒，不补造金额','note'],
  19:['按评价细节和语气起草店主回复，等待确认','replyText'],
  20:['改写为合规门店正文，不添加价格和销售信息','body'],
  21:['根据分层写一句到店问候，不承诺优惠金额','message']
};

function decision(code,label,confidence,evidence,action,flags=[],review=false) {
  return {ok:true,decision:code,verdict_label:'AI 裁决：'+label,confidence,reasoning:evidence.join('，'),
    evidence,risk_flags:flags,suggested_action:action,auto_executed:!review,needs_human_review:review,
    model_source:'local-reasoning-engine',latency_ms:0};
}
export function localDecision(id,data) {
  switch (String(id)) {
    case '17': {
      const {parsed:p,recommendation:r}=data;
      const evidence=[p.diners+'人'+(p.diningType==='takeout'?'外带':'堂食'),
        '排除'+r.excludedItems.length+'道不合条件的菜品',p.budgetYuan==null?'未限定预算':'预算'+p.budgetYuan+'元',
        '含包装共'+r.totalCents/100+'元'];
      if (p.avoided.length) evidence.push('避开'+p.avoidedLabels.join('、'));
      if (!r.budgetFit) evidence.push(r.notes.at(-1));
      return r.budgetFit ? decision('AUTO_RECOMMEND','已按忌口与预算配齐',0.97,evidence,'核对菜品和份数再下单') :
        decision(data.minimumCents===null?'ALLERGY_GUARD':'BUDGET_WARN','无法配齐主食',0.99,evidence,'请咨询店员或调整预算',['no_feasible_set'],true);
    }
    case '18': {
      if (data.dishes) {
        const change=data.dishes.reduce((n,d)=>n+d.expected-d.dailyAvg,0);
        return decision(change>0?'INCREASE_PREP':'HOLD_PREP',change>0?'适度增备':'控制备量',data.historyDays>=28?0.9:0.72,
          [data.historyDays+'天历史',weatherName[data.weather]+(data.isWeekend?' 周末':' 工作日'),'扫码'+data.liveOrderQty+'份，语音'+data.voiceQty+'份',
            '较历史日均变化'+Math.round(change)+'份'],'按采购规格取整，备料前核对库存');
      }
      const {alerts,entries,corrections,unresolved}=data;
      const risk=[...(alerts.length?['unit_price']:[]),...(unresolved.length||!entries.length?['missing_data']:[])];
      return decision(risk.length?'NEED_VERIFY':'AUTO_BOOK_KEEP',risk.length?'请复核账目':'已识别流水',risk.length?0.78:0.96,
        ['识别'+entries.length+'笔','纠正'+corrections.length+'处','待补全'+unresolved.length+'处','价格异常'+alerts.length+'笔'],
        risk.length?'核实数量、单价和实收':'核对当日收支',risk,!!risk.length);
    }
    case '19': {
      const urgent=data.painPoints.includes('卫生');
      return decision(urgent?'ESCALATE_SAFETY':data.sentiment==='positive'?'AUTO_REPLY_PRAISE':'AUTO_REPLY_IMPROVE',
        data.sentimentLabel+'，待店主确认',data.confidence,[data.rating+'星',data.sarcasm?'识别到反讽':'按语义和评分综合判断',...data.painPoints],
        urgent?'立即核查原料和卫生记录':'核对回复内容并由店主确认',data.urgentAlert?['urgent']:[],true);
    }
    case '20': {
      const flags=data.hits.map(h=>h.category);
      return decision(data.passed?'AUTO_APPROVE':data.rewritten?'AUTO_REWRITE':'BLOCK_VIOLATION',
        data.passed?'文案通过':data.rewritten?'已生成合规改写':'文案被拦截',0.98,
        ['按菜单现价比对','核查宣传和隐私边界','命中'+flags.length+'类风险'],
        '核对成品价格并保留 AI 辅助生成角标',flags,!data.passed&&!data.rewritten);
    }
    case '21': {
      const {memberIds,blockedMembers,groups}=data;
      const ok=memberIds.length>0;
      return decision(ok?'SEND_COUPON':'SKIP_NO_CONSENT',ok?'已筛选可触达会员':'无可触达对象',0.98,
        ['符合条件'+memberIds.length+'人','排除'+blockedMembers.length+'人',...groups.filter(g=>g.count).map(g=>g.label+' '+g.count+'人 · '+g.timing)],
        ok?'按授权渠道分组，发送前再次检查授权':'停止触达',blockedMembers.length?['consent_gate']:[],true);
    }
  }
}
function transport(socketPath,path,body,timeout) {
  return new Promise((resolve,reject)=>{
    const req=http.request({socketPath,path,method:'POST',agent:false,signal:AbortSignal.timeout(timeout),
      headers:{'Content-Type':'application/json','Content-Length':body.length}},res=>{
      const chunks=[];
      let size=0;
      res.on('error',reject);
      res.on('data',c=>{
        size+=c.length;
        if (size>65536) res.destroy(new Error('AI 响应过长'));
        else chunks.push(c);
      });
      res.on('end',()=>{
        if (res.statusCode!==200) return resolve(null);
        try {resolve(JSON.parse(Buffer.concat(chunks).toString()));} catch {resolve(null);}
      });
    });
    req.on('error',reject);
    req.end(body);
  });
}
export function createAI(env=process.env, post=transport) {
  async function send(kind,id,payload) {
    if (/^(1|true)$/i.test(env.SAIG_AI_OFFLINE) || !env.SAIG_AI_SOCKET) return null;
    try {
      const body=Buffer.from(JSON.stringify({consent:true,...payload},(key,value)=>
        /^(?:system|prompt|system_prompt|model|token|password|secret|apiKey)$/i.test(key)?undefined:
        typeof value==='string'?maskPII(value):value));
      if (body.length>(kind==='judge'?11900:23500)) return null;
      const timeout=Math.min(1280,Math.max(1,Math.trunc(Number(env.SAIG_AI_TIMEOUT_MS)||1280)));
      let timer;
      try {
        return await Promise.race([post(env.SAIG_AI_SOCKET,'/'+kind+'/'+id,body,timeout),
          new Promise(resolve=>{timer=setTimeout(()=>resolve(null),timeout);})]);
      } finally {clearTimeout(timer);}
    } catch { return null; }
  }
  return async function assess(id,scenario,input,data,{work=false,context={}}={}) {
    id=oneOf(String(id),Object.keys(actions));
    const start=Date.now(), local=localDecision(id,data);
    const [action,key]=actions[id];
    const ctx={...context,evidence:local.evidence,choices:[local.decision]};
    const groups=id==='21'?data.groups.filter(g=>g.count):[];
    const schema=groups.length>1
      ?Object.fromEntries(groups.map(g=>[g.segment,g.label+'的单独问候。中文纯文本，六十字内，句式不同，不承诺优惠或赠品']))
      :{[key]:'中文纯文本，不超过100字'};
    const [remote,generated]=await Promise.all([
      send('judge',id,{scenario,input,context:ctx}),
      work && send('work',id,{action,input,context:ctx,schema})
    ]);
    // 外部通道不能替代本地价格、授权、隐私或发布校验。
    if (remote && remote.ok!==false && remote.decision===local.decision &&
        Number.isFinite(remote.confidence) && remote.confidence>=0 && remote.confidence<=1 &&
        [remote.verdict_label,remote.reasoning,remote.suggested_action].every(t=>typeof t==='string'&&t.trim()&&t.length<=360&&!audit(t).length&&!/[a-z]{3,}|\d+\s*ms/i.test(t))) {
      const {verdict_label,reasoning,confidence,suggested_action}=remote;
      Object.assign(local,{verdict_label,reasoning,confidence,suggested_action,model_source:remote.model||'gpt-6.3-astra'});
      if (remote.needs_human_review===true) {local.needs_human_review=true;local.auto_executed=false;}
    }
    local.latency_ms=Date.now()-start;
    const msg=generated?.ok && generated.data?.[key];
    const copy=suitableCopy(msg)?msg.trim():null;
    if(groups.length>1) {
      const messages={};
      for (const g of groups) {
        const msg=generated?.ok&&generated.data?.[g.segment];
        if (suitableCopy(msg)) messages[g.segment]=msg.trim();
      }
      return {aiJudge:local,copy,messages};
    }
    return {aiJudge:local,copy};
  };
}

// 通用裁决仅分析本次输入和公开菜单，不经此接口读取店主的私有账本、草稿或会员名单。
export async function judgeRequest(assess,menu,b) {
  const scenario=str(b.scenario,120);
  const inferred=[[/记账|备料|流水|ledger|forecast|voice/i,'18'],[/评价|差评|回复|review/i,'19'],
    [/海报|文案|poster|copy/i,'20'],[/老客|会员|复购|loyalty|member/i,'21']].find(([r])=>r.test(scenario))?.[1];
  const id=oneOf(String(b.orderId??inferred??17),Object.keys(actions));
  const input=b.input??{};
  const fields=typeof input==='object'?input:{};
  const text=typeof input==='string'?input:fields.text??fields.content??fields.query??fields.transcript??'';
  const context=typeof b.context==='object'&&b.context?b.context:{};
  let data;
  if (id==='17') data=recommend(menu,{...context,...fields,query:text});
  if (id==='18') data=parseVoice(text || '待补全',menu);
  if (id==='19') data={...classifyReview({content:str(text,1200),rating:fields.rating??3}),rating:fields.rating??3};
  if (id==='20') data=checkCopy(menu,{...fields,body:fields.body??text});
  if (id==='21') {
    const eligible=canSend(fields);
    data={memberIds:eligible?[1]:[],blockedMembers:eligible?[]:[1],groups:[]};
  }
  return (await assess(id,scenario,input,data,{context})).aiJudge;
}
