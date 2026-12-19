import { randomInt } from 'node:crypto';
import { check, find, id, now, publicText, str, xml } from './common.mjs';
import { generateActivityPlan, generateActivityPlanAsync } from './plan.mjs';
import { art, brief, makeProject } from './craft.mjs';
import { qrSvg } from './qr.mjs';

import {guideReference} from './editions.mjs';
import {metadata} from './image.mjs';
import {schedule} from './event-clock.mjs';

export function validateSession(a, now=Date.now()){
  const when=schedule(a.dateText);
  check(when,'请填写有效场次时间，例如 2027-03-20 14:30（武汉时间）',422);
  check(when.start>now,'该场活动已经开始，请选择未来的场次',409);
}

const purpose='报名信息仅用于本活动的签到核验与行前提醒。';
const forbidden=/营销|广告|优惠券|推销|促销|群发|导流|加群|其他活动|跨活动|下次活动|下场活动|另.{0,2}场活动|其它活动|名单|拉群|marketing|cross.?event|推广|买一送一/i;
export function eventScope(body,key) {
  check(!forbidden.test(JSON.stringify(body))&&(!body.activityId||body.activityId===key)
    &&!Object.keys(body).some(k=>/recipient|list|other|marketing|sourceActivity|targetActivity|registrationIds|reuse|import/i.test(k)),
    '仅允许本活动的报名与行前提醒',403);
}
function keys(list,limit) {
  check(Array.isArray(list)&&list.length<=limit&&list.every(k=>typeof k==='string'),'关联记录无效');
  return [...new Set(list)];
}
function settings(db,b,prev) {
  eventScope(b,prev?.id);
  const buildingIds=keys(b.buildingIds??prev?.buildingIds??[],12);
  const sites=buildingIds.map(key=>find(db.buildings,key));
  const approvedAssetIds=keys(b.approvedAssetIds??prev?.approvedAssetIds??[],30);
  const assets=approvedAssetIds.map(key=>find(db.data.ledger,key));
  check(assets.every(a=>a.approvedForEvent),'物料尚未通过审批',422);
  const previous=prev?.guideRef;
  const requested=b.guideRef ?? (buildingIds.includes(previous?.buildingId)?previous:null);
  const guideRef=requested?guideReference(sites.find(s=>s.id===requested.buildingId),requested):null;
  const capacity=Number(b.capacity??prev?.capacity??24);
  check(Number.isInteger(capacity)&&capacity>=1&&capacity<=200,'活动限额为 1 至 200 人');
  const title=publicText(b.title??b.theme??prev?.title,48,true);
  const location=publicText(b.location??b.venue??prev?.location??(sites[0]?.address.raw===null?undefined:sites[0]?.address.zh)??'江岸老街服务台',64,true);
  const dateText=str(b.dateText??b.date??b.startAt??prev?.dateText??'时间待定',48,true);
  check(!/[<>@]|(?:https?|file):|\d{7,}/i.test(dateText),'活动时间格式无效');
  const audience=publicText(b.audience??prev?.audience,80);
  if(prev&&db.registrations(prev.id).registrations.length){
    check(title===prev.title&&String(buildingIds)===String(prev.buildingIds),'已有报名，不可换成其他主题或路线',409);
  }
  return {id:prev?.id??id('event'),title,dateText,location,capacity,audience,buildingIds,approvedAssetIds,guideRef,
    createdAt:prev?.createdAt??now(),updatedAt:now(),purpose,posterLabel:'AI辅助生成'};
}
function finish(db,config,plan,prev) {
  const {id:key,capacity,title,dateText,location,approvedAssetIds,buildingIds}=config;
  check(!prev||db.data.activities.includes(prev),'活动已变动，请刷新',409);
  for(const asset of approvedAssetIds)check(find(db.data.ledger,asset).approvedForEvent,'物料已变动',409);
  const slot=schedule(dateText);
  check(!db.data.activities.some(a=>{
    if(a===prev||dateText==='时间待定'||a.location!==location)return false;
    const other=schedule(a.dateText);
    if(!slot||!other)return a.dateText===dateText;
    return slot.start<other.start+Math.max(1,other.duration)*60000 &&
      other.start<slot.start+Math.max(1,slot.duration)*60000;
  }),'该场地与现有场次时间冲突',409);
  const reg=prev?db.registrations(key):{activityId:key,registrations:[],reminders:[]};
  check(capacity>=reg.registrations.length,'限额低于现有报名人数',409);
  if(prev&&reg.registrations.length){
    check(title===prev.title&&String(buildingIds)===String(prev.buildingIds),'已有报名，不可更换主题或路线',409);
  }
  const {moments,xiaohongshu}=plan.copywriting;
  const info=`${dateText} · ${location} · 限 ${capacity} 人`;
  const copy={wechat:moments.body,xiaohongshu:xiaohongshu.body,
    board:`${title}\n${info}\n${plan.positioning.highlights.join(' / ')}\n扫码报名。${purpose}`};
  for(const k in copy)copy[k]+=(copy[k].includes('AI辅助生成')?'':'\nAI辅助生成');
  const materials=approvedAssetIds.map(k=>find(db.data.ledger,k));
  plan.route=buildingIds.map(buildingId=>{
    const b=find(db.buildings,buildingId);
    const chosen=config.guideRef?.buildingId===buildingId?config.guideRef:null;
    const fromArt=materials.find(r=>r.origin.buildingId===buildingId)?.origin.guideRef;
    const ref=guideReference(b,chosen || (fromArt?.editionId===(b.edition?.id||null)?fromArt:null));
    return {buildingId,name:b.name.zh,address:b.address.zh,observation:b.motif.name,guideRef:ref};
  });
  plan.materials.push(...materials.map(r=>({category:'授权文创',item:r.meta.name,
    quantity:capacity+' 份',owner:'物料组',note:'按批准文件打样',assetId:r.id,sha256:r.sha256,
    craftProjectId:r.origin.craftProjectId,guideRef:r.origin.guideRef})));
  const activity={...config,posterUrl:`api/events/activities/${key}/poster.svg`,
    registrationPath:`?role=visitor&activityId=${key}`,plan,copy,model_source:plan.model_source};
  db.save('activities',[activity,...db.data.activities.filter(a=>a!==prev)]);
  db.saveRegistrations(key,reg);
  return activity;
}
export function seedEvent(db,b) {
  const input={...settings(db,b),sample:true};
  return finish(db,input,generateActivityPlan(input));
}
export async function createActivity(db,body,prev) {
  const input=settings(db,body,prev);
  const plan=await generateActivityPlanAsync({...input,customNotes:input.buildingIds.map(k=>find(db.buildings,k).motif.name).join('、')});
  return finish(db,input,plan,prev);
}
function counts(activity,record) {
  const registered=record.registrations.length;
  return {registered,remaining:activity.capacity-registered,checkedIn:record.registrations.filter(r=>r.checkedIn).length};
}
export function eventView(db,activity,visitor,code) {
  const record=db.registrations(activity.id);
  const stats=counts(activity,record);
  if(!visitor)return {...activity,...stats,registrations:record.registrations,reminders:record.reminders};
  const {id,title,dateText,location,capacity,buildingIds,posterUrl,registrationPath,copy}=activity;
  const row=code&&record.registrations.find(r=>r.ticketCode===code);
  return {id,title,dateText,location,capacity,buildingIds,posterUrl,registrationPath,purpose,copy,sample:activity.sample===true,
    accepting:stats.remaining>0 && (schedule(dateText)?.start??Infinity)>Date.now(),
    remaining:stats.remaining,...(row?{ticket:db.ticket(row)}:{})};
}
function ticketCode(db) {
  const taken=new Set(db.data.activities.flatMap(a=>db.registrations(a.id).registrations.map(r=>r.ticketCode)));
  const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code;
  do {code='MY-'+Array.from({length:4},()=>alphabet[randomInt(alphabet.length)]).join('');}while(taken.has(code));
  return code;
}
export function register(db,a,body) {
  eventScope(body,a.id);
  check((body.consent??body.agreePurpose)===true,'请勾选本活动用途声明',422);
  const record=db.registrations(a.id);
  const name=str(body.name??body.nickname,32,true),contact=str(body.contact??body.phone,64);
  check(!/[<>]/.test(name+contact),'报名字段无效');
  check(record.registrations.length<a.capacity,'名额已满',409);
  check(!contact||!record.registrations.some(r=>r.contact===contact),'请勿重复报名',409);
  const row={activityId:a.id,ticketCode:ticketCode(db),name,contact,consent:true,registeredAt:now(),checkedIn:false,checkedInAt:null};
  record.registrations.push(row);
  db.saveRegistrations(a.id,record);
  return registrationReceipt(db, a, row.ticketCode);
}
export function registrationReceipt(db,a,code) {
  const record=db.registrations(a.id);
  const row=record.registrations.find(r=>r.ticketCode===code);
  check(row,'本活动无此凭证',404);
  return {...db.ticket(row),remaining:a.capacity-record.registrations.length,confirmation:`已报名「${a.title}」。${purpose}`,
    qrData:row.ticketCode,qrSvg:qrSvg(row.ticketCode,{border:4})};
}
export function lookup(db,a,code,checkin=false) {
  const record=db.registrations(a.id);
  const row=record.registrations.find(r=>r.ticketCode===str(code,16,true).toUpperCase());
  check(row,'本活动无此凭证',404);
  const alreadyCheckedIn=row.checkedIn;
  if(checkin&&!alreadyCheckedIn){
    row.checkedIn=true; row.checkedInAt=now();
    db.saveRegistrations(a.id,record);
  }
  return {...db.ticket(row),...(checkin?{alreadyCheckedIn}:{}),
    reminders:record.reminders.filter(r=>r.codes.includes(row.ticketCode)).map(({at,message})=>({at,message}))};
}
export function remind(db,a,body,automatic=false) {
  eventScope(body,a.id);
  check(Object.keys(body).every(k=>['kind','activityId','type','message','hoursBefore'].includes(k)),'禁止指定名单或其他活动',403);
  const kind=body.kind??body.type??(body.hoursBefore===2?'before2h':'before24h');
  check(['before2h','before24h'].includes(kind)&&!body.message,'仅支持本活动固定行前提醒模板',403);
  const record=db.registrations(a.id);
  const sent = new Set(record.reminders.filter(r => r.kind === kind && r.dateText === a.dateText).flatMap(r => r.codes));
  const codes=record.registrations.filter(r=>!r.checkedIn&&r.consent&&(!automatic||!sent.has(r.ticketCode))).map(r=>r.ticketCode);
  if (automatic && !codes.length) return null;
  const message=`「${a.title}」${kind==='before2h'?'出发':'行前'}提醒 · ${a.dateText}，${a.location}集合，凭报名码签到。${purpose}`;
  const result={id:id('note'),activityId:a.id,at:now(),kind,count:codes.length,message,channel:'ticket',dateText:a.dateText,automatic};
  record.reminders.push({...result,codes});
  db.saveRegistrations(a.id,record);
  return result;
}
// Only ticket holders in this session receive a reminder. Ambiguous dates never schedule a send.
export function dueReminders(db, clock=Date.now()) {
  if (db.data.flow.requireApproval) return;
  for (const a of db.data.activities) {
    const when = schedule(a.dateText)?.start;
    const hours = (when - clock) / 3600000;
    if (!(hours > 0 && hours <= 24)) continue;
    const kind = hours <= 2 ? 'before2h' : 'before24h';
    if (remind(db,a,{kind},true)) {
      db.change('activity_updated', {activityId:a.id, remaining:counts(a,db.registrations(a.id)).remaining});
    }
  }
}
export function summary(db,a) {
  const record=db.registrations(a.id),stats=counts(a,record);
  const attendanceRate=stats.registered?Number((stats.checkedIn/stats.registered).toFixed(4)):0;
  const assets=a.approvedAssetIds.map(id=>{const r=find(db.data.ledger,id);return {id,name:r.meta.name,sha256:r.sha256,craftProjectId:r.origin.craftProjectId,guideRef:r.origin.guideRef};});
  return {activityId:a.id,title:a.title,dateText:a.dateText,location:a.location,...stats,attendanceRate,
    reminderCount:record.reminders.length,assets,route:a.plan.route,
    recap:`${a.title} · 限额 ${a.capacity} 人，报名 ${stats.registered} 人，核销 ${stats.checkedIn} 人。使用 ${assets.length} 件已登记活动授权的物料。`,
    next:!stats.registered?'核对报名入口与活动排期。':attendanceRate<.75?'复查集合指引及行前提醒时间。':'整理本次导览反馈，核对剩余物料。'};
}
export function poster(db,a,url) {
  const asset=a.approvedAssetIds.map(k=>find(db.data.ledger,k)).find(r=>r.origin.craftProjectId);
  const site=a.buildingIds[0];
  const p=asset?find(db.data.projects,asset.origin.craftProjectId):makeProject(brief({buildingId:site,theme:site?undefined:'江波'},db.buildings));
  const [accent,,ink]=p.palette;
  // A later repaint must never replace what the curator actually approved.
  const panel=asset
    ? '<image x="52" y="308" width="736" height="506" preserveAspectRatio="xMidYMid meet" href="data:image/png;base64,'+db.vault(asset).toString('base64')+'"/>'
    : art(p,undefined,'postcard','svg',false,db).replace(/width="[^"]+" height="[^"]+"/,'x="52" y="308" width="736" height="506"');
  const qr=qrSvg(url,{border:4}).replace('<svg ','<svg x="586" y="849" width="204" height="204" ');
  const text=(s,x,y,size,max,color=ink)=>`<text x="${x}" y="${y}" font-size="${Math.min(size,max/Array.from(s).length)}" fill="${color}">${xml(s)}</text>`;
  const lines=Array.from(a.title).join('').match(/.{1,24}/gu);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 840 1120" width="840" height="1120" font-family="serif">
    <metadata id="aigc-mark">${xml(JSON.stringify(metadata("墨以文化",a.id)))}</metadata>
    <rect width="840" height="1120" fill="#fbf3df"/><path d="M52 94H788M52 840H788" stroke="${ink}" stroke-width="2"/>
    ${text('墨以文化   /   HANKOU    FIELD NOTES',52,68,23,670,accent)}
    ${lines.map((s,i)=>text(s,52,lines.length===2?166+i*60:199,60,728)).join('')}
    ${text(a.plan.positioning.categoryLabel+'   /   '+p.motif.name,52,275,26,728,accent)}
    ${panel}${qr}
    ${text(a.dateText,52,906,36,516)}${text(a.location,52,962,28,516)}
    ${text(`限 ${a.capacity} 人   /   扫码报名，凭码入场`,52,1012,23,516,accent)}
    ${text(purpose+'   ·   AI辅助生成',52,1080,18,735)}
  </svg>`;
}
