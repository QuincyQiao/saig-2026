import {weatherName,suitableCopy} from './suggestions.mjs';
import http from 'node:http';
import {audit, maskPII, oneOf, str} from './compliance.mjs';
import {recommend} from './dietary-solver.mjs';
import {parseVoice} from './kitchen-forecast.mjs';
import {classifyReview} from './review-engine.mjs';
import {checkCopy} from './poster-engine.mjs';
import {canSend} from './loyalty-engine.mjs';

const actions={
  17:['recommend_menu','note'],
  18:['依据数量和波动给出操作提醒，不补造金额','note'],
  19:['按评价细节和语气起草店主回复，等待确认','replyText'],
  20:['改写为合规门店正文，不添加价格和销售信息','body'],
  21:['根据分层写一句到店问候，不承诺优惠金额','message']
};

const outcomes={
  17:['AUTO_RECOMMEND','ALLERGY_GUARD','BUDGET_WARN','CLARIFY'],
  18:['NEED_VERIFY','AUTO_BOOK_KEEP','INCREASE_PREP','HOLD_PREP'],
  19:['AUTO_REPLY_PRAISE','AUTO_REPLY_IMPROVE','ESCALATE_SAFETY'],
  20:['AUTO_APPROVE','AUTO_REWRITE','BLOCK_VIOLATION'],
  21:['SKIP_NO_CONSENT','SEND_COUPON']
};
function decision(code,label,confidence,evidence,action,flags=[],review=false) {
  return {ok:true,decision:code,verdict_label:'AI 裁决：'+label,confidence,reasoning:evidence.join('，'),
    evidence,risk_flags:flags,suggested_action:action,auto_executed:false,needs_human_review:review,
    model_source:'local-reasoning-engine',latency_ms:0};
}
export function localDecision(id,data) {
  switch (String(id)) {
    case '17': {
      const {parsed:p,recommendation:r}=data;
      const evidence=[p.diners+'人'+(p.groups?.length?'，需分单':p.diningType==='takeout'?'外带':'堂食'),
        '排除'+r.excludedItems.length+'道不合条件的菜品',p.budgetYuan==null?'未限定预算':'预算'+p.budgetYuan+'元',
        ...(r.items.length?[(p.mainCount??p.diners)+'份主食，含包装共'+r.totalCents/100+'元']:[])];
      if (p.avoided.length) evidence.push('避开'+p.avoidedLabels.join('、'));
      if (p.clarification||p.allergy) {
        const note=p.clarification||'请核对过敏原及交叉接触风险，以下仅供店员核对。';
        return decision(p.allergy?'ALLERGY_GUARD':'CLARIFY','等待确认',null,[...evidence,note],note,
          [p.groups.length?'split_required':'needs_confirmation'],true);
      }
      if (!r.budgetFit) evidence.push(r.notes.at(-1));
      return r.budgetFit ? decision('AUTO_RECOMMEND','已按忌口与预算配齐',null,evidence,'核对菜品和份数再下单') :
        decision(data.minimumCents===null?'ALLERGY_GUARD':'BUDGET_WARN','无法配齐主食',null,evidence,'请咨询店员或调整预算',['no_feasible_set'],true);
    }
    case '18': {
      if (data.dishes) {
        const change=data.dishes.reduce((n,d)=>n+d.expected-d.dailyAvg,0);
        return decision(change>0?'INCREASE_PREP':'HOLD_PREP',change>0?'适度增备':'控制备量',null,
          [data.historyNotice,weatherName[data.weather]+(data.isWeekend?' 周末':' 工作日'),'扫码'+data.liveOrderQty+'份，语音'+data.voiceQty+'份',
            data.historyDays?'较历史日均变化'+Math.round(change)+'份':'未建立历史均值'],'按采购规格取整，备料前核对库存');
      }
      const {alerts,entries,corrections,unresolved}=data;
      const risk=[...(corrections.length?['corrected']:[]),...(data.scan?.verified?['scan_checked']:[]),...(alerts.length?['unit_price']:[]),...(unresolved.length||!entries.length?['missing_data']:[])];
      return decision(risk.length?'NEED_VERIFY':'AUTO_BOOK_KEEP',risk.length?'请复核账目':'已识别流水',null,
        [...(data.scan?.verified?['已核对扫码净份数 '+data.scan.deductedQty]:[]),'识别'+entries.length+'笔','纠正'+corrections.length+'处','待补全'+unresolved.length+'处','价格异常'+alerts.length+'笔'],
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
        data.passed?'文案通过':data.rewritten?'已生成合规改写':'文案被拦截',null,
        ['按菜单现价比对','核查宣传和隐私边界','命中'+flags.length+'类风险'],
        '核对成品价格并保留 AI 辅助生成角标',flags,!data.passed&&!data.rewritten);
    }
    case '21': {
      const {memberIds,blockedMembers,groups}=data;
      const ok=memberIds.length>0;
      return decision(ok?'SEND_COUPON':'SKIP_NO_CONSENT',ok?'已筛选可触达会员':'无可触达对象',null,
        ['符合条件'+memberIds.length+'人','排除'+blockedMembers.length+'人',...groups.filter(g=>g.count).map(g=>g.label+' '+g.count+'人 · '+g.timing)],
        ok?'按授权渠道分组，发送前再次检查授权':'停止触达',blockedMembers.length?['consent_gate']:[],true);
    }
  }
}
// 复核通道仅发统计字段，原话与经营明细仅供本地求解及专用接口核验。
function decisionInput(id,data) {
  if(id==='17')return {diners:data.parsed.diners,split:!!data.parsed.groups.length,
    clarification:!!data.parsed.clarification,allergy:!!data.parsed.allergy,fit:data.recommendation.budgetFit,
    excludedCount:data.recommendation.excludedItems.length};
  if(id==='18')return data.dishes?{historyDays:data.historyDays,weather:data.weather,isWeekend:data.isWeekend,
    change:Math.sign(data.dishes.reduce((n,d)=>n+d.expected-d.dailyAvg,0))}:
    {items:data.entries.length,corrections:data.corrections.length,unresolved:data.unresolved.length,
      alerts:data.alerts.length,scan:!!data.scan?.verified};
  if(id==='19')return {rating:data.rating,sentiment:data.sentiment,sarcasm:data.sarcasm,topics:data.painPoints};
  if(id==='20')return {passed:data.passed,rewritten:!!data.rewritten,flags:data.hits.map(h=>h.category)};
  return {eligible:data.memberIds.length,blocked:data.blockedMembers.length};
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
  async function send(kind,id,payload,interactive=false) {
    if (/^(1|true)$/i.test(env.SAIG_AI_OFFLINE) || !env.SAIG_AI_SOCKET) return null;
    try {
      const body=Buffer.from(JSON.stringify({consent:true,...payload},(key,value)=>
        /^(?:system|prompt|system_prompt|model|token|password|secret|apiKey)$/i.test(key)?undefined:
        typeof value==='string'?maskPII(value):value));
      if (body.length>(kind==='judge'?11900:23500)) return null;
      const maxWait=interactive?5500:1280;
      const timeout=Math.min(maxWait,Math.max(1,Math.trunc(Number(interactive?env.SAIG_AI_WORK_TIMEOUT_MS||env.SAIG_AI_TIMEOUT_MS:env.SAIG_AI_TIMEOUT_MS)||maxWait)));
      let timer;
      try {
        return await Promise.race([post(env.SAIG_AI_SOCKET,'/'+kind+'/'+id,body,timeout),
          new Promise(resolve=>{timer=setTimeout(()=>resolve(null),timeout);})]);
      } finally {clearTimeout(timer);}
    } catch { return null; }
  }
  return async function assess(id,scenario,input,data,{work=false,context={},structured,quick=false}={}) {
    id=oneOf(String(id),Object.keys(actions));
    const start=Date.now();
    let local=localDecision(id,data);
    if(quick)return {aiJudge:local,data,copy:null};
    const [action,key]=actions[id];
    const ctx={choices:outcomes[id]};
    const groups=id==='21'?data.groups.filter(g=>g.count):[];
    const schema=groups.length>1
      ?Object.fromEntries(groups.map(g=>[g.segment,g.label+'的单独问候。中文纯文本，六十字内，句式不同，不承诺优惠或赠品']))
      :{[key]:'中文纯文本，不超过100字'};
    const [remote,generated]=await Promise.all([
      send('judge',id,{scenario,input:decisionInput(id,data),context:ctx}),
      work && send('work',id,structured?
        {action:structured.action,input:structured.input,context:structured.context,schema:structured.schema}:
        {action,input,context,schema},!!structured && (id==='18'&&data.unresolved?.length>0||id==='17'&&data.parsed?.provisional===true))
    ]);
    // 自由表达只进专用结构化接口，按原文和当前门店数据重新求解，不采纳模型给出的账单、权限或收款动作。
    if(structured&&generated?.ok&&generated.data&&typeof generated.data==='object'&&!Array.isArray(generated.data)){
      try{
        const checked=structured.resolve(generated.data);
        if(checked){
          const decision=localDecision(id,checked);
          data=checked;
          local=decision;
        }
      }catch{/* 不合约的字段不能中断本地复核。 */}
    }
    // 外部通道不能替代本地价格、授权、隐私或发布校验。
    if (!data.parsed?.usedHints && !data.usedHints && remote && remote.ok!==false && remote.decision===local.decision &&
        [remote.verdict_label,remote.reasoning,remote.suggested_action].every(t=>typeof t==='string'&&t.trim()&&t.length<=360&&!audit(t).length&&!/[a-z]{3,}|\d+\s*ms/i.test(t))) {
      // 仅采纳同向复核，不让自由文字覆盖可追溯的核价、授权、库存依据。
      const scored=remote.confidence_available===true && Number.isFinite(remote.confidence) && remote.confidence>=0 && remote.confidence<=1;
      Object.assign(local,{confidence:scored?remote.confidence:null,confidence_available:scored,model_source:remote.model||'gateway'});
      if (remote.needs_human_review===true) {local.needs_human_review=true;local.auto_executed=false;}
    }
    local.latency_ms=Date.now()-start;
    const msg=generated?.ok && generated.data?.[key];
    const copy=suitableCopy(msg)&&(!structured||id==='17'&&/核对|确认/.test(msg)&&!/[0-9]|元|免|收|盒|份量不足|堂食|带走|打包|过敏|放心/.test(msg))?msg.trim():null;
    if(groups.length>1) {
      const messages={};
      for (const g of groups) {
        const msg=generated?.ok&&generated.data?.[g.segment];
        if (suitableCopy(msg)) messages[g.segment]=msg.trim();
      }
      return {aiJudge:local,copy,messages,data};
    }
    return {aiJudge:local,copy,data};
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
  return (await assess(id,'门店业务条件复核',{},data)).aiJudge;
}
