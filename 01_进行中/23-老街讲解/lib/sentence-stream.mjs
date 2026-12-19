// 保留原文和引号，逐句推送。含小数、时间或常见英文缩写时不能在词中断句。
export function sentences(text) {
  const out=[];
  let start=0;
  for(const m of text.matchAll(/(?:[。！？!?]+|[.]+(?=\s|$)|\n+)[”’」』】"']*[ \t]*/gu)){
    const end=m.index+m[0].length;
    if(m[0].startsWith('.')&&end<text.length&&/(?:\b(?:Dr|No|Mr|Mrs|Ms|St|Prof|e\.g|i\.e)|\b[A-Z])$/u.test(text.slice(start,m.index)))continue;
    if(text.slice(start,end).trim()){
      out.push(text.slice(start,end));
      start=end;
    }
  }
  if(start<text.length){
    const tail=text.slice(start);
    if(out.length&&!tail.trim())out[out.length-1]+=tail;
    else out.push(tail);
  }
  return out;
}
// Keep the legacy JSON response intact. Only emit sentences after privacy and source checks.
export async function answerStream(req,res,payload,sendJson) {
  if (!String(req.headers.accept || '').includes('application/x-ndjson') || !payload.answer || payload.blocked) {
    return sendJson(res,200,payload);
  }
  res.writeHead(200, {'Content-Type':'application/x-ndjson; charset=utf-8','Cache-Control':'no-store, no-transform',
    'X-Accel-Buffering':'no','X-Content-Type-Options':'nosniff','Vary':'Accept'});
  const lang = (payload.qa || payload).lang === 'en' ? 'en' : 'zh';
  for (const segment of sentences(payload.answer)) {
    if (res.destroyed) return;
    const voiceLang = /[\u3400-\u9fff]/.test(segment) ? 'zh' : /[a-z]{3}/i.test(segment) ? 'en' : lang;
    res.write(JSON.stringify({type:'sentence',text:segment,lang:voiceLang})+'\n');
    await new Promise(resolve => setImmediate(resolve));
  }
  if (!res.destroyed) res.end(JSON.stringify({type:'result',data:payload})+'\n');
}
