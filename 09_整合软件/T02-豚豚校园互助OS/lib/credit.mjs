import { check, integer, phase, safe, sum } from './common.mjs';
import { publicProfile } from './students.mjs';
import { emit } from './a2a.mjs';

export const scope='仅限校园互助场景内使用，不对外提供';
export const formula='信用分 = 四舍五入(60 × 履约率 + 8 × 加权平均星级)。履约率 = 已确认完成数 ÷ 已有结果的约定数。无记录时履约率取 1、星级取 3。仅双方揭示后计星，异常组隔离后星级权重为 0，含辱骂的低星权重为 0.25，其余为 1。';
export function seedHistory(students) {
  const rows=[];
  function add(a,b,minute,duration,stars=5,done=true) {
    rows.push({id:'H'+String(rows.length+1).padStart(3,'0'),from:students[a].id,to:students[b].id,
      at:new Date(Date.UTC(2026,8,1,0,minute)).toISOString(),duration,done,
      ratings:done?[stars,stars===5?5:4]:null});
  }
  // 均匀遍历不同无向边。图检测只读方向、时序和互评，不读种子编号。
  for(let d=1;d<9;d++) for(let a=0;a<24;a++) {
    const i=rows.length;
    add(a,(a+d)%24,i*150,12+i%31,3+(i*7%3));
  }
  for(let i=0;i<10;i++) add(i%2,1-i%2,31000+i*70,9);
  for(let i=0;i<9;i++) add(2+i%3,2+(i+1)%3,32000+i*3,2);
  for(let i=0;i<9;i++) add(6+i,5,33000+i*3,2);
  return rows;
}
export function records(s) {
  const rows=[...s.history];
  for(const o of s.orders) {
    if (!o.confirmedAt || !(o.completedAt || o.closedAt)) continue;
    const a=o.reviews.requester,b=o.reviews.helper;
    rows.push({id:o.id,from:o.requesterId,to:o.helperId,at:o.confirmedAt,
      duration:(Date.parse(o.completedAt ?? o.closedAt)-Date.parse(o.confirmedAt))/60000,
      done:Boolean(o.completedAt),ratings:a && b ? [a.stars,b.stars]:null, weights:a && b ? [a.weight,b.weight]:null});
  }
  return rows;
}
function group(rows,key) {
  const groups=new Map();
  for(const r of rows) {
    const k=key(r);
    if (!groups.has(k)) groups.set(k,[]);
    groups.get(k).push(r);
  }
  return groups;
}
export function detect(rows,rulings={}) {
  const top=rows.filter(r=>r.done && r.ratings?.every(x=>x===5));
  const clusters=[];
  function mark(type,edges,hub) {
    const nodes=[...new Set(edges.flatMap(e=>[e.from,e.to]))].sort();
    const id=type+'-'+(hub ?? nodes.join('-'));
    const old=rulings[id];
    const orderIds=edges.map(e=>e.id);
    const status=old && orderIds.every(k=>old.orderIds.includes(k)) ? old.status : 'flagged';
    clusters.push({id,type,nodes,hub:hub ?? null,status,orderIds,edges:edges.map(({from,to,id,at,duration})=>({from,to,orderId:id,at,duration}))});
  }
  for(const pairs of group(top,r=>[r.from,r.to].sort().join(':')).values())
    if (pairs.length>=6) mark('pair_repeat',pairs);
  const flash=top.filter(r=>r.duration<=5).sort((a,b)=>Date.parse(a.at)-Date.parse(b.at));
  const byFrom=group(flash,r=>r.from);
  const rings=new Map();
  for(const a of flash) for(const b of byFrom.get(a.to) ?? []) {
    if (a.from===b.to || b.at<a.at || Date.parse(b.at)-Date.parse(a.at)>1800000) continue;
    for(const c of byFrom.get(b.to) ?? []) {
      if (c.to!==a.from || c.at<b.at || Date.parse(c.at)-Date.parse(a.at)>1800000) continue;
      const key=[a.from,b.from,c.from].sort().join(':');
      if (!rings.has(key)) rings.set(key,new Set());
      for(const edge of [a,b,c]) rings.get(key).add(edge);
    }
  }
  for(const ring of rings.values()) mark('triangle_ring',[...ring]);
  for (const hub of new Set(flash.flatMap(e=>[e.from,e.to]))) {
    const edges=flash.filter(e=>e.from===hub || e.to===hub);
    const dense=new Set();
    for(let i=0;i<edges.length;i++) {
      const span=edges.slice(i).filter(e=>Date.parse(e.at)-Date.parse(edges[i].at)<=1800000);
      if (new Set(span.map(e=>e.from===hub?e.to:e.from)).size>=6) for(const edge of span) dense.add(edge);
    }
    if (dense.size) mark('star_hub',[...dense],hub);
  }
  return clusters;
}
export function recalculate(s) {
  const rows=records(s);
  s.clusters=detect(rows,s.rulings);
  const ignored=new Set(s.clusters.filter(c=>c.status==='isolated').flatMap(c=>c.orderIds));
  for(const p of s.students) {
    const mine=rows.filter(r=>r.from===p.id || r.to===p.id);
    const completed=mine.filter(r=>r.done).length;
    const ratings=mine.filter(r=>r.ratings && !ignored.has(r.id)).map(r=>{
      const i=r.from===p.id?1:0;
      return {stars:r.ratings[i],weight:r.weights?.[i] ?? 1};
    });
    p.fulfillmentRate=mine.length ? completed/mine.length : 1;
    const weight=sum(ratings,r=>r.weight);
    p.meanStars=weight ? sum(ratings,r=>r.stars*r.weight)/weight : 3;
    p.credit=Math.round(60*p.fulfillmentRate+8*p.meanStars);
    p.completed=completed;
    p.resolved=mine.length;
  }
}
export function overview(s,auth) {
  const rows=records(s);
  const leaderboard=s.students.map(p=>({...publicProfile(p),meanStars:p.meanStars,completed:p.completed,resolved:p.resolved})).sort((a,b)=>b.credit-a.credit);
  const clusters=s.clusters.map(({orderIds,...c})=>auth.role==='helper'?{id:c.id,type:c.type,nodes:c.nodes,status:c.status,edges:c.edges.map(({from,to})=>({from,to}))}:c);
  return {scope,formula,leaderboard,clusters,stats:{history:s.history.length,total:rows.length,
    completed:rows.filter(r=>r.done).length,revealed:rows.filter(r=>r.ratings).length}};
}
export function review(o,role,b) {
  phase(o,'COMPLETED');
  check(!o.reviews[role],'已经提交过评价',409);
  const stars=integer(b.stars,1,5);
  const comment=b.comment ? safe(b.comment,120) : '';
  const tags=b.tags ?? [];
  check(Array.isArray(tags) && tags.length<=5,'标签过多');
  const labels=tags.map(t=>safe(t,12));
  const hostile=/垃圾|废物|滚|脑残|去死|报复|故意差评/.test(comment+labels.join(''));
  o.reviews[role]={stars,comment,tags:labels,weight:stars<=2 && hostile ? 0.25 : 1};
  const {requester,helper}=o.reviews;
  if (requester && helper) {
    emit(o,'review.reveal',o.requesterId,o.helperId,{stars:requester.stars});
    emit(o,'review.reveal',o.helperId,o.requesterId,{stars:helper.stars});
  }
}
