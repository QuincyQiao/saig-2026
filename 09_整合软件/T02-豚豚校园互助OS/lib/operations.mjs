import { randomBytes } from 'node:crypto';
import { check, findOrder, integer, now, permit, phase, pick, safe, student } from './common.mjs';
import { dispute } from './orders.mjs';
import { override } from './ai-service.mjs';
import { resetDeadline } from './escrow.mjs';
import { toCsv } from './enterprise-kit.mjs';

export const ledgerColumns=['序号','时间','互助单号','类型','借方账号','借方科目','借方积分','贷方账号','贷方科目','贷方积分'];
export function exportLedger(s) {
  return toCsv(ledgerColumns,s.ledger.map(({seq,at,orderId,type,debit,credit})=>
    [seq,at,orderId,type,debit.id,debit.bucket,debit.amount,credit.id,credit.bucket,credit.amount]));
}

function rules({limits:{dailyAcceptLimit,welcomePoints,singleLimit}}) {
  return {dailyAcceptLimit,welcomePoints,singleLimit};
}
function invite(s,code) {
  check(typeof code==='string','请输入邀请码');
  const item=s.inviteCodes.find(c=>c.code===code.trim().toUpperCase());
  check(item,'邀请码不存在',404);
  return item;
}
export function adminRead(s,auth,name,url) {
  permit(auth.role==='steward');
  if (name==='admin/rules') return {rules:rules(s)};
  if (name==='admin/disputes') return {disputes:s.disputes};
  if (name==='admin/invite-codes') {
    if (!url.searchParams.has('code')) return {codes:s.inviteCodes};
    const item=invite(s,url.searchParams.get('code'));
    return {valid:item.uses<item.maxUses,inviteCode:item};
  }
  check(false,'未找到管理接口',404);
}

function resolveDispute(s,auth,id,b) {
  const record=s.disputes.find(d=>d.id===id);
  check(record,'申诉不存在',404);
  check(record.status==='open','申诉已处理',409);
  const o=findOrder(s,record.orderId);
  phase(o,'DISPUTED');
  check(o.dispute.judgmentId===id && o.escrow.frozen===o.deal.points,'担保状态不匹配',409);
  const resolution=pick(b.resolution,['refund','release','warn']);
  const note=safe(b.note,300);
  if (resolution==='warn') {
    // 警告不移动积分，恢复争议前的交接流程。
    o.status=o.reportedAt?'DELIVERY_REPORTED':'IN_PROGRESS';
    o.escrow.status='FROZEN';
    if (!o.reportedAt) resetDeadline(s,o);
    delete o.dispute;
  } else {
    override(s,auth,{judgmentId:id,decision:resolution.toUpperCase(),reason:note.slice(0,160)});
  }
  Object.assign(record,{resolution,note,status:'resolved',final:true,resolvedAt:now(),resolvedBy:auth.staffId});
  return {dispute:record,escrow:o.escrow};
}

export async function adminWrite(s,auth,route,b) {
  permit(auth.role==='steward');
  const freeze=/^POST admin\/users\/([\w-]+)\/freeze$/.exec(route);
  if (freeze) {
    const user=student(s,freeze[1]);
    const frozen=b.frozen===undefined?!user.frozen:b.frozen;
    check(typeof frozen==='boolean','冻结状态须为布尔值');
    const reason=safe(b.reason ?? (frozen?undefined:'解除冻结'),160);
    const entry={id:user.id,frozen,reason,at:now(),by:auth.staffId};
    user.frozen=frozen;
    s.freezeLog.push(entry);
    return {user:entry};
  }
  if (route==='POST admin/disputes') {
    const o=findOrder(s,b.orderId);
    const {judgment}=await dispute(s,o,auth,{reason:safe(b.reason,300)});
    const record=s.disputes[0];
    record.by=auth.staffId;
    return {dispute:record,judgment,escrow:o.escrow};
  }
  const resolve=/^POST admin\/disputes\/([\w-]+)\/resolve$/.exec(route);
  if (resolve) return resolveDispute(s,auth,resolve[1],b);
  if (route==='PUT admin/rules') {
    const limits={dailyAcceptLimit:[1,1000],welcomePoints:[0,10000],singleLimit:[1,50]};
    const fields=Object.keys(limits).filter(k=>Object.hasOwn(b,k));
    check(fields.length,'请提供积分规则');
    for (const key of fields) s.limits[key]=integer(b[key],...limits[key]);
    return {rules:rules(s)};
  }
  if (route==='POST admin/invite-codes') {
    if (b.code!==undefined) {
      const item=invite(s,b.code);
      check(!b.orgName || item.orgName===safe(b.orgName,80),'邀请码不属于该机构',403);
      check(item.uses<item.maxUses,'邀请码次数已用尽',409);
      item.uses++;
      item.lastUsedAt=now();
      return {valid:true,inviteCode:item};
    }
    const item={code:randomBytes(8).toString('hex').toUpperCase(),orgName:safe(b.orgName,80),
      maxUses:integer(b.maxUses,1,100000),uses:0,createdAt:now(),by:auth.staffId};
    s.inviteCodes.unshift(item);
    return {inviteCode:item};
  }
  check(false,'未找到管理操作',404);
}
