import { say } from './students.mjs';
import { day, string, unsafe, compact } from './common.mjs';
import { verdict, judge } from './ai-service.mjs';

export function diary(o) {
  const events=o.messages;
  const last=type=>events.findLast(m=>m.type===type);
  const deal=last('owner.confirm')?.payload;
  const verified=Boolean(last('delivery.confirm') && o.completedAt && o.escrow.status==='RELEASED');
  const status=verified?'已送达，发单同学已签收':last('escrow.settle')?'争议已分账，未核实送达':
    o.status==='DISPUTED'?'争议冻结，待核验':last('escrow.refund')?(o.pilot?.phase==='cancelled'?'已撤销，积分已退回':'超时退回，未核实送达'):
    last('delivery.report')?'伙伴已回报，待确认送达':deal?'已商定，待确认送达':
    last('task.accept')?'接单同学已同意，等发单人确认':last('task.quote')?'已询价，尚未商定':'正在寻找伙伴';
  const quotes=events.filter(m=>m.type==='task.quote');
  const intro=`${o.task.category}互助，询问了 ${o.rounds.length} 轮，收到 ${quotes.length} 次回应。`;
  const price=deal?`约在 ${deal.time}，商定 ${deal.points} 积分。`:`计划 ${o.task.deadline} 前，预算 ${o.task.budget} 积分。`;
  const turns=events.filter(m=>m.type==='task.counter');
  const opening=quotes.findLast(m=>m.from_agent===o.helperId);
  const exchange=opening?turns.filter(m=>m.seq>opening.seq && [m.from_agent,m.to_agent].includes(o.helperId)):[];
  const path=deal&&exchange.length?'最初报 '+opening.payload.points+' 积分，往返协商 '+exchange.length+' 次。':'';
  const change=deal && deal.points<o.task.budget ? `比预算省下 ${o.task.budget-deal.points} 积分。`:'';
  const feedback=last('review.reveal')?'双方已互评。':verified?'已开启双盲互评。':'';
  const balance=o.escrow.status==='SPLIT'||o.status==='ARBITRATED'?`仲裁划给伙伴 ${o.escrow.released} 积分。`:verified?`已放款 ${o.escrow.released} 积分。`:o.escrow.frozen?'积分仍在担保中。':'冻结积分已退回。';
  const make=(who,lead)=>{
    const v=o.voices[who];
    const helper=who===o.helperId;
    const view=helper?status.replace('伙伴已回报','我已报送达'):status;
    const receiving=helper?balance.replace('仲裁划给伙伴','仲裁划给我').replace('已放款','我已收到'):balance;
    const detail=path?(helper?'我':'对方')+path:'';
    return {...v,text:say(v,lead+detail+price+change+view+'。'+receiving+feedback)};
  };
  return {orderId:o.id,verified,status,price,balance,requester:make(o.requesterId,intro),
    helper:o.helperId?make(o.helperId,`我接下了${o.task.category}互助。`):null,
    facts:{rounds:o.rounds.length,quotes:quotes.length,counters:events.filter(m=>m.type==='task.counter').length,
      agreed:Boolean(deal),reported:Boolean(last('delivery.report')),escrow:o.escrow.status,revealed:Boolean(last('review.reveal'))}};
}
export function verifyReason(d,draft) {
  const text=compact(draft).replace(/(尚未|还没|未|没有|等待确认|待确认|待核实|未核实|未经确认|不能确认|是否|尚待|预计|等待|待)(已|确认)?(送达|送到|收到|收货|完成|交付|签收|放款|结算)/g,'');
  const claims=/送达|送抵|(?:已|成功|确认|完成|顺利|确实|终于|刚|准时|按时).{0,12}(?:送到|交付|拿到|收到|收货|完成|签收|交接完|放款|结算|到手|送回|送至)|送到[了啦手]|收到[了啦]|签收[了啦]|交付完毕|任务完成|钱货两清|delivered/.test(text);
  if (!d.verified && claims) return verdict('BLOCK_UNVERIFIED_DELIVERY','拦截未经确认的送达',1,
    [d.status,'缺少本人收货确认和担保放款的共同证据'],['unverified_delivery'],'改用当前真实进度');
  if (unsafe(draft)) return verdict('AUTO_BLOCK','不可分享敏感信息',1,['含敏感内容'],['private'],'删除敏感内容');
  const wrongTime=[...draft.matchAll(/\d{1,2}:\d{2}/g)].some(m=>!d.price.includes(m[0]));
  const prices=new Set([...d.requester.text.matchAll(/(\d+)\s*积分/g)].map(m=>Number(m[1])));
  const wrongPrice=[...draft.matchAll(/(\d+)\s*积分/g)].some(m=>!prices.has(Number(m[1])));
  if (wrongTime || wrongPrice || (!d.facts.agreed && /已商定|已达成/.test(text))) return verdict('BLOCK_INCONSISTENT','草稿与记录不符',.98,[d.price,d.status],['inconsistent'],'按实际约定修订');
  return verdict('VERIFIED','草稿符合当前进度',.95,[d.status,d.price,d.balance],[],'仅分享脱敏摘要');
}
export async function verify(s,o,auth,b) {
  const d=diary(o);
  const draft=string(b.draft ?? b.text ?? d[auth.role]?.text ?? d.requester.text,1000);
  const local=verifyReason(d,draft);
  const r=await judge(s,auth,'16','日记纪实核验',{draft},{...d.facts,verified:d.verified,price:d.price,status:d.status},local,
    {hard:local.decision!=='VERIFIED',executed:true,allowed:['VERIFIED','BLOCK_INCONSISTENT','BLOCK_UNVERIFIED_DELIVERY','AUTO_BLOCK']});
  return {...r,passed:r.decision==='VERIFIED'};
}

