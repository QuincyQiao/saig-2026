// 事件号与模块编号分离。原始标识、接口路径及审计内容均保留原样。
export function eventNumber(row) {
  if (!row) return ''
  if (row.eventNo) return row.eventNo
  const original = /^ALT-(\d{8})-(\d+)$/.exec(row.id)
  if (original) return original[1].slice(2) + '-' + original[2].padStart(3, '0')
  const created = row.auditLog?.find(e => e.action === 'created')
  if (!created || !Number.isInteger(created.seq)) return ''
  const day = new Date(Date.parse(created.at) + 8 * 3600000).toISOString().slice(2, 10).replaceAll('-', '')
  return day + '-' + String(created.seq).padStart(3, '0')
}

// 接入摘要和历史值班记录只在阅读时翻译。验签、回放和数据导出保留原始文本。
const terms = {
  pending:'待复核', confirmed:'已确认', resolved:'已处置', false_positive:'误报',
  dispatched:'已派巡', accepted:'已接单', arrived:'已到场', reported:'已回传', closed:'已结束',
  low:'关注', medium:'预警', high:'高危', critical:'危急', commander:'指挥席', patrol:'巡逻岗',
  relevant:'相关线索', irrelevant:'已排除', rejected:'已驳回', reviewed:'已复核',
  normal:'常态', local:'本地', online:'在线', offline:'离线', unknown:'未提供',
  full_mask_stay:'全脸遮挡久留', oversize_parcel:'超大包裹', excluded:'对照样例',
}
export function reading(value) {
  return String(value ?? '')
    .replace(/\b(?:deepseek|claude|gemini|gpt|qwen|astra|local-reasoning-engine|vision|resnet|yolo|mediapipe)[\w.:-]*/gi,'辅助研判')
    .replace(/(?:耗时|延时|延迟)?\s*\d+(?:\.\d+)?\s*(?:ms\b|毫秒)/gi,'')
    .replace(/\b(?:sha-?256\s*[:：=]?\s*)?[a-f0-9]{64}\b/gi,'验真摘要')
    .replace(/\bsha-?256\b/gi,'验真摘要')
    .replace(/\b[a-z]+(?:_[a-z]+)*\b/gi, k => terms[k.toLowerCase()] || (k.includes('_') ? '待核对' : k))
    .replace(/\b(CAP|PT|CAM|TR|CARD|U)-(\d+)\b/g, (_,k,v) => ({CAP:'抓拍',PT:'点位',CAM:'机位',TR:'轨迹组',CARD:'核验卡',U:'组'})[k] + ' ' + v)
    .replace(/(\d)\s*s\b/g,'$1 秒')
}

export function sampleQuery(q) {
  return String(q).replace(/\bCAM-0*(\d+)\b/g,'$1号机位')
}
