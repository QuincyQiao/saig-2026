import { judgeWithAI } from './ai-judge-client.mjs';
import { syntheticMetrics } from './synthetic-input.mjs';

export async function judgeSynthetic(body, orderId, scenario, factors) {
  const input = syntheticMetrics(body, Object.keys(factors));
  const context = { syntheticOnly: true, rule: '仅作风险提示，须人工复核，禁止自动定性或处置' };
  function fallbackJudge() {
    const flags = [], evidence = [];
    for (const [key, value] of Object.entries(input)) {
      const [label, threshold] = factors[key];
      evidence.push(label + ' ' + value);
      if (value >= threshold) flags.push(key);
    }
    const priority = flags.length > 0;
    return {
      decision: priority ? 'PRIORITY_REVIEW' : 'MANUAL_REVIEW',
      verdict_label: scenario + (priority ? ' · 优先复核' : ' · 待人工复核'),
      confidence: !evidence.length ? 0 : priority ? 0.85 : 0.6,
      evidence: evidence.length ? evidence : ['未提供合成统计量'],
      reasoning: priority ? '达到合成样例复核阈值：' + flags.map(k => factors[k][0]).join('、')
        : evidence.length ? '现有指标未触发优先复核阈值。' : '缺少可判研指标，无法判断风险。',
      risk_flags: flags, suggested_action: '请值班人员核对合成样例及相关指标。',
      needs_human_review: true, auto_executed: false
    };
  }
  const verdict = await judgeWithAI({ orderId, scenario, input: { ...input, syntheticOnly: true }, context,
    fallbackJudge, skipRemote: !process.env.SAIG_AI_SOCKET });
  // 不向调用端暴露本机套接字路径，模型也不能取消人工复核。
  if (verdict.fallback_reason) verdict.fallback_reason = '判研服务不可用，已转本地研判';
  return { ...verdict, syntheticOnly: true, needs_human_review: true, auto_executed: false };
}
