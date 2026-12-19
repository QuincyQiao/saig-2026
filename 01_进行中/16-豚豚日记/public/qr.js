(function (root) {
  'use strict';
  const ECC_PER_BLOCK_M = [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26];
  const NUM_BLOCKS_M = [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5];
  const FORMAT_BITS_M = 0;

  function rawDataModules(ver) {
    let r = (16 * ver + 128) * ver + 64;
    if (ver >= 2) {
      const n = Math.floor(ver / 7) + 2;
      r -= (25 * n - 10) * n - 55;
      if (ver >= 7) r -= 36;
    }
    return r;
  }
  function dataCodewords(ver) {
    return Math.floor(rawDataModules(ver) / 8) - ECC_PER_BLOCK_M[ver] * NUM_BLOCKS_M[ver];
  }
  function gfMul(x, y) {
    let z = 0;
    for (let i = 7; i >= 0; i--) {
      z = (z << 1) ^ ((z >>> 7) * 0x11d);
      z ^= ((y >>> i) & 1) * x;
    }
    return z & 0xff;
  }
  function rsDivisor(degree) {
    const res = new Array(degree).fill(0);
    res[degree - 1] = 1;
    let root = 1;
    for (let i = 0; i < degree; i++) {
      for (let j = 0; j < res.length; j++) {
        res[j] = gfMul(res[j], root);
        if (j + 1 < res.length) res[j] ^= res[j + 1];
      }
      root = gfMul(root, 0x02);
    }
    return res;
  }
  function rsRemainder(data, div) {
    const res = new Array(div.length).fill(0);
    for (const b of data) {
      const factor = b ^ res.shift();
      res.push(0);
      div.forEach((coef, i) => { res[i] ^= gfMul(coef, factor); });
    }
    return res;
  }
  function utf8(text) {
    return Array.from(new TextEncoder().encode(text));
  }
  function alignmentPositions(ver) {
    if (ver === 1) return [];
    const n = Math.floor(ver / 7) + 2;
    const size = ver * 4 + 17;
    const step = Math.ceil((ver * 4 + 4) / (n * 2 - 2)) * 2;
    const res = [6];
    for (let pos = size - 7; res.length < n; pos -= step) res.splice(1, 0, pos);
    return res;
  }
  function encodeQr(text) {
    const bytes = utf8(text);
    let ver = 0;
    for (let v = 1; v <= 10; v++) {
      const ccBits = v <= 9 ? 8 : 16;
      if (4 + ccBits + bytes.length * 8 <= dataCodewords(v) * 8) { ver = v; break; }
    }
    if (!ver) throw new RangeError('二维码内容过长');
    const size = ver * 4 + 17;
    const capBits = dataCodewords(ver) * 8;
    const bits = [];
    const put = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
    put(0b0100, 4);
    put(bytes.length, ver <= 9 ? 8 : 16);
    for (const b of bytes) put(b, 8);
    put(0, Math.min(4, capBits - bits.length));
    put(0, (8 - (bits.length % 8)) % 8);
    for (let pad = 0xec; bits.length < capBits; pad ^= 0xec ^ 0x11) put(pad, 8);
    const data = [];
    for (let i = 0; i < bits.length; i += 8) data.push(bits.slice(i, i + 8).reduce((a, b) => (a << 1) | b, 0));

    const numBlocks = NUM_BLOCKS_M[ver];
    const eccLen = ECC_PER_BLOCK_M[ver];
    const rawCw = Math.floor(rawDataModules(ver) / 8);
    const numShort = numBlocks - (rawCw % numBlocks);
    const shortLen = Math.floor(rawCw / numBlocks);
    const div = rsDivisor(eccLen);
    const blocks = [];
    for (let i = 0, k = 0; i < numBlocks; i++) {
      const dat = data.slice(k, k + shortLen - eccLen + (i < numShort ? 0 : 1));
      k += dat.length;
      const ecc = rsRemainder(dat, div);
      if (i < numShort) dat.push(0);
      blocks.push(dat.concat(ecc));
    }
    const codewords = [];
    for (let i = 0; i < blocks[0].length; i++) {
      blocks.forEach((blk, j) => {
        if (i !== shortLen - eccLen || j >= numShort) codewords.push(blk[i]);
      });
    }
    const mod = Array.from({ length: size }, () => new Array(size).fill(false));
    const fn = Array.from({ length: size }, () => new Array(size).fill(false));
    const setF = (x, y, dark) => { mod[y][x] = dark; fn[y][x] = true; };
    for (let i = 0; i < size; i++) { setF(6, i, i % 2 === 0); setF(i, 6, i % 2 === 0); }
    for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) {
      for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
        const x = cx + dx, y = cy + dy;
        if (x < 0 || y < 0 || x >= size || y >= size) continue;
        const d = Math.max(Math.abs(dx), Math.abs(dy));
        setF(x, y, d !== 2 && d !== 4);
      }
    }
    const al = alignmentPositions(ver);
    al.forEach((ax, i) => al.forEach((ay, j) => {
      if ((i === 0 && j === 0) || (i === 0 && j === al.length - 1) || (i === al.length - 1 && j === 0)) return;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) setF(ax + dx, ay + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }));
    const drawFormat = (mask) => {
      const d = (FORMAT_BITS_M << 3) | mask;
      let rem = d;
      for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
      const b = ((d << 10) | rem) ^ 0x5412;
      const bit = (i) => ((b >>> i) & 1) === 1;
      for (let i = 0; i <= 5; i++) setF(8, i, bit(i));
      setF(8, 7, bit(6)); setF(8, 8, bit(7)); setF(7, 8, bit(8));
      for (let i = 9; i < 15; i++) setF(14 - i, 8, bit(i));
      for (let i = 0; i < 8; i++) setF(size - 1 - i, 8, bit(i));
      for (let i = 8; i < 15; i++) setF(8, size - 15 + i, bit(i));
      setF(8, size - 8, true);
    };
    drawFormat(0);
    if (ver >= 7) {
      let rem = ver;
      for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
      const b = (ver << 12) | rem;
      for (let i = 0; i < 18; i++) {
        const bit = ((b >>> i) & 1) === 1;
        const a = size - 11 + (i % 3), c = Math.floor(i / 3);
        setF(a, c, bit); setF(c, a, bit);
      }
    }
    let idx = 0;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let vert = 0; vert < size; vert++) {
        for (let j = 0; j < 2; j++) {
          const x = right - j;
          const upward = ((right + 1) & 2) === 0;
          const y = upward ? size - 1 - vert : vert;
          if (!fn[y][x] && idx < codewords.length * 8) {
            mod[y][x] = ((codewords[idx >>> 3] >>> (7 - (idx & 7))) & 1) === 1;
            idx++;
          }
        }
      }
    }
    const maskFn = [
      (x, y) => (x + y) % 2 === 0,
      (x, y) => y % 2 === 0,
      (x) => x % 3 === 0,
      (x, y) => (x + y) % 3 === 0,
      (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
      (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
      (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
      (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
    ];
    const applyMask = (m) => {
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!fn[y][x] && maskFn[m](x, y)) mod[y][x] = !mod[y][x];
    };
    let best = 0, bestScore = Infinity;
    for (let m = 0; m < 8; m++) {
      applyMask(m); drawFormat(m);
      const s = penalty(mod, size);
      if (s < bestScore) { bestScore = s; best = m; }
      applyMask(m);
    }
    applyMask(best); drawFormat(best);
    return { size, version: ver, mask: best, modules: mod };
  }
  function penalty(m, size) {
    let score = 0;
    for (let pass = 0; pass < 2; pass++) {
      for (let a = 0; a < size; a++) {
        let run = 1;
        for (let b = 1; b <= size; b++) {
          const cur = b < size ? (pass ? m[b][a] : m[a][b]) : null;
          const prev = pass ? m[b - 1][a] : m[a][b - 1];
          if (cur === prev) run++;
          else { if (run >= 5) score += run - 2; run = 1; }
        }
      }
    }
    for (let y = 0; y < size - 1; y++) for (let x = 0; x < size - 1; x++) {
      const c = m[y][x];
      if (c === m[y][x + 1] && c === m[y + 1][x] && c === m[y + 1][x + 1]) score += 3;
    }
    let dark = 0;
    for (const row of m) for (const v of row) if (v) dark++;
    const total = size * size;
    score += Math.floor(Math.abs(dark * 20 - total * 10) / total) * 10;
    return score;
  }
  function qrSvg(text, opts) {
    const o = opts || {};
    const border = o.border ?? 3;
    const color = o.color || '#1c1a17';
    const background = o.background || '#ffffff';
    const label = o.label || '';
    const { size, modules } = encodeQr(text);
    const dim = size + border * 2;
    let d = '';
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (modules[y][x]) d += `M${x + border} ${y + border}h1v1h-1z`;
    const aria = label ? ` role="img" aria-label="${String(label).replace(/"/g, '')}"` : '';
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dim} ${dim}" shape-rendering="crispEdges"${aria}><rect width="${dim}" height="${dim}" fill="${background}"/><path d="${d}" fill="${color}"/></svg>`;
  }
  root.SAIG_QR_SVG = qrSvg;
})(typeof window !== 'undefined' ? window : globalThis);

