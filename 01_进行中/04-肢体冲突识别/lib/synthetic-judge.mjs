import { judgeWithAI } from './ai-judge-client.mjs';
import { syntheticMetrics } from './synthetic-input.mjs';
import { DEFAULT_THRESHOLD, MIN_CONSECUTIVE, DANCE_SHARE_LIMIT } from './sequence-evaluator.mjs';

const counters = ['totalFrames','highFrames','longestRun','danceFrames','gapCount','pre','post'];

export async function judgeSynthetic(body, current = DEFAULT_THRESHOLD) {
  const input = syntheticMetrics(body, ['conflictScore','duration','confidence','threshold',...counters]);
  const { totalFrames:n, highFrames, longestRun, danceFrames, gapCount, pre, post } = input;
  const threshold = input.threshold ?? (Number.isFinite(current) ? current : DEFAULT_THRESHOLD);
  const pct = v => v == null ? null : v > 1 ? v : v*100;
  const score = pct(input.conflictScore);
  const hasSeries = counters.some(k => input[k] != null);
  if (threshold < 30 || threshold > 90 || score > 100 || pct(input.confidence) > 100 ||
      (hasSeries && (counters.some(k => !Number.isInteger(input[k])) || score == null || !n ||
        longestRun > highFrames || highFrames > n || danceFrames > n || gapCount >= n ||
        pre > 5 || post > 5 || pre + post >= n || Boolean(highFrames) !== Boolean(longestRun) ||
        (score + 1e-7 >= threshold) !== Boolean(highFrames)))) {
    throw Object.assign(Error('请核对帧数、分值和本次门槛'), { status:400 });
  }
  const priority = hasSeries && longestRun >= MIN_CONSECUTIVE && danceFrames < n * DANCE_SHARE_LIMIT;
  const evidence = [];
  if (score != null) evidence.push(`${hasSeries?'峰值':'互动分'} ${+score.toFixed(2)} 分，门槛 ${threshold} 分`);
  if (hasSeries) {
    evidence.push(`${n} 帧中有 ${highFrames} 帧达线，最长连续 ${longestRun} 帧`);
    if (danceFrames) evidence.push(`${danceFrames} 帧呈现同步舞步特征`);
    if (gapCount) evidence.push(`${gapCount} 处采样不连续，已分段计算`);
    if (pre < 5 || post < 5) evidence.push(`前后仅取得 ${pre} 和 ${post} 张，需要补查`);
  }
  if (input.duration != null) evidence.push(`持续 ${input.duration} 秒`);
  const fallbackJudge = () => ({
    decision: priority ? 'PRIORITY_REVIEW' : 'MANUAL_REVIEW',
    verdict_label: priority ? '优先人工复核' : '供人工核对',
    confidence: input.confidence == null ? null : pct(input.confidence)/100,
    reasoning: evidence.length ? evidence.join('。') + '。' : '暂无可复核的观测。',
    evidence, risk_flags: priority ? ['sustained_activity'] : [],
    suggested_action: !hasSeries ? '请补充连续抓拍，单个分值不能说明动作持续。'
      : priority ? '请对照首次达线和峰值动作，核对双方手臂、间距及随后是否分开。'
      : danceFrames >= n * DANCE_SHARE_LIMIT ? '同步动作较多，请对照队形和步伐，排查表演干扰。'
      : highFrames ? '请检查短时高分前后是否恢复正常，排查拥抱或嬉闹。' : '未形成连续高分，请对照动作变化。',
    needs_human_review:true, auto_executed:false
  });
  const verdict = await judgeWithAI({ orderId:'04', scenario:'合成时序动作对照', input:{...input, syntheticOnly:true},
    context:{ syntheticOnly:true, rule:'只建议如何对照动作和排除干扰，不得定性、识别身份或处置' },
    fallbackJudge, skipRemote:!process.env.SAIG_AI_SOCKET || !hasSeries });
  if (verdict.fallback_reason) verdict.fallback_reason = '复核服务不可用，已按本地观测核对';
  return { ...verdict, syntheticOnly:true, needs_human_review:true, auto_executed:false };
}
