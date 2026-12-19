import {parse} from './lib/csv.mjs'
import {toCents,yuan} from './lib/calc.mjs'
import {createReference} from './lib/audit.mjs'

export const key=()=>globalThis.crypto?.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')
export const cleanText=v=>String(v??'')
  .replace(/\b(?:deepseek|gemini|gpt|qwen|claude|astra|byok|local-reasoning)[\w.-]*/ig,'')
  .replace(/(?:\d+(?:\.\d+)?\s*(?:ms\b|毫秒)|\b[A-Za-z]+(?:_[A-Za-z0-9]+)+\b|[0-9a-f]{48,})/ig,'')
  .replace(/大?模型服务|大?模型|引擎/g,'智能服务').replace(/本地规则/g,'本机核算').replace(/裁决/g,'审价')
  .replace(/(?:^|\s)[PM]\d{2,}(?=[（(·\s])/g,' ').replace(/（\s*）|\(\s*\)/g,'')
export const printable=v=>cleanText(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c])
const currency=n=>Number.isSafeInteger(n)&&n>=0?'¥'+yuan(n).replace(/\B(?=(?:\d{3})+\.)/g,','):'待核对'
export const dateLabel=v=>v?new Date(v).toLocaleString('zh-CN',{hour12:false}):''

export async function staffSession($){
  const gate=$('qGate'),form=$('qAuth')
  let session
  try{
    const response=await fetch('api/enterprise/session')
    if(!response.ok)throw Error()
    session=await response.json()
  }catch{
    gate.showModal();form.querySelector('[role=alert]').textContent='无法连接账户服务，请稍后刷新。'
    return false
  }
  const signOut=()=>{
    const b=document.createElement('button')
    b.id='signOut';b.textContent='退出登录'
    b.onclick=async()=>{await fetch('api/enterprise/logout',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});location.reload()}
    document.querySelector('header nav')?.append(b)
  }
  if(!session.commercialMode&&!session.clientView)return true
  if(session.authenticated&&session.staff?.role==='staff'){signOut();return true}
  gate.oncancel=e=>e.preventDefault()
  gate.showModal()
  form.onsubmit=async e=>{
    e.preventDefault()
    const button=form.querySelector('button')
    button.disabled=true
    try{
      const name=form.elements.namedItem('name').value.trim()
      const response=await fetch('api/enterprise/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name,pin:form.elements.pin.value})})
      const data=await response.json()
      if(response.ok&&data.staff?.role==='staff')return location.reload()
      form.querySelector('[role=alert]').textContent=response.ok?'请使用商务人员账户。':'账号或登录码不正确，请再次核对。'
    }catch{form.querySelector('[role=alert]').textContent='无法连接，请稍后重试。'}
    finally{form.elements.pin.value='';button.disabled=false}
  }
  return false
}

export function quotePaper({title,number,stamp,status,rows,totals,issues=[],receipt,client=false}){
  const h=printable
  const amount=totals||{}
  const lines=rows.map((r,i)=>'<tr>'+[
    i+1,r.name,r.materialName,r.mode==='area'?r.length&&r.width?r.length+' × '+r.width:'待实测':'按件',
    r.qty,r.mode==='area'?r.areaText??'—':'—',currency(r.unitCents),currency(r.subtotalCents)
  ].map(cell=>'<td>'+h(cell)+'</td>').join('')+'</tr>').join('')
  const signature=receipt?.action==='confirm'
    ?'甲方签认　'+receipt.clientName+'　·　'+dateLabel(receipt.updatedAt)
    :client?'甲方代表签字 ____________________　　　　日期 ____________________':'制单 ____________________　　　复核 ____________________　　　日期 ____________________'
  return `<div class="paperline"><strong>蜂鸟创意</strong><span>${h(number)}　·　${h(stamp)}</span></div>
  <div class="paper-title"><h1>${h(title)}</h1><b>${h(status)}</b></div>
  <p>${client?'客户报价单':'内部核价单'}　／　明细 ${rows.length} 项　·　人民币元　·　税率 ${h(amount.taxRate??'待核')}%</p>
  <table><thead><tr><th>序号</th><th>物料 / 点位</th><th>材质</th><th>长 × 宽（米）</th><th>数量</th><th>面积（㎡）</th><th>单价</th><th>小计</th></tr></thead><tbody>${lines}</tbody></table>
  <div class="paper-summary"><div>未税小计　${currency(amount.subtotalCents)}　　 税额　${currency(amount.taxCents)}　　 <b>价税合计　${currency(amount.totalCents)}</b></div>
  <p>人民币大写　${h(amount.uppercase||'待核对')}</p></div>
  <p>按面积报价时，长 × 宽 × 数量为计费面积。各行金额四舍五入到分，未税金额汇总后统一计税。</p>
  ${issues.length?'<h2>待处理差异（'+issues.length+'）</h2><ol>'+issues.map(v=>'<li>'+h(v)+'</li>').join('')+'</ol>':''}
  <div class="paper-sign">${h(signature)}</div>`
}

