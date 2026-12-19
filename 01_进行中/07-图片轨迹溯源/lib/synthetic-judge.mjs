import { judgeWithAI } from './ai-judge-client.mjs';
import { syntheticMetrics } from './synthetic-input.mjs';

export async function judgeSynthetic(body, orderId, scenario, factors) {
  const input = syntheticMetrics(body, Object.keys(factors));
  const context = { syntheticOnly: true, rule: '仅作风险提示，须人工复核，禁止自动定性或处置' };
  function fallbackJudge() {
    const units = {"cameraCount": " 个"};
    const ratio = ["similarity", "confidence"];
    if (ratio.some(k => input[k] > 100)) throw Object.assign(Error('观测分值不在有效范围'), {status:400});
    const values = Object.keys(factors).filter(k => input[k] != null);
    const normalized = k => ratio.includes(k) && input[k] > 1 ? input[k] / 100 : input[k];
    const above = k => input[k] != null && (k === 'duration' && orderId === '03'
      ? input[k] > factors[k][1] : normalized(k) >= factors[k][1]);
    const evidence = values.map(k => factors[k][0] + ' ' +
      (ratio.includes(k) ? Math.round(normalized(k)*100)+'%' : +input[k].toFixed(2) + (units[k] || '')));
    const priority = above('similarity') && above('cameraCount');
    const reasoning = priority ? '多个点位存在较相似的外观线索，仍须逐帧核对时间与路线。'
      : above('similarity') ? '候选外观较接近，跨点位证据仍不足。'
      : '相似度不足以单独串联轨迹，不据此判断身份。';
    const suggestion = input.cameraCount > 1 ? '按时间核对衣物、箱包与机位间隔，排除同款物品和不可达路段。'
      : '先核对当前物品或衣着细节，再查看相邻机位，不能推定下一处位置。';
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
