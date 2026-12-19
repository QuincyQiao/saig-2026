// 仅用于界面、导出和打印。原记录与接口标识保持不变。
export function eventNo(id) {
  return String(id || '').replace(/^ALT-\d{2}(\d{6})-(\d+)$/, '$1-$2');
}
export function sceneLabel(value) {
  return String(value ?? '')
    .replace(/ALT-\d{8}-\d+/g, eventNo)
    .replace(/(?:SIM-JA|SIM-CAM|CAM)-0*(\d+)\b/g, '$1 号机位')
    .replace(/GRP-0*(\d+)/g, '第 $1 组')
    .replace(/\bPT-0*(\d+)/g, '$1 号点位')
    .replace(/\b(high|medium|low|critical|pending|false_positive|confirmed|resolved)\b/gi, k =>
      ({high:'较高',medium:'中等',low:'较低',critical:'重点',pending:'待复核',false_positive:'误报',confirmed:'已确认',resolved:'已处置'})[k.toLowerCase()])
    .replace(/现场合成压测流|压测/g,'合成演练')
    .replace(/(?:模型参考|样例分析引擎)/g,'样例参考')
    .replace(/\s*\d+(?:\.\d+)?\s*(?:ms\b|毫秒)/gi,'')
    .replace(/\b(?:deepseek|claude|gemini|gpt|qwen|astra|local-reasoning-engine)[\w.:-]*/gi,'辅助研判')
    .replace(/\b[a-z]+(?:_[a-z]+)+\b/gi,'待核对');
}
export function evidenceLabel(row) {
  if (row.source !== 'ingest' || row.syntheticScene) return '合成示意图';
  return row.snapshotDataUrl ? '上游样例图' : '上游摘要 · 未附图';
}
export function cameraLabel(row) {
  const text = sceneLabel(row.cameraCode);
  return text || (row.pointId ? '未提供机位' : '暂无地图坐标');
}
