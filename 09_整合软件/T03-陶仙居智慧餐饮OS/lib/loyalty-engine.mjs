import {availableDish,diningFacts,messageProblem} from './member-facts.mjs';
import {storeClaims} from './store-facts.mjs';
import {marketingNote} from './suggestions.mjs';
import {randomUUID,createHash} from 'node:crypto';
import {guard, lookup, maskPII, number, oneOf, requireThat, shopDate, str, strings, cents} from './compliance.mjs';

const birthday = {title:'满25减8 生日鱼籽面专属券',minSpend:25,discountAmount:8};
const milestone = {title:'满20减5 老客回馈券',minSpend:20,discountAmount:5};
function issue(member,offer,kind) {
  const coupon={...offer,id:randomUUID(),memberId:member.id,kind,status:'unused',issuedAt:new Date().toISOString(),
    expiresOn:shopDate(kind==='birthday'?30:45)};
  member.coupons.unshift(coupon);
  return coupon;
}
export function available(member) {
  return member.coupons.filter(c=>c.memberId===member.id&&c.status==='unused'&&!c.usedAt&&c.expiresOn>=shopDate());
}
export function redeem(member,id,totalCents) {
  const c=lookup(member.coupons,id);
  requireThat(c.memberId===member.id && available(member).includes(c),'券已使用、已过期或归属不符',409);
  requireThat(totalCents>=cents(c.minSpend),'未达到用券门槛',422);
  const discountCents=cents(c.discountAmount);
  requireThat(discountCents<=totalCents,'抵扣金额无效',422);
  c.status='used';
  c.usedAt=new Date().toISOString();
  const paidCents=totalCents-discountCents;
  return {couponId:id,discountCents,paidCents,paidAmount:paidCents/100,actualPaidYuan:paidCents/100};
}
export function consent(member,b) {
  const allowed=oneOf(b.consent,[true,false]);
  const channel=allowed?oneOf(b.consentChannel??'wechat',['wechat','sms']):'none';
  const now=new Date().toISOString();
  Object.assign(member,{consent:allowed,status:allowed?'active':'unsubscribed',consentChannel:channel,
    consentAt:allowed?now:null,unsubscribedAt:allowed?null:now});
}
export function join(state,b) {
  const birthdayMonth=b.birthdayMonth ? number(b.birthdayMonth,1,12) : null;
  const serial=state.members.length+1001;
  const member={id:'M'+randomUUID(),nickname:maskPII(str(b.nickname,32)),virtualPhone:'模拟号-'+String(serial%10000).padStart(4,'0'),
    favoriteDish:maskPII(str(b.favoriteDish,60,true)),tasteNote:maskPII(str(b.tasteNote,80,true)),birthdayMonth,
    points:20,visitCount:0,totalSpentCents:0,joinedAt:new Date().toISOString(),lastVisitAt:null,coupons:[]};
  consent(member,b);
  if (!member.consent) { member.status='pending'; member.unsubscribedAt=null; }
  if (birthdayMonth===Number(shopDate().slice(5,7))) issue(member,birthday,'birthday');
  state.members.unshift(member);
  return member;
}
export function reward(member,paidCents,previousPaid=null) {
  const previous=previousPaid??0;
  const pointsEarned=Math.floor(paidCents/100)-Math.floor(previous/100), old=member.points;
  member.points+=pointsEarned;
  if (previousPaid===null) {
    member.visitCount++;
    member.lastVisitAt=new Date().toISOString();
  }
  member.totalSpentCents+=paidCents-previous;
  const count=Math.floor(member.points/100)-Math.floor(old/100);
  if (count<0) {
    for (const c of member.coupons.filter(c=>c.kind==='points' && c.status==='unused').slice(0,-count)) c.status='revoked';
  }
  const grantedCoupons=Array.from({length:count},()=>issue(member,milestone,'points'));
  return {memberId:member.id,points:member.points,pointsEarned,visitCount:member.visitCount,grantedCoupons};
}
export function segment(m) {
  if (m.birthdayMonth===Number(shopDate().slice(5,7))) return 'birthday';
  if (m.lastVisitAt && Date.now()-Date.parse(m.lastVisitAt)>=30*86400000) return 'sleeping';
  if (m.visitCount>=6) return 'vip';
  return m.visitCount<=1?'new':'regular';
}
export function canSend(m) {
  return m.consent===true && !m.unsubscribedAt && m.status==='active' && ['wechat','sms'].includes(m.consentChannel);
}
export function loyaltyStats(members) {
  const buyers=members.filter(m=>m.visitCount>0).length;
  const repeat=members.filter(m=>m.visitCount>=2).length;
  const segments={vip:0,birthday:0,sleeping:0,new:0,regular:0};
  for (const m of members) segments[segment(m)]++;
  const ratio=buyers?repeat/buyers:0;
  return {total:members.length,consented:members.filter(canSend).length,segments,buyers,repeatBuyers:repeat,
    repurchaseRate:ratio,repurchaseRatePct:Math.round(ratio*10000)/100,formula:'消费至少两次会员数 ÷ 有消费会员数'};
}
const strategy = {
  birthday:['生日月','生日月首周 10:30',birthday,'生日月快乐，欢迎来店里坐坐。'],
  sleeping:['沉睡老客','周五 16:30',{title:'街坊回访券',minSpend:25,discountAmount:6},'好久不见，路过陶仙居时欢迎进来坐坐。'],
  vip:['高频熟客','周四 10:45',milestone,'感谢常来，欢迎进店看看今天的菜单。'],
  new:['新客','入会后次日 11:00',{title:'新客尝鲜券',minSpend:20,discountAmount:3},'欢迎加入陶仙居，点单时可以备注口味。'],
  regular:['回头客','周三 11:00',milestone,'感谢您惦记陶仙居，欢迎再来。']
};
function blocked(m) {
  return {id:m.id,memberId:m.id,reason:m.status==='unsubscribed'?'已退订':'尚未同意接收消息'};
}
function groupBasis(state,members){
  let orderCount=0,netPaidCents=0;
  const sales=new Map(),profiles=new Map();
  for(const member of members){
    const f=diningFacts(state.orders,member,state.menu);
    orderCount+=f.count;
    netPaidCents+=f.amountCents;
    if(f.source==='会员登记')profiles.set(f.dish,(profiles.get(f.dish)||0)+1);
    for(const o of f.records){
      for(const row of o.items||[]){
        const d=state.menu.find(x=>x.id===row.itemId);
        if(!availableDish(d)||row.qty<=0)continue;
        sales.set(d.name,(sales.get(d.name)||0)+row.qty);
      }
    }
  }
  const [dish='',n=0]=[...(sales.size?sales:profiles)].sort((a,b)=>b[1]-a[1])[0]||[];
  const source=sales.size?'已结订单':dish?'会员登记':'暂无可核实菜品';
  const summary='净消费 '+orderCount+' 笔 · 实付 ¥'+(netPaidCents/100).toFixed(2)+' · '+source+
    (dish?'「'+dish+'」'+n+(sales.size?' 份':' 人'):'')+
    (members.some(m=>m.simulated)?'（含样例会员，未把预置次数计入实付）':'');
  return {dish,orderCount,netPaidCents,source,summary};
}
// 备料、评价等无关写入不影响本次提醒；仅核对本组会员、消费和门店状态。
export function campaignVersion(state,ids){
  const targets=new Set(ids);
  const facts=[
    state.shop?.hours,shopDate(),
    state.members.filter(m=>targets.has(m.id)).map(m=>[m.id,canSend(m),m.consentAt,m.consentChannel,
      m.favoriteDish,segment(m),m.points,available(m).map(c=>[c.id,c.minSpend,c.discountAmount])]),
    state.orders.filter(o=>targets.has(o.memberId)&&o.paidAt&&!o.voidedAt)
      .map(o=>[o.id,o.paidCents,o.items.map(x=>[x.itemId,x.qty])]),
    state.menu.map(d=>[d.id,d.name,availableDish(d)])
  ];
  return createHash('sha256').update(JSON.stringify(facts)).digest('hex');
}
export function planCampaign(members,target='all',campaigns=[],state={menu:[],orders:[],members}) {
  oneOf(target,['all',...Object.keys(strategy)]);
  const selected=members.filter(m=>target==='all'||segment(m)===target);
  const groups=Object.entries(strategy).filter(([key])=>target==='all'||target===key).map(([key,[label,timing,coupon,text]])=>{
    const eligible=selected.filter(m=>canSend(m)&&segment(m)===key);
    const memberIds=eligible.map(m=>m.id);
    const basis=groupBasis(state,eligible);
    const message=marketingNote(key,eligible,campaigns,text,basis.dish);
    guard(message);
    return {segment:key,label,timing,grantCoupon:coupon,message,memberIds,count:memberIds.length,basis,version:campaignVersion(state,memberIds)};
  });
  return {segment:target,revision:state.revision,groups,memberIds:groups.flatMap(g=>g.memberIds),blockedMembers:selected.filter(m=>!canSend(m)).map(blocked)};
}
export function campaignProblem(state,message,member,grantCoupon){
  const f=diningFacts(state.orders,member,state.menu);
  const coupons=available(member);
  if(grantCoupon)coupons.push(grantCoupon);
  const issue=messageProblem(message,{coupons,balance:member.points,birthday:segment(member)==='birthday',
    dish:f.dish,lastDishes:f.lastDishes,purchasedDishes:f.purchasedDishes,purchases:f.count,menu:state.menu,hours:state.shop?.hours,days:f.lastVisitAt?Math.floor((Date.now()-Date.parse(f.lastVisitAt))/86400000):null});
  if(issue)return issue;
  return storeClaims(message,state.menu,state.shop).hits.find(h=>['private','stock','dish','hours','location'].includes(h.category))?.label||'';
}
export function sendCampaign(state,b) {
  const targets=[...new Set(strings(b.memberIds,500,64))].map(id=>lookup(state.members,id));
  requireThat(targets.length,'请选择接收会员');
  const recipients=targets.filter(canSend),blockedMembers=targets.filter(m=>!canSend(m)).map(blocked);
  if (!recipients.length) return {ok:false,error:'未经顾客同意严禁发送任何消息',blockedMembers};
  requireThat(!b.planVersion||b.planVersion===campaignVersion(state,targets.map(m=>m.id)),'会员授权、权益或门店信息已变化，请重新核对名单',409);
  requireThat(b.expectedRevision==null||b.expectedRevision===state.revision,'授权、订单或菜单已有变化，请刷新后重新确认',409);
  const message=str(b.message,600),templateId=str(b.templateId,64,true);
  guard(message);
  let grantCoupon;
  if (b.grantCoupon!=null) {
    const {title,minSpend,discountAmount}=b.grantCoupon;
    grantCoupon={title:str(title,60),minSpend,discountAmount};
    guard(title);
    requireThat(cents(discountAmount)>0&&cents(minSpend)>=cents(discountAmount),'券面额或门槛无效');
  }
  for(const m of recipients){
    const issue=campaignProblem(state,message,m,grantCoupon);
    requireThat(!issue,issue||'请核对经营事实',422);
    if(grantCoupon){
      const problem=messageProblem(grantCoupon.title,{coupons:[grantCoupon],birthday:segment(m)==='birthday',menu:state.menu});
      requireThat(!problem,problem||'请核对拟发放的券',422);
    }
  }
  // 赛事仅使用虚拟会员，投递到站内记录。绝不调用真实短信或微信。
  const deliveries=recipients.map(m=>({memberId:m.id,channel:m.consentChannel,
    couponId:grantCoupon?issue(m,grantCoupon,'campaign').id:null}));
  const campaign={id:randomUUID(),sentAt:new Date().toISOString(),message,templateId,grantCoupon,deliveries,
    memberIds:recipients.map(m=>m.id),sentCount:deliveries.length,blockedMembers,simulated:true};
  state.campaigns.unshift(campaign);
  return {ok:true,campaign,sentCount:campaign.sentCount,blockedMembers};
}
