import {createHash,randomUUID} from 'node:crypto';
import {lookup,maskPII,number,oneOf,requireThat,str,guard} from './compliance.mjs';

const digest=text=>createHash('sha256').update(text).digest('hex');
const now=()=>new Date().toISOString();

// 请求键按操作者、动作和请求体绑定。只随业务事务一起持久化，失败可重试。
export function requestReceipt(req,route,body,actor) {
  const raw=req.headers['idempotency-key']??body.idempotencyKey;
  if (raw==null) return null;
  requireThat(typeof raw==='string' && /^[\w.:~-]{1,128}$/.test(raw),'请刷新后重新提交');
  const key=digest(JSON.stringify([actor,route,raw])), fingerprint=digest(JSON.stringify(body));
  return {
    read(s) {
      const hit=s.operationReceipts?.find(x=>x.key===key);
      if (!hit) return null;
      requireThat(hit.fingerprint===fingerprint,'该操作已处理，请核对内容后重新提交',409);
      return hit;
    },
    save(s,data,status) {
      const record={key,fingerprint,status,data:structuredClone(data)};
      // 仅存响应快照，不缓存整本台账或原始请求。
      s.operationReceipts=[record,...(s.operationReceipts||[]).slice(0,255)];
    }
  };
}

export function dinerKey(req) {
  const key=req.headers['x-diner-key'];
  if (key==null) return '';
  requireThat(typeof key==='string' && /^[\w-]{24,128}$/.test(key),'请在原设备操作',403);
  return digest(key);
}
export function privateRecord(record,key,commercial) {
  if (!record) return false;
  if (record.dinerHash) return !!key && key===record.dinerHash;
  return !commercial && !key;
}
export function assertDiner(record,key,commercial) {
  requireThat(privateRecord(record,key,commercial),'请在原下单或入会设备操作',403);
}

// 空库存表示店主暂未启用数量管控。手动沽清独立于余量，退菜不能冲掉手动停售。
export function stockMove(s,items,sign) {
  for (const {itemId,qty} of items) {
    const d=lookup(s.menu,itemId);
    if (d.stock==null) continue;
    const remaining=d.stock+sign*qty;
    requireThat(remaining>=0,d.name+'仅余 '+d.stock+' 份，请调整份数',409);
    d.stock=remaining;
  }
}
export function makeTicket(order,kind,lines=order.items,boxes=order.boxQty) {
  const ticket={id:randomUUID(),kind,createdAt:now(),boxQty:boxes,
    items:lines.map(({itemId,name,qty})=>({itemId,name,qty}))};
  (order.kitchenTickets??=[]).push(ticket);
  order.dispatchedAt=ticket.createdAt;
  return ticket;
}
export function refundRequest(s,id,b) {
  const order=lookup(s.orders,id);
  requireThat(!order.clearedAt && !order.awaitingApproval && !order.rejectedAt,'该订单无法申请退菜',409);
  const qty=number(b.qty,1,99),itemId=str(b.itemId,80),reason=maskPII(str(b.reason,160));
  const lines=order.items.filter(i=>i.itemId===itemId);
  requireThat(qty<=lines.reduce((n,i)=>n+i.qty,0),'退菜数量超过已点份数',409);
  requireThat(!order.refundRequests?.some(r=>r.status==='pending' && r.itemId===itemId),'该菜品已申请，请等候处理',409);
  const request={id:randomUUID(),itemId,name:lines.at(-1).name,qty,reason,status:'pending',createdAt:now()};
  (order.refundRequests??=[]).unshift(request);
  return {request,audit:{orderId:id,requestId:request.id}};
}
export function decideRefund(s,order,b) {
  const request=lookup(order.refundRequests||[],b.requestId);
  requireThat(request.status==='pending','申请已处理',409);
  request.status=oneOf(b.decision,['approved','rejected']);
  request.decidedAt=now();
  return request;
}
export function addDish(s,b) {
  const name=str(b.name,18),desc=str(b.desc,160,true);
  guard(name+' '+desc);
  requireThat(!s.menu.some(d=>d.name===name),'菜名重复',409);
  const priceCents=number(b.priceCents,1,100000);
  const category=oneOf(b.category,s.categories.map(c=>c.id));
  const dish={id:'dish-'+randomUUID(),name,desc,category,aliases:[],allergens:[],priceCents,
    costCents:number(b.costCents,0,100000),stock:b.stock==null?null:number(b.stock,0,1000000),
    spice:0,box:b.box===undefined?category!=='side':oneOf(b.box,[true,false]),soldOut:false};
  s.menu.push(dish);
  return dish;
}
