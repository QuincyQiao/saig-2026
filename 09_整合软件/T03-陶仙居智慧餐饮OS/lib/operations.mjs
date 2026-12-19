import {lookup,maskPII,number,oneOf,requireThat,shopDate,str} from './compliance.mjs';
import {makeTicket,stockMove} from './workflow.mjs';
import {priceOrder} from './dietary-solver.mjs';
import {addOrderRevenue,forecast} from './kitchen-forecast.mjs';
import {reward} from './loyalty-engine.mjs';

const methods=['cash','wechat_qr','alipay_qr','coupon','unpaid'];
const now=()=>new Date().toISOString();
const vacant={status:'free',currentOrderId:null,guests:0,openedAt:null};
export function defaultTables() {
  return Array.from({length:15},(_,i)=>({
    tableNo:i<8?'A'+(i+1):i<14?'B'+(i-7):'外带区',seats:i<8?4:i<14?6:0,...vacant
  }));
}
export const estimate=price=>Math.round(price*0.38);

function snapshot(menu,order) {
  const box=lookup(menu,'box');
  for (const line of order.items) {
    const dish=lookup(menu,line.itemId);
    line.unitCostCents=dish.costCents;
    line.packed=order.diningType==='takeout' && !!dish.box;
    line.boxPriceCents=line.packed ? order.boxTotalCents/order.boxQty : 0;
    line.boxCostCents=line.packed ? box.costCents : 0;
  }
}
function totals(order) {
  let cost=0,qty=0,boxes=0,subtotal=0;
  for (const line of order.items) {
    line.subtotalCents=line.unitPriceCents*line.qty;
    subtotal+=line.subtotalCents;
    cost+=(line.unitCostCents+line.boxCostCents)*line.qty;
    if (line.packed) qty+=line.qty;
    boxes+=line.boxPriceCents*line.qty;
  }
  order.costCents=cost;
  order.boxQty=qty;
  order.boxTotalCents=boxes;
  order.totalCents=subtotal+boxes;
  order.discountCents=Math.min(order.discountCents,order.totalCents);
  order.dueCents=order.totalCents-order.discountCents;
  order.paidCents=order.paymentMethod==='unpaid'?0:order.dueCents;
  if (order.couponId) order.paidAmount=order.actualPaidYuan=order.paidCents/100;
}

function seat(state,order) {
  const table=state.tables.find(t=>t.tableNo===order.tableNo);
  if (!table) return;
  table.status='occupied';
  table.openedAt??=order.createdAt;
  table.guests ||= 1;
  table.currentOrderId=order.id;
}

// 旧版本已把订单全额入账，升级时保留原流水，避免重复入账。
export function upgradeState(state) {
  if (state.tables) return false;
  state.tables=defaultTables();
  for (const d of state.menu) d.costCents??=estimate(d.priceCents);
  const ledger=new Map(state.ledger.filter(e=>e.source==='order').map(e=>[e.orderId,e]));
  for (const o of [...state.orders].reverse()) {
    o.paymentMethod='cash';
    o.paidAt=o.createdAt;
    o.refundCents=0;
    snapshot(state.menu,o);
    totals(o);
    const row=ledger.get(o.id);
    if (row) Object.assign(row,{action:'sale',paymentMethod:o.paymentMethod,costCents:o.costCents});
    if (o.status==='completed') o.clearedAt=o.updatedAt||o.createdAt;
    else seat(state,o);
  }
  return true;
}

export function registerOrder(state,order,method,member) {
  order.paymentMethod=oneOf(method,methods);
  order.paidAt=method==='unpaid'?null:order.createdAt;
  order.refundCents=0;
  snapshot(state.menu,order);
  totals(order);
  stockMove(state,[...order.items,{itemId:'box',qty:order.boxQty}],-1);
  state.orders.unshift(order);
  seat(state,order);
  if (state.requiresApproval) {
    order.awaitingApproval=true;
    order.requestedMethod=method;
    order.paymentMethod='unpaid'; order.paidAt=null;
    totals(order);
    return;
  }
  makeTicket(order,'sale');
  addOrderRevenue(state,order);
  if (member && order.paidAt) {order.priorVisitAt=member.lastVisitAt;return reward(member,order.paidCents);}
}

const tickets=(state,table)=>state.orders.filter(o=>!o.clearedAt && o.tableNo===table.tableNo);
export function refreshTable(state,tableNo) {
  const table=state.tables.find(t=>t.tableNo===tableNo);
  if (!table || table.status==='free') return;
  const orders=tickets(state,table);
  table.status=orders.length && orders.every(o=>o.status==='completed' && (o.paidAt||o.voidedAt))?'settled':'occupied';
}

