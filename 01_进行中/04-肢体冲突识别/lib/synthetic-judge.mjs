import { judgeWithAI } from './ai-judge-client.mjs';
import { syntheticMetrics } from './synthetic-input.mjs';

export async function judgeSynthetic(body, orderId, scenario, factors) {
  const input = syntheticMetrics(body, Object.keys(factors));
  const context = { syntheticOnly: true, rule: '仅作风险提示，须人工复核，禁止自动定性或处置' };
  function fallbackJudge() {
    const units = {"duration": " 秒"};
    const ratio = ["conflictScore", "confidence"];
    if (ratio.some(k => input[k] > 100)) throw Object.assign(Error('观测分值不在有效范围'), {status:400});
    const values = Object.keys(factors).filter(k => input[k] != null);
    const normalized = k => ratio.includes(k) && input[k] > 1 ? input[k] / 100 : input[k];
    const above = k => input[k] != null && (k === 'duration' && orderId === '03'
      ? input[k] > factors[k][1] : normalized(k) >= factors[k][1]);
    const evidence = values.map(k => factors[k][0] + ' ' +
      (ratio.includes(k) ? Math.round(normalized(k)*100)+'%' : +input[k].toFixed(2) + (units[k] || '')));
    const priority = above('conflictScore');
    const reasoning = priority ? '互动强度达到优先核对范围，单帧的近距离接触不能直接定性。'
      : above('duration') ? '动作持续较久，互动强度不足以单独作为冲突依据。'
      : '当前互动评分未达到重点复核范围，仍需结合上下文。';
    const suggestion = priority ? '对照前后各五帧，核对手臂方向、间距变化，排除拥抱或打闹。'
      : '检查是否有同步步伐、重复节奏或表演队形。';
    const enough = values.some(k => k !== 'confidence');
    const flags = values.filter(k => k !== 'confidence' && above(k));
    return {
      decision: enough && priority ? 'PRIORITY_REVIEW' : 'MANUAL_REVIEW',
      verdict_label: !enough ? '等待有效观测' : priority ? '优先人工核对' : '供人工核对',
      confidence: input.confidence == null ? 0 : Math.min(1,normalized('confidence')),
      evidence: evidence.length ? evidence : ['未提供可以核对的观测值'],
      reasoning: enough ? evidence.join('，') + '。' + reasoning : '缺少场景观测，请先选择合成样例。',
      risk_flags: flags, suggested_action: enough ? suggestion : '请补齐观测后再复核。',
      needs_human_review: true, auto_executed: false
    };
  }
  const verdict = await judgeWithAI({ orderId, scenario, input: { ...input, syntheticOnly: true }, context,
    fallbackJudge, skipRemote: !process.env.SAIG_AI_SOCKET || !Object.keys(input).length });
  // 不向调用端暴露本机套接字路径，模型也不能取消人工复核。
  if (verdict.fallback_reason) verdict.fallback_reason = '研判服务不可用，已转本地研判';
  return { ...verdict, syntheticOnly: true, needs_human_review: true, auto_executed: false };
}
