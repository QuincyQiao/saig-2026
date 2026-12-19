// Keep the legacy JSON response intact. Only emit sentences after privacy and source checks.
export async function answerStream(req,res,payload,sendJson) {
  if (!String(req.headers.accept || '').includes('application/x-ndjson') || !payload.answer || payload.blocked) {
    return sendJson(res,200,payload);
  }
  res.writeHead(200, {'Content-Type':'application/x-ndjson; charset=utf-8','Cache-Control':'no-store, no-transform',
    'X-Accel-Buffering':'no','X-Content-Type-Options':'nosniff','Vary':'Accept'});
  const lang = (payload.qa || payload).lang === 'en' ? 'en' : 'zh';
  for (const {segment} of new Intl.Segmenter(lang,{granularity:'sentence'}).segment(payload.answer)) {
    if (res.destroyed) return;
    const voiceLang = /[\u3400-\u9fff]/.test(segment) ? 'zh' : /[a-z]{3}/i.test(segment) ? 'en' : lang;
    res.write(JSON.stringify({type:'sentence',text:segment,lang:voiceLang})+'\n');
    await new Promise(resolve => setImmediate(resolve));
  }
  if (!res.destroyed) res.end(JSON.stringify({type:'result',data:payload})+'\n');
}
