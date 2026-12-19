import {createHash, randomBytes} from 'node:crypto';
import {check,permit,student} from './common.mjs';

const hash=value=>createHash('sha256').update(value).digest('hex');
const random=()=>randomBytes(22).toString('base64url');
export const paired=s=>s.relay&&s.relay.until>Date.now();
export const registered=s=>Boolean(s.relay?.registered||paired(s));
export const controller=(s,req)=>registered(s)&&s.relay.board===hash(req.headers['x-relay']||'');
export function relay(s,req,op,b,session) {
  if(op==='open'){
    permit(!session?.commercialMode);
    const secret=req.headers['x-relay']||'';
    permit(/^[\w-]{32,90}$/.test(secret));
    if(registered(s))permit(controller(s,req));
    if(!paired(s))s.relay={board:hash(secret),devices:{},tickets:[]};
    s.relay.registered=true;
    s.relay.until=Date.now()+12*3600000;
    return {bound:true};
  }
  if(op==='claim'){
    check(paired(s)&&typeof b.ticket==='string','邀请已过期，请重新扫码',403);
    const {tickets,devices}=s.relay;
    const ticket=tickets.find(x=>x.hash===hash(b.ticket));
    check(ticket&&ticket.until>Date.now(),'邀请已使用或过期，请重新扫码',403);
    permit(ticket.role===b.role&&ticket.actor===b.actor);
    const {actor,role}=ticket;
    const token=random();
    devices[role]={actor,role,hash:hash(token)};
    s.relay.tickets=tickets.filter(t=>t!==ticket);
    return {token,actor,role};
  }
  if(session?.commercialMode)permit(session.staff?.role==='steward');
  if(op==='stop'){
    permit(controller(s,req));
    if(s.relay.registered){s.relay.devices={};s.relay.tickets=[];}
    else delete s.relay;
    return {paired:false};
  }
  check(op==='pair','没有该接力操作',404);
  const secret=req.headers['x-relay']||'';
  permit(/^[\w-]{32,90}$/.test(secret));
  if(registered(s))permit(controller(s,req));
  if(!paired(s))s.relay={registered:Boolean(s.relay?.registered),board:hash(secret),until:Date.now()+12*3600000,devices:{},tickets:[]};
  const requester=student(s,b.requester).id,helper=student(s,b.helper).id;
  check(requester!==helper,'请为双方选择不同的虚拟同学');
  const tickets={};
  s.relay.tickets=[];
  for(const [role,actor] of Object.entries({requester,helper})){
    tickets[role]=random();
    s.relay.tickets.push({hash:hash(tickets[role]),role,actor,until:Date.now()+300000});
  }
  return {tickets,expiresAt:s.relay.tickets[0].until};
}

export function bindAccess(s,req,auth,session,write=false) {
  const key=req.headers['x-relay'];
  if(paired(s)){
    const device=s.relay.devices[auth.role];
    if(!controller(s,req)){
      permit(device && device.hash===hash(key||'') && device.actor===auth.actor);
      return;
    }
    // 配对后桌面仍可查看进度，已交给手机的同学只能在本人设备上签署。
    if(write&&device)check(false,'请在已配对的本人手机上确认',403);
  }else if(s.relay?.registered || (key && !req.headers['x-desktop']))check(false,'接力已结束，请重新扫码',403);
  if(!session?.commercialMode)return;
  const person=session.staff;
  check(person,'请先登录',401);
  if(person.role==='steward')permit(auth.role==='steward'||!write);
  else permit(person.role===auth.role&&person.id===auth.actor);
}

export function requestKey(s,req,auth,route,body) {
  const key=req.headers['idempotency-key'];
  if(key===undefined)return null;
  check(typeof key==='string' && /^[\w.-]{8,120}$/.test(key),'提交标记格式不正确',400);
  const scope=hash(JSON.stringify([auth.role,auth.actor,auth.staffId,route,key]));
  const value=hash(JSON.stringify(Object.keys(body).sort().map(k=>[k,body[k]])));
  s.receipts??=[];
  const found=s.receipts.find(r=>r.scope===scope);
  check(!found||found.value===value,'同一个提交标记不可用于不同内容',409);
  return {found,save(output){
    const orderId=output.order?.id;
    // 不缓存含未揭示评价的整个快照。重试按当前身份重新生成订单视图。
    s.receipts.push({scope,value,orderId,at:Date.now(),result:{...output,order:undefined}});
    if(s.receipts.length>1024)s.receipts.shift();
  }};
}
