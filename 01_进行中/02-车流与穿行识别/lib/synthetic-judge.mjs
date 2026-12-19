import { judgeWithAI } from './ai-judge-client.mjs';
import { syntheticMetrics } from './synthetic-input.mjs';

export async function judgeSynthetic(body, orderId, scenario, factors) {
  const input = syntheticMetrics(body, Object.keys(factors));
  if (input.count != null && input.vehicleCount != null) {
    if (input.count !== input.vehicleCount) throw Object.assign(Error('车辆统计量不一致'), {status:400});
    delete input.count;
  }
  const context = { syntheticOnly: true, rule: '仅作风险提示，须人工复核，禁止自动定性或处置' };
  function fallbackJudge() {
    const units = {"count": " 辆", "vehicleCount": " 辆", "intrusions": " 次", "speed": " 千米/时"};
    const ratio = [];
    const values = Object.keys(factors).filter(k => input[k] != null);
    const normalized = k => ratio.includes(k) && input[k] > 1 ? input[k] / 100 : input[k];
    const above = k => input[k] != null && (k === 'duration' && orderId === '03'
      ? input[k] > factors[k][1] : normalized(k) >= factors[k][1]);
    const evidence = values.map(k => factors[k][0] + ' ' +
      (ratio.includes(k) ? Math.round(normalized(k)*100)+'%' : +input[k].toFixed(2) + (units[k] || '')));
    const priority = above('intrusions') || above('speed') || above('vehicleCount') || above('count');
    const reasoning = above('intrusions') ? '存在禁行范围内的穿行提示，需核对目标类别与区域边界。'
      : above('speed') ? '速度达到关注阈值，还需要核对人群分布和穿行方向。'
      : priority ? '车辆较多，数量本身不能证明发生穿行。' : '当前统计未发现需要优先处理的穿行信号。';
    const suggestion = above('speed') ? '对照相邻画面中非机动车的位移和周围行人距离。'
      : above('intrusions') ? '放大边界附近的车辆，排除贴边通行、推行或框选偏差。' : '分别核对机动车、非机动车和行人计数。';
    const enough = values.some(k => k !== 'confidence');
    const flags = values.filter(k => k !== 'confidence' && above(k));
    return {
      decision: enough && priority ? 'PRIORITY_REVIEW' : 'MANUAL_REVIEW',
      verdict_label: !enough ? '等待有效观测' : priority ? '优先人工核对' : '供人工核对',
      confidence: input.confidence == null ? null : Math.min(1,normalized('confidence')),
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