const xml=t=>t.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
export function card(o,side) {
  const d=diary(o);
  const v=d[side] ?? d.requester;
  const [ink,sky,accent]={
    sun:['#154653','#C1EBE5','#FFAF53'],care:['#234366','#CFE6F9','#F99281'],save:['#254B40','#DBEDC6','#ECA970']
  }[v.persona];
  const lines=Array.from(v.text).reduce((a,ch)=>{
    if (a.at(-1).length>=20 && !/[，。！、]/.test(ch)) a.push('');
    a[a.length-1]+=ch;
    return a;
  },['']);
  const height=710+lines.length*48;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="840" height="${height}" viewBox="0 0 840 ${height}" role="img">
<title>豚豚校园 · 互助日记</title>
<metadata>{"AIGC":{"Label":"1","ContentProducer":"T02","ProduceID":"${xml(o.id)}","ContentPropagator":"T02","PropagateID":"${xml(o.id)}"},"usage":"非商用","credit":"AI辅助生成"}</metadata>
<rect width="840" height="${height}" rx="42" fill="#fffaf0"/>
<path fill="${sky}" d="M0 42 Q0 0 42 0 H798 Q840 0 840 42 V384 Q607 498 391 395 Q207 328 0 423Z"/>
<circle cx="632" cy="182" r="98" fill="${accent}"/>
<path d="M0 342 Q124 296 276 331 T593 351 T840 321 V403 Q638 477 393 398 T0 424Z" fill="${ink}" opacity=".13"/>
<g stroke="${ink}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round">
<path d="M677 300 Q734 247 788 281 Q786 307 752 320 Q795 338 774 365 Q722 364 684 332" fill="#699DAA"/>
<path d="M410 302 C432 163 557 105 666 237 Q697 273 730 307 Q621 398 506 366 Q393 342 397 314Z" fill="#77B9C7"/>
<path d="M405 302 C456 269 530 330 614 319 L696 303 Q635 395 505 367 Q389 345 405 302Z" fill="#fffaf0" stroke="none"/>
<path d="M561 285 Q595 361 648 326 L615 274" fill="#5597A7"/>
<path d="M421 309 Q464 331 507 295 M468 251 Q485 227 505 250 M471 176 Q444 156 448 141 M498 159 Q495 126 523 120" fill="none"/>
</g>
<ellipse cx="506" cy="274" rx="20" ry="10" fill="#F59D83"/>
<path d="M322 363 Q396 395 489 374 T698 387 T840 377" stroke="white" stroke-width="9" fill="none"/>
<g fill="${ink}" font-family="PingFang SC,Noto Sans CJK SC,sans-serif">
<text x="60" y="83" font-size="26" letter-spacing="5">豚豚校园 · ${side==='helper'?'伙伴':'发单'}篇</text>
<text x="56" y="190" font-size="74" font-weight="700">互助日记</text>
<text x="61" y="250" font-size="27">${day(o.createdAt).replaceAll('-',' . ')}　/　${o.task.category}</text>
<circle cx="72" cy="500" r="12" fill="${accent}"/>
<text x="104" y="513" font-size="38" font-weight="600">${xml(d.status)}</text>
${lines.map((line,i)=>`<text x="62" y="${585+i*48}" font-size="32">${xml(line)}</text>`).join('')}
<path d="M62 ${height-108}H778" stroke="${ink}" opacity=".3"/>
<text x="62" y="${height-53}" font-size="23">AI辅助生成　·　仅用于本题展示，非商用</text>
<text x="776" y="${height-53}" text-anchor="end" font-size="23">T02　/　16</text>
</g></svg>`;
}