export function changeTable(state,no,action,b) {
  const find=id=>{
    const t=state.tables.find(t=>t.tableNo===id);
    requireThat(t,'桌号不存在',404);
    return t;
  };
  const source=find(no),ts=now();
  let table=source;
  const audit={tableNo:no};
  if (action==='open') {
    requireThat(source.status==='free','桌台尚未清台',409);
    Object.assign(source,{status:'occupied',openedAt:ts,guests:number(b.guests??1,1,99)});
  } else {
    requireThat(source.status!=='free','桌台未开台',409);
    const orders=tickets(state,source);
    audit.orderIds=orders.map(o=>o.id);
    requireThat(!orders.some(o=>o.awaitingApproval || o.refundRequests?.some(r=>r.status==='pending')),'请先处理接单和退菜申请',409);
    if (action==='clear') {
      if (b.expectedDueCents!==undefined) requireThat(b.expectedDueCents===orders.reduce((n,o)=>n+(o.paidAt?0:o.dueCents),0) &&
        JSON.stringify(b.orderIds)===JSON.stringify(audit.orderIds),'桌台订单有变化，请重新核对收款',409);
      const method=oneOf(b.paymentMethod??'cash',methods.filter(m=>m!=='unpaid'));
      for (const o of orders) {
        if (!o.paidAt && !o.voidedAt) {
          o.paymentMethod=method;
          o.paidAt=ts;
          totals(o);
          if (o.memberId) {
            const member=lookup(state.members,o.memberId);o.priorVisitAt=member.lastVisitAt;
            reward(member,o.paidCents);
          }
          // 待结单下单时已计备料，收款仅补记金额和成本。
          addOrderRevenue(state,o,{action:'payment',items:[],boxQty:0});
        }
        Object.assign(o,{status:'completed',clearedAt:ts,updatedAt:ts});
      }
    } else {
      const merge=action==='merge';
      table=find(merge?b.targetTableNo:b.toTableNo);
      requireThat(table!==source && (merge?table.status==='occupied':table.status==='free'),
        merge?'请选择另一张已开桌台':'目标桌台非空闲',409);
      audit.targetTableNo=table.tableNo;
      table.guests+=source.guests;
      table.openedAt??=source.openedAt;
      table.currentOrderId??=source.currentOrderId;
      table.status='occupied';
      // 并桌保留各单号、会员及原支付方式，清台一次结完同桌所有未清订单。
      for (const o of orders) Object.assign(o,{tableNo:table.tableNo,updatedAt:ts});
      refreshTable(state,table.tableNo);
    }
    Object.assign(source,vacant);
  }
  return {table,tables:state.tables,audit};
}

export function changeItems(state,id,action,b) {
  const order=lookup(state.orders,id);
  const refund=action==='refund-item';
  requireThat(!order.awaitingApproval&&!order.rejectedAt,'该订单尚未接单',409);
  requireThat(!order.voidedAt && order.items.length,'已整单退菜，请重新下单',409);
  requireThat(!order.refundRequests?.some(r=>r.status==='pending' && (refund ? r.itemId===b.itemId : b.items?.some?.(i=>i.itemId===r.itemId))),'请先处理这道菜的退菜申请',409);
  requireThat(refund || !order.clearedAt,'已清台不可加菜',409);
  const {paidCents,costCents,boxQty}=order;
  const audit={orderId:id};
  let items,lines;
  if (refund) {
    const qty=number(b.qty,1,99);
    audit.reason=maskPII(str(b.reason,160));
    let left=qty;
    lines=[];
    // 同菜改价后分行保存，退菜按最近一次加单的成交价冲销。
    for (const line of [...order.items].reverse()) {
      if (line.itemId!==b.itemId) continue;
      const take=Math.min(line.qty,left);
      if (take) lines.push({...line,qty:take});
      line.qty-=take;
      left-=take;
    }
    requireThat(!left,'退菜数量超过已点份数',409);
    order.items=order.items.filter(i=>i.qty);
    items=[{itemId:b.itemId,qty:-qty}];
    Object.assign(audit,{itemId:b.itemId,qty});
  } else {
    const extra=priceOrder(state.menu,{...order,items:b.items});
    snapshot(state.menu,extra);
    lines=extra.items;
    for (const line of extra.items) {
      const old=order.items.findLast(i=>i.itemId===line.itemId);
      if (old && old.unitPriceCents===line.unitPriceCents && old.unitCostCents===line.unitCostCents &&
          old.boxPriceCents===line.boxPriceCents && old.boxCostCents===line.boxCostCents)
        old.qty=number(old.qty+line.qty,1,99);
      else order.items.push(line);
    }
    items=extra.items.map(({itemId,qty})=>({itemId,qty}));
    order.status='pending';
  }
  totals(order);
  order.updatedAt=now();
  const amountCents=order.paidCents-paidCents;
  const deltaBox=Math.abs(order.boxQty-boxQty);
  stockMove(state,[...lines,{itemId:'box',qty:deltaBox}],refund?1:-1);
  makeTicket(order,refund?'refund':'add',lines,deltaBox);
  if (refund) {
    audit.refundCents=-amountCents;
    order.refundCents-=amountCents;
    if (!order.items.length) {order.status='completed';order.voidedAt=order.updatedAt;}
  }
  if (order.memberId) {
    const member=lookup(state.members,order.memberId);
    if (order.paidAt) {
      reward(member,order.paidCents,paidCents);
      if (order.voidedAt) {
        member.visitCount=Math.max(0,member.visitCount-1);
        const latest=state.orders.filter(o=>o.memberId===member.id && o.paidAt && !o.voidedAt)
          .map(o=>o.paidAt).sort().at(-1);
        member.lastVisitAt=latest || (member.visitCount?order.priorVisitAt??member.lastVisitAt:null);
      }
    }
    // 顾客用券下单时即占用，清台前整单撤销也必须释放。
    if (order.voidedAt && order.couponId) {
      const c=lookup(member.coupons,order.couponId);
      if (c.status==='used') {c.status='unused';delete c.usedAt;}
    }
  }
  addOrderRevenue(state,order,{action:refund?'refund':'add',items,boxQty:order.boxQty-boxQty,
    amountCents,costCents:order.costCents-costCents});
  refreshTable(state,order.tableNo);
  return {order,forecast:forecast(state),audit,...(refund && {refundCents:-amountCents})};
}

