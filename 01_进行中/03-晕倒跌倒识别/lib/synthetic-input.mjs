// 先检查声明长度。分块超限时停止收集并排空剩余数据，保留连接供服务端回包。
export async function readApiBody(req, res, limit = 65536) {
  function reject(status, message) {
    // 请求未传完就回包时，该连接不能被下一次请求复用。
    if (!req.complete) res.setHeader?.('Connection', 'close');
    req.resume();
    throw Object.assign(new Error(message), { status });
  }
  if (/^multipart\/form-data\b/i.test(req.headers['content-type'] || '')) reject(415, '不接受表单上传');
  const tooLarge = () => reject(413, '请求体超过 ' + limit / 1024 + 'KB 上限');
  if (Number(req.headers['content-length']) > limit) tooLarge();
  const chunks = [];
  let size = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > limit) tooLarge();
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

export function parseJson(bytes) {
  try { return bytes.length ? JSON.parse(bytes.toString('utf8')) : {}; }
  catch { throw Object.assign(new Error('JSON 格式错误'), { status: 400 }); }
}

// 仅接受合成统计量。场景和探针文本仅作格式校验，不透传自由文本或客户端上下文。
export function syntheticMetrics(body, allowed) {
  const invalid = () => { throw Object.assign(new Error('仅支持合成样例的匿名统计量'), { status: 400 }); };
  const metrics = {};
  function visit(obj, level) {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) invalid();
    for (const [key, value] of Object.entries(obj)) {
      if (key === 'syntheticOnly' && value === true) continue;
      if (level === 0 && (key === 'input' || key === 'context')) {
        visit(value, 1);
      } else if (level < 2 && key === 'metrics') {
        visit(value, 2);
      } else if (key === 'scenario' || key === 'text') {
        if (typeof value !== 'string' || !/^[\p{Script=Han}\w ，。·-]{1,120}$/u.test(value) ||
            /base64|dataurl|image|图片|人脸|姓名|身份证|手机|电话|车牌|\d{7}|[a-z0-9]{24}/i.test(value)) invalid();
      } else if (allowed.includes(key) && Number.isFinite(value) && value >= 0 && value <= 1000000) {
        metrics[key] = value;
      } else invalid();
    }
  }
  visit(body, 0);
  return metrics;
}
