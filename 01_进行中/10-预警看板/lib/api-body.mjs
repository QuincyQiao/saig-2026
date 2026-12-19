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