export function decideOrder(state,id,decision) {
  const order=lookup(state.orders,id);
  requireThat(order.awaitingApproval,'订单已经处理',409);
  order.awaitingApproval=false;
  order.updatedAt=now();
  const m=order.memberId?lookup(state.members,order.memberId):null;
  if (oneOf(decision,['approved','rejected'])==='rejected') {
    stockMove(state,[...order.items,{itemId:'box',qty:order.boxQty}],1);
    if (order.couponId) {
      const c=lookup(m.coupons,order.couponId);
      c.status='unused';delete c.usedAt;
    }
    order.status='completed';
    order.rejectedAt=order.updatedAt;
    order.clearedAt=order.updatedAt;
    const t=state.tables.find(t=>t.tableNo===order.tableNo);
    if (t && !tickets(state,t).length) Object.assign(t,vacant);
    else if (t) t.currentOrderId=tickets(state,t)[0].id;
  } else {
    order.paymentMethod=oneOf(order.requestedMethod,methods);
    order.paidAt=order.paymentMethod==='unpaid'?null:order.updatedAt;
    totals(order);
    makeTicket(order,'sale');
    addOrderRevenue(state,order);
    if (m && order.paidAt) {order.priorVisitAt=m.lastVisitAt;reward(m,order.paidCents);}
  }
  delete order.requestedMethod;
  refreshTable(state,order.tableNo);
  return {order,forecast:forecast(state),audit:{orderId:id,decision}};
}

export function shiftClose(state) {
  const date=shopDate();
  const blank=()=>({orderCount:0,receivedCents:0,refundCents:0,costCents:0});
  const byPaymentMethod=Object.fromEntries(methods.map(m=>[m,blank()]));
  for (const o of state.orders) {
    if (!o.awaitingApproval && !o.rejectedAt && (!o.voidedAt||o.paidAt) && shopDate(0,Date.parse(o.paidAt||o.createdAt))===date) byPaymentMethod[o.paymentMethod].orderCount++;
  }
  for (const row of state.ledger) {
    if (row.date!==date || row.source!=='order') continue;
    const group=byPaymentMethod[row.paymentMethod];
    if (row.amountCents<0) group.refundCents-=row.amountCents;
    else group.receivedCents+=row.amountCents;
    group.costCents+=row.costCents;
  }
  const total=blank();
  for (const group of Object.values(byPaymentMethod))
    for (const key of Object.keys(total)) total[key]+=group[key];
  for (const row of [...Object.values(byPaymentMethod),total]) {
    row.netCents=row.receivedCents-row.refundCents;
    row.grossProfitCents=row.netCents-row.costCents;
    row.grossMarginRate=row.netCents>0?row.grossProfitCents/row.netCents:0;
  }
  return {date,byPaymentMethod,...total};
}