/* Use a separate room credential for each device. Never put it in a URL. */
if(typeof window!=='undefined'&&typeof document!=='undefined')window.SAIGRelay=(()=>{
 const slot='campus-link:'+new URL('./',document.baseURI).pathname;
 const ticket=location.hash.match(/^#join=([\w-]{32})$/)?.[1];
 if(ticket)history.replaceState(null,'',location.pathname+location.search);
 const generate=()=>Array.from(crypto.getRandomValues(new Uint8Array(24)),b=>b.toString(16).padStart(2,'0')).join('');
 let key=ticket?generate():sessionStorage.getItem(slot)||localStorage.getItem(slot)||generate();
 let identity;
 async function link(data){
  const response=await fetch('./api/link',{method:'POST',headers:{'Content-Type':'application/json','X-Room-Key':key},body:JSON.stringify(data)});
  const result=await response.json();
  if(!response.ok)throw Error(typeof result.error==='string'?result.error:'无法连接，请重新打开邀请。');
  return result;
 }
 function locked(message){
  const box=document.createElement('main'),h=document.createElement('h2'),p=document.createElement('p');
  h.textContent='请使用有效邀请';p.textContent=message||'当前设备没有访问权限。';
  box.className='link-locked';box.append(h,p);document.body.replaceChildren(box);
 }
 async function enter(){
  identity=await link(ticket?{action:'join',ticket}:{action:'open'});
  if(identity.role==='desk')localStorage.setItem(slot,key);else sessionStorage.setItem(slot,key);
  return identity;
 }
 async function request(path,options={}){
  const u=new URL(path,document.baseURI);
  if(u.origin!==location.origin)throw Error('只支持本房间操作');
  const headers=new Headers(options.headers||{});
  headers.set('X-Room-Key',key);
  return fetch(u,{...options,headers,redirect:'error'});
 }
 // EventSource 不支持自定义请求头，使用相同事件格式读取流，不把手机凭据暴露给网关日志。
 function events(path){
  const bus=new EventTarget(),controller=new AbortController();
  let retry;
  bus.close=()=>{clearTimeout(retry);controller.abort();bus.readyState=2};
  async function run(){
   bus.readyState=0;
   try{
    const r=await request(path,{signal:controller.signal,headers:{Accept:'text/event-stream'}});
    if(r.status===403){bus.close();locked('接力已结束或已在其他设备接续。');return}
    if(!r.ok||!r.headers.get('content-type')?.includes('text/event-stream'))throw Error();
    bus.readyState=1;const e=new Event('open');bus.dispatchEvent(e);bus.onopen?.(e);
    const reader=r.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer='';
    while(!controller.signal.aborted){
     const {done,value}=await reader.read();if(done)break;
     buffer+=value;
     let boundary;
     while((boundary=/\r?\n\r?\n/.exec(buffer))){
      const packet=buffer.slice(0,boundary.index);buffer=buffer.slice(boundary.index+boundary[0].length);
      const lines=packet.split(/\r?\n/),data=lines.filter(x=>x.startsWith('data:')).map(x=>x.slice(5).trimStart()).join('\n');
      if(!data)continue;
      const type=lines.find(x=>x.startsWith('event:'))?.slice(6).trim()||'message';
      const ev=new MessageEvent(type,{data,lastEventId:lines.find(x=>x.startsWith('id:'))?.slice(3).trim()||''});
      bus.dispatchEvent(ev);if(type==='message')bus.onmessage?.(ev);
     }
    }
   }catch{}
   if(!controller.signal.aborted){bus.readyState=0;const e=new Event('error');bus.dispatchEvent(e);bus.onerror?.(e);if(!controller.signal.aborted)retry=setTimeout(run,1450)}
  }
  run();return bus;
 }
 const invite=async seats=>(await link({action:'issue',seats})).tickets;
 async function end(){await link({action:'end'});location.reload()}
 return {request,events,enter,invite,end,locked,get identity(){return identity}};
})();
