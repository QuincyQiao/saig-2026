import { judgeWithAI } from './ai-judge-client.mjs';
import { syntheticMetrics } from './synthetic-input.mjs';

export async function judgeSynthetic(body) {
  const counts=['cameraCount','active','pending','confirmed','rejected','timeConflicts','confirmedCameras'];
  const input = syntheticMetrics(body, [...counts,'similarity','confidence','threshold','minScore']);
  const context = {syntheticOnly:true,rule:'只建议如何核对合成图的时序、色彩和物品结构，不能推测身份、目的地或自动处置'};
  const {cameraCount, active, pending, confirmed, rejected, timeConflicts, confirmedCameras, threshold, minScore}=input;
  const full = active != null;
  const percent=v=>v==null?null:v>1?v:v*100;
  if (percent(input.confidence)>100 || percent(input.similarity)>100 || (cameraCount!=null&&!Number.isInteger(cameraCount)) ||
      (full && (counts.some(k=>!Number.isInteger(input[k])) || threshold==null || threshold<40 || threshold>95 ||
        pending+confirmed!==active || cameraCount>active || confirmedCameras>Math.min(cameraCount,confirmed) ||
        timeConflicts>Math.max(0,active-1) || (active && (minScore==null || minScore<threshold || minScore>100))))) {
    throw Object.assign(Error('请核对当前候选数量和检索门槛'),{status:400});
  }
  function fallbackJudge() {
    const evidence=[];
    if(full){
      evidence.push(`相似度门槛 ${threshold}%，保留 ${active} 张，覆盖 ${cameraCount} 个点位`);
      evidence.push(`已核对关联 ${confirmed} 张、待核 ${pending} 张、排除 ${rejected} 张`);
      if(timeConflicts)evidence.push(`有 ${timeConflicts} 段跨点位记录时刻重叠`);
      else if(confirmedCameras<2)evidence.push('人工核对的点位不足以串联路径');
    }else{
      if(cameraCount!=null)evidence.push(`候选覆盖 ${cameraCount} 个点位`);
      if(input.similarity!=null)evidence.push(`外观相似度 ${+percent(input.similarity).toFixed(2)}%`);
    }
    const suggestion = timeConflicts ? '先检查同时出现在不同点位的候选，避免误连。'
      : !active ? '未形成可对照的路径，请核对取景和门槛。'
      : pending ? '先看相似度最低的待核画面，对照色彩、形状和时间。'
      : '请保留人工核对记录，未观察到的地点不推断去向。';
    return {
      decision: timeConflicts ? 'PRIORITY_REVIEW' : 'MANUAL_REVIEW',
      verdict_label: timeConflicts ? '优先核对时间' : '供人工核对',
      confidence:input.confidence==null?null:percent(input.confidence)/100,
      evidence, reasoning:evidence.length?evidence.join('。')+'。':'暂无观测，请选择合成样例。',
      risk_flags:timeConflicts?['overlapping_time']:[], suggested_action:suggestion,
      needs_human_review:true, auto_executed:false
    };
  }
  const verdict = await judgeWithAI({ orderId:'07', scenario:'合成抓拍候选时序对照', input: { ...input, syntheticOnly: true }, context,
    fallbackJudge, skipRemote: !process.env.SAIG_AI_SOCKET || !full || !active || !pending || timeConflicts>0 });
  // 不向调用端暴露本机套接字路径，模型也不能取消人工复核。
  if (verdict.fallback_reason) verdict.fallback_reason = '研判服务不可用，已转本地研判';
  return { ...verdict, syntheticOnly: true, needs_human_review: true, auto_executed: false };
}
