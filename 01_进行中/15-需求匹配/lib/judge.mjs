// AI 派单裁决：替代「调度员看候选名单拍板派不派、要不要扩圈、要不要人工介入」这一步。
// 线上经 SAIG_AI_SOCKET 调 deepseek-flash；离线/单测回退本地多因子推理引擎（本文件）。
// 无论哪路结论，真正落盘的派单动作都只走引擎 dispatch（服务端硬上限 ≤3、不重复骚扰），AI 无权加人。
import { MAX_CANDIDATES_PER_ROUND, LEVELS } from './domain.mjs';
import { guardRequestText } from './guard.mjs';

export const DECISIONS = {
  AUTO_DISPATCH: '派出本轮 Top-3',
  AUTO_EXPAND: '扩圈换下一批',
  HOLD_REVIEW: '暂缓，需人工复核',
  AUTO_BLOCK: '红线拦截，不派单',
  CLOSED: '已成交/已结束，无需再派'
};
const ALLOWED = new Set(Object.keys(DECISIONS));
const r2 = (n) => Math.round(n * 100) / 100;

/**
 * @param rq    求助（含 rounds）
 * @param plan  对「下一轮」的预演（planRound 结果，未落盘）；无可派时为 null
 */
export function localDispatchJudge({ rq, plan }) {
  const evidence = [];
  const risk = [];
  const g = guardRequestText(rq.text || '');
  if (!g.ok) {
    return {
      decision: 'AUTO_BLOCK', verdict_label: `AI 裁决：${DECISIONS.AUTO_BLOCK}`, confidence: 0.99, hard_override: true,
      reasoning: '求助文本命中真实个人信息或真实支付红线，直接拦截。',
      evidence: g.violations.map((v) => `${v.label}「${v.match}」`), risk_flags: g.violations.map((v) => v.code),
      suggested_action: '删去真实信息/金额后重新发起', needs_human_review: false
    };
  }
  if (rq.status !== 'open') {
    return {
      decision: 'CLOSED', verdict_label: `AI 裁决：${DECISIONS.CLOSED}`, confidence: 0.98,
      reasoning: rq.status === 'matched' ? `第${rq.matched?.round}轮已有豚豚接单，继续派单即为骚扰。` : `求助状态为 ${rq.status}，不再打扰任何人。`,
      evidence: [`状态 ${rq.status}`, `已派 ${rq.rounds.length} 轮`], risk_flags: [], suggested_action: '无', needs_human_review: false
    };
  }
  const last = rq.rounds[rq.rounds.length - 1];
  const pending = last ? last.candidates.filter((c) => c.status === 'pending').length : 0;
  if (!plan || !plan.candidates.length) {
    return {
      decision: 'HOLD_REVIEW', verdict_label: `AI 裁决：${DECISIONS.HOLD_REVIEW}`, confidence: 0.9,
      reasoning: '全校已无可打扰的合格豚豚（都已问过/免打扰/冷却/配额用尽），继续群发只会骚扰。',
      evidence: [`已派 ${rq.rounds.length} 轮`, `跳过 ${plan?.excluded?.length ?? 0} 人`], risk_flags: ['pool_exhausted'],
      suggested_action: '建议改时段或提高虚拟积分后重发，由导师确认', needs_human_review: true
    };
  }
  const c = plan.candidates;
  const top = c[0].score;
  const avg = c.reduce((s, x) => s + x.score, 0) / c.length;
  const gap = plan.excluded.find((e) => e.code === 'rank');
  const margin = gap ? c[c.length - 1].score - gap.score : 15;
  evidence.push(`下一轮为${plan.levelName}（${plan.radius ? `${plan.radius}m` : '不限距离'}），合格 ${plan.eligibleCount} 人，取前 ${c.length}`);
  evidence.push(`Top-${c.length} 均分 ${r2(avg)}，最高 ${top}`);
  if (gap) evidence.push(`与第 ${c.length + 1} 名差 ${r2(margin)} 分`);
  evidence.push(`防骚扰跳过 ${plan.protectedCount} 人`);
  if (c.length > MAX_CANDIDATES_PER_ROUND) risk.push('cap_violation');
  if (c.length < MAX_CANDIDATES_PER_ROUND) risk.push('thin_pool');
  if (avg < 45) risk.push('weak_fit');
  if (c.every((x) => (x.raw?.willing ?? 1) < 0.4)) risk.push('low_willingness');
  if (rq.rounds.length >= 3) risk.push('slow_match');
  if (pending) risk.push('pending_replies');

  // 多因子置信度：契合度、领先幅度、候选充足度、轮次压力
  let conf = 0.45 + 0.35 * Math.min(1, avg / 80) + 0.1 * Math.min(1, Math.max(0, margin) / 10) + (c.length === MAX_CANDIDATES_PER_ROUND ? 0.08 : 0) - 0.05 * Math.max(0, rq.rounds.length - 2);
  conf = Math.max(0.3, Math.min(0.97, conf));
  const expanding = rq.rounds.length > 0;
  let decision = expanding ? 'AUTO_EXPAND' : 'AUTO_DISPATCH';
  let review = false;
  if (risk.includes('weak_fit') && risk.includes('low_willingness') || rq.rounds.length >= LEVELS.length + 1) {
    decision = 'HOLD_REVIEW';
    review = true;
  }
  const names = c.map((x) => String(x.name).replace(/^虚拟同学·/, '')).join('、');
  return {
    decision,
    verdict_label: `AI 裁决：${DECISIONS[decision]}`,
    confidence: r2(conf),
    reasoning: decision === 'HOLD_REVIEW'
      ? `候选契合度偏低（均分${r2(avg)}）且意愿普遍不足，硬派容易被拒，建议人工调整时段/积分。`
      : `${expanding ? `前 ${rq.rounds.length} 轮无人接，` : ''}${plan.levelName}内 ${names} 综合分领先${gap ? `第${c.length + 1}名 ${r2(margin)} 分` : ''}，只问这 ${c.length} 位即可，其余 ${plan.excluded.length} 人不打扰。`,
    evidence,
    risk_flags: risk,
    suggested_action: decision === 'HOLD_REVIEW' ? '人工复核后再派' : `派给 ${names}`,
    needs_human_review: review,
    picks: c.map((x) => x.studentId)
  };
}

// 远端结论只能在白名单内；红线/已结束以本地为准（hard）
export function sanitizeVerdict(v, local) {
  const out = { ...v };
  if (!ALLOWED.has(out.decision)) out.decision = local.decision;
  if (local.decision === 'AUTO_BLOCK' || local.decision === 'CLOSED') {
    out.decision = local.decision;
    out.needs_human_review = local.needs_human_review;
  }
  if (local.decision === 'HOLD_REVIEW' && local.risk_flags.includes('pool_exhausted')) out.decision = 'HOLD_REVIEW';
  out.verdict_label = out.verdict_label || `AI 裁决：${DECISIONS[out.decision]}`;
  out.picks = local.picks || []; // 派谁由引擎决定，AI 不得增删
  return out;
}
