import { judgeWithAI } from './ai-judge-client.mjs';
import { syntheticMetrics } from './synthetic-input.mjs';

export async function judgeSynthetic(body, orderId, scenario, factors) {
  const input = syntheticMetrics(body, Object.keys(factors));
  const context = { syntheticOnly: true, rule: '仅作风险提示，须人工复核，禁止自动定性或处置' };
  function fallbackJudge() {
    const units = {"count": " 人", "density": " 人/㎡"};
    const ratio = [];
    const values = Object.keys(factors).filter(k => input[k] != null);
    const normalized = k => ratio.includes(k) && input[k] > 1 ? input[k] / 100 : input[k];
    const above = k => input[k] != null && (k === 'duration' && orderId === '03'
      ? input[k] > factors[k][1] : normalized(k) >= factors[k][1]);
    const evidence = values.map(k => factors[k][0] + ' ' +
      (ratio.includes(k) ? Math.round(normalized(k)*100)+'%' : +input[k].toFixed(2) + (units[k] || '')));
    const people = above('count'), dense = above('density');
    const priority = people || dense;
    const reasoning = people && dense ? '人数和密度同时达到红色阈值，先核对通道是否连续拥堵。'
      : dense ? '人数未超出红色阈值，但局部过密，可能集中在入口或狭窄处。'
      : people ? '人数达到红色阈值，请对照可用面积与出入口流向。'
      : '现有数据未达到红色阈值，按画面标示的分级继续观察。';
    const suggestion = dense ? '先检查高密区域边界，再核验热区内的通行空间。'
      : '结合进出人数和未来十分钟趋势，观察人数是否持续上升。';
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
