const supported=/^image\/(?:png|jpeg|webp|avif|heic|heif)$/i
const privateLine=/(?:\d[-.\s]?){9}|@|https?:|(?:微信|卡号|电话|手机|联系|身份证|客户|顾客|交易单号|流水号|收款码|开户行|单据编号|签名|经办人|入账账号|地址|住址)/
export function lines(text,mode){
  const rows=String(text||'').normalize('NFKC').split(/\n/).map(s=>s.trim().replace(/(?<=[\p{Script=Han}])\s+(?=[\p{Script=Han}])/gu,'').replace(/(\d)\s*\.\s*(\d)/g,'$1.$2'))
    .filter(s=>s&&!privateLine.test(mode==='ledger'?s.replace(/(\d+\.\d{1,2})\s+(?=\d+\.\d{1,2}(?:\s*元)?$)/g,'$1 元 '):s))
  if(mode==='document')return rows.join('\n')
  const items=rows.filter(s=>!/(?:合计|应付|实付|总计|小计|优惠|找零|抹零|收据|订单号|收银员|日期|单价\s*金额|电子发票|收款人|折扣)/.test(s))
  if(mode==='ledger')return ledgerRows(items).text
  return items.map(s=>{
    const hit=s.match(/^(.{1,32}?)\s*[:：…·.]*\s*[¥￥]?\s*(\d{1,6}(?:\.\d{1,2})?)\s*(?:元|块钱?)?\s*(?:[\/／](?:盒|只|袋|杯|件|个|份|张|条|套))?$/)
    if(!hit||!/\p{Script=Han}/u.test(hit[1])||/[\d¥￥]/.test(hit[1]))return ''
    const name=hit[1].replace(/[\s。'‘’“”"·…:：,，]+$/gu,'').trim()
    return name?name+' '+hit[2]+' 元':''
  }).filter(Boolean).join('，')
}
// 数量和行金额都有原文依据才提出一笔。多列时必须能用单价核回行金额。
function ledgerRows(items){
  const ok=[]
  for(const row of items){
    if(!/\d/.test(row)||!/\p{Script=Han}/u.test(row))continue
    const line=row.replace(/[¥￥]/g,' ').replace(/[。·…“”"‘’]+/g,' ').trim()
    const hit=line.match(/^([\p{Script=Han}]{1,14})\s*[:：]?\s*(\d{1,5}(?:\.\d{1,3})?)\s*(公斤|千克|斤|两|克|桶|箱|袋|板|盒|瓶|个|包|把|份)\s*(?:(\d{1,6}(?:\.\d{1,2})?)\s*(?:元\s*|\s+))?(\d{1,6}(?:\.\d{1,2})?)\s*元?$/u)
    if(!hit)continue
    const [,name,qty,unit,price,total]=hit
    if(/合计|找零|税|电话|退|赠|押金|备注|每|折|收|付款|编号|日期|运费|订单|单位|单号/.test(name))continue
    if(+qty<=0||+total<=0||price&&Math.round(+qty*Math.round(+price*100))!==Math.round(+total*100))continue
    ok.push('进了'+name.replace(/^(?:购入|采购|买了|进了|进货)/,'')+qty+unit+'花了'+total+'元')
  }
  return {text:ok.join('，'),count:ok.length}
}
const el=(tag,name,text)=>{
  const n=document.createElement(tag)
  if(name)n.className=name
  if(text)n.textContent=text
  return n
}
// 先估计横排文字的墨迹高度。价签特写和整页单据需要不同的缩放比例。
function readingCanvas(image){
  const w=image.width,h=image.height
  const px=image.getContext('2d').getImageData(0,0,w,h).data
  const rows=[]
  for(let y=0;y<h;y++){
    let min=255,max=0,changes=0,last=-1
    for(let x=0;x<w;x+=2){
      const c=(y*w+x)*4
      const value=(px[c]+2*px[c+1]+px[c+2])/4
      if(last>=0&&Math.abs(value-last)>32)changes++
      last=value;min=Math.min(min,value);max=Math.max(max,value)
    }
    rows.push(changes>=6&&max-min>60)
  }
  const sizes=[]
  let start=-1,stop=-1
  for(let y=0;y<h+4;y++){
    if(rows[y]){if(start<0)start=y;stop=y}
    else if(start>=0&&y-stop>3){
      if(stop-start>=9)sizes.push(stop-start+1)
      start=-1
    }
  }
  sizes.sort((a,b)=>a-b)
  const height=sizes[Math.floor(sizes.length/2)]
  if(!height||height<48||height>h*.8)return image
  const canvas=document.createElement('canvas'),scale=Math.max(.32,Math.round(32/height*20)/20)
  canvas.width=Math.round(image.width*scale);canvas.height=Math.round(image.height*scale)
  const context=canvas.getContext('2d')
  context.imageSmoothingQuality='high'
  context.drawImage(image,0,0,canvas.width,canvas.height)
  return canvas
}
export function scanLocal(file,{mode,apply,limit=600,prior=''}){
  const goods=mode==='goods',doc=mode==='document',ledger=mode==='ledger'
  if(!(file instanceof Blob)||!supported.test(file.type)||file.size>15*1024*1024)throw Error('请选一张 15 MB 以内的清晰图片')
  const link=el('link');link.rel='stylesheet';link.href=new URL('./local.css',import.meta.url).href
  if(!document.querySelector('link[data-scan-css]')){link.dataset.scanCss='';document.head.append(link)}
  const dialog=el('dialog','scan-check'),head=el('h2',null,goods?'核对商品和标价':doc?'核对资料文字':'核对进货明细')
  dialog.setAttribute('aria-label',head.textContent)
  const image=el('canvas'),label=el('label'),output=el('textarea'),raw=el('details'),rawText=el('pre')
  const status=el('p','scan-note','正在本机读取图片，原图不会上传。')
  status.setAttribute('role','status')
  label.textContent=goods?'商品与标价 · 请对照原图逐项检查':doc?'资料文字 · 仅将核对后的内容用于本次访谈':'进货明细 · 核对品名、数量、金额，去掉汇总行'
  output.rows=4;output.maxLength=limit;output.autocomplete='off';output.setAttribute('aria-label',label.textContent)
  output.setAttribute('data-web-ai','off');output.setAttribute('data-saig-local-only','true')
  label.append(output)
  raw.append(el('summary',null,'查看识别原文'),rawText);raw.hidden=true
  const actions=el('div','scan-actions')
  const confirmLines=el('label'),checked=el('input')
  checked.type='checkbox'
  confirmLines.append(checked,document.createTextNode(' 已核对品名、数量、漏项和实付金额'))
  if(ledger)checked.onchange=()=>check()
  function button(text,fn){const b=el('button',null,text);b.type='button';b.onclick=fn;actions.append(b);return b}
  button('取消',()=>dialog.close())
  function use(append){
    const value=output.value.trim()
    if(!value||value.length>limit)return void(status.textContent='请核对有效文字和长度。')
    if(ledger&&!checked.checked)return void(status.textContent='请先对照原图逐行核对。')
    if(!doc&&privateLine.test(value))return void(status.textContent='请去掉联系方式、卡号等个人信息。')
    const issue=apply(value,append)
    if(issue){status.textContent=issue;return}
    dialog.close()
  }
  const buttons=[]
  if(prior)buttons.push(button('替换原填写',()=>use(false)))
  buttons.push(button(prior?'追加到原填写':doc?'作为资料加入':'填入待核对',()=>use(true)))
  function check(){for(const b of buttons)b.disabled=!output.value.trim()||output.value.length>limit||ledger&&!checked.checked}
  output.oninput=()=>{checked.checked=false;check()};check()
  dialog.append(head,image,status,raw,label,actions)
  if(ledger){actions.before(confirmLines);checked.style.cssText='width:1.15em;height:1.15em;vertical-align:middle;display:inline;margin:0 4px 0 0'}
  document.body.append(dialog)
  let worker,timer
  const stop=()=>{worker?.terminate();worker=null;clearTimeout(timer)}
  dialog.onclose=()=>{stop();image.width=image.height=1;output.value='';rawText.textContent='';dialog.remove()}
  dialog.showModal()
  const failed=()=>{stop();if(dialog.open)status.textContent='暂时读不清，请对照原图填写，或换一张光线均匀、文字清晰的近照。'}
  const read=async()=>{
    const bitmap=await createImageBitmap(file)
    if(!dialog.open){bitmap.close();return}
    const scale=Math.min(1,1800/Math.max(bitmap.width,bitmap.height))
    image.width=Math.max(1,Math.round(bitmap.width*scale));image.height=Math.max(1,Math.round(bitmap.height*scale))
    const ctx=image.getContext('2d',{alpha:false})
    ctx.fillStyle='#fff';ctx.fillRect(0,0,image.width,image.height)
    ctx.drawImage(bitmap,0,0,image.width,image.height)
    bitmap.close()
    const bytes=await (await new Promise(r=>readingCanvas(image).toBlob(r,'image/png'))).arrayBuffer()
    if(!dialog.open)return
    worker=new Worker(new URL('./read.js',import.meta.url))
    timer=setTimeout(failed,30000)
    worker.onerror=failed
    worker.onmessage=({data})=>{
      stop()
      if(!dialog.open)return
      if(data.error)return failed()
      const proposed=lines(data.text,mode)
      rawText.textContent=String(data.text||'').slice(0,12000)
      raw.hidden=!rawText.textContent.trim()
      if(ledger)raw.open=true
      if(!proposed&&ledger){
        status.textContent='没有读到完整的品名、数量和行金额，请对照图中明细补写，例如「进了豆腐2斤花了8元」。'
        return
      }
      if(!proposed)return failed()
      if(!output.value)output.value=proposed
      status.textContent=proposed.length>limit?'文字较多，请精简至 '+limit+' 字。':
        goods?'本机读取完成，请核对小数点、规格及漏项。确认前不会修改店铺。':
        doc?'原图留在本机。请删去隐私信息后再加入。':'本机提取 '+proposed.split('，').length+' 行。未计汇总、折扣和无法核准的行，请对照图片补齐并核实实付。尚未入账。'
      check()
    }
    worker.postMessage(bytes,[bytes])
  }
  read().catch(failed)
}
export function scanInto(input,file,mode='goods'){
  const before=input.value
  scanLocal(file,{mode,prior:before.trim(),limit:input.maxLength>0?input.maxLength:2000,
    apply(value,append){
      if(!input.isConnected||input.disabled||input.readOnly||input.value!==before)return '原填写已变化，请关闭后重新核对。'
      const next=append&&before.trim()?before.trim()+(mode==='goods'?'，':'\n')+value:value
      if(input.maxLength>0&&next.length>input.maxLength)return '文字太多，请精简后再填入。'
      input.value=next
      input.dispatchEvent(new Event('input',{bubbles:true}))
      input.dispatchEvent(new Event('change',{bubbles:true}))
      setTimeout(()=>{if(input.isConnected)input.focus()},0)
    }})
}