// CSV 导入只替换明确列出的单价，先预览变更，确认后切换。报价中单独手填的价格保持原值。
export function priceImport({$,toast,state,apply}){
  const box=$('ratesPreview')
  $('importPrices').onclick=()=>$('ratesFile').click()
  $('downloadPrices').onclick=()=>{
    const {base}=state()
    const safe=v=>'"'+(/^\s*[=+@'-]/.test(v)?"'":'')+String(v).replaceAll('"','""')+'"'
    const csv='\ufeff编号,材质,计价,单价（元）\r\n'+base.prices.map(r=>[r.code,r.name,r.mode==='area'?'面积':'数量',yuan(r.unitCents)].map(safe).join(',')).join('\r\n')
    const a=document.createElement('a')
    a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));a.download='物料基准价表.csv'
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
  }
  $('ratesFile').onchange=async()=>{
    const file=$('ratesFile').files[0];$('ratesFile').value=''
    if(!file)return
    box.hidden=false;box.replaceChildren()
    try{
      if(file.size>2*1024*1024)throw Error('价格表不能超过 2 MB')
      const {base,q}=state()
      const [head,...rows]=parse(await file.text())
      if(!head||!/^(编号|材质编号|编码)$/.test(head[0])||!head[3]?.includes('单价')||!rows.length)throw Error('请按下载表样填报编号、材质、计价和单价。')
      const book=new Map(base.prices.map(r=>[r.code,r]))
      const edits=new Map()
      for(const [i,row] of rows.entries()){
        const [id,name,mode,v]=row.map(s=>s.trim())
        const old=book.get(id)
        if(!old||edits.has(id))throw Error('第 '+(i+2)+' 行物料编号重复或不在本表')
        if(old.name!==name||mode!==(old.mode==='area'?'面积':'数量'))throw Error('第 '+(i+2)+' 行材质或计价方式与原表不符')
        if(!/^\d+(?:\.\d{1,2})?$/.test(v))throw Error('第 '+(i+2)+' 行单价有误，请填至分')
        edits.set(id,toCents(v))
      }
      const changed=[...edits].filter(([id,n])=>book.get(id).unitCents!==n)
      if(!changed.length)throw Error('价格表与原价一致，无需更新。')
      const refQuote=structuredClone(base.quote)
      for(const r of refQuote.rows)if(edits.has(r.material))r.unitCents=edits.get(r.material)
      const ref=createReference(refQuote,base.prices)
      const next=structuredClone(q)
      let preserved=0
      for(const row of next.rows)if(edits.has(row.material)){
        if(row.unitCents===book.get(row.material).unitCents)row.unitCents=edits.get(row.material)
        else preserved++
      }
      box.innerHTML='<h3>将更新 '+changed.length+' 种基准单价</h3><ul>'+changed.map(([id,n])=>'<li>'+printable(book.get(id).name)+'　'+currency(book.get(id).unitCents)+' → '+currency(n)+'</li>').join('')+'</ul><p>与原基准不同的 '+preserved+' 行保留原报价。此处只可使用本项目有效价表。</p><button class="primary" type="button" id="applyPrices">确认应用并复算</button>'
      $('applyPrices').onclick=()=>{
        if(state().base!==base||state().q!==q)return toast('当前报价已变化，请重新导入')
        apply(next,ref)
        box.hidden=true;$('baseline').close()
      }
    }catch(e){box.textContent=cleanText(e.message)}
  }
  $('baseline').addEventListener('close',()=>{box.hidden=true;box.replaceChildren()})
}
