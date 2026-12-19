// 纸面只使用选定版本的明细和已保存的业务记录。未约定的条款保留签订空间。
import {bill,cash} from '../design.js'
import {yuan} from '../quote27/calc.mjs'
const text=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const when=v=>v?new Date(v).toLocaleDateString('zh-CN'):'待定'
const field=(label,value)=>`<div><span>${label}</span><b>${text(value||'待双方确认')}</b></div>`
const money=cents=>text(yuan(cents))
const format=r=>r.mode==='area'?`${r.length} × ${r.width} 米`:(r.unit||'按数量')
function itemRow(r) {
  return `<tr><td>${text(r.id)}</td><td>${text(r.name)}<span>${text(r.materialName!==r.name?r.materialName:'')}</span></td><td>${text(format(r))}</td><td>${text(r.qty)}${text(r.itemUnit||r.unit||'')}</td><td>${money(r.unitCents)}</td><td>${money(r.subtotalCents)}</td></tr>`
}
// 普通页为续页小计留白，尾页为税额、人民币大写与复尺说明留白。
// 保持行号顺序，整行换页。按剩余空间比例分布，避免只有合计或一行的小尾页。
export function splitQuoteRows(heights,regular,last) {
  const cuts=[]
  let start=0,left=heights.reduce((a,b)=>a+b,0)
  while(start<heights.length-1&&left>last){
    const n=1+Math.max(1,Math.ceil((left-last)/regular))
    const target=regular*left/((n-1)*regular+last)
    let used=0,end=start
    while(end<heights.length-1&&(used<target||n===2&&left-used>last)){
      if(end>start&&used+heights[end]>regular)break
      used+=heights[end++]
    }
    cuts.push(end);start=end;left-=used
  }
  return [...cuts,heights.length]
}
function quoteSheet(q,s,part,final) {
  return `
    <table class="price-print"><colgroup><col style="width:12%"><col style="width:29%"><col style="width:18%"><col style="width:11%"><col style="width:14%"><col style="width:16%"></colgroup>
    <thead><tr><th>编号</th><th>项目 / 材质</th><th>规格 / 单位</th><th>数量</th><th>单价（元）</th><th>小计（元）</th></tr></thead><tbody>${part.map(itemRow).join('')}</tbody></table>
    ${final?`<div class="paper-sum">
      ${field('未税小计',cash(q.subtotalCents))}${field('税额 · '+s.taxRate+'%',cash(q.taxCents))}${field('含税合计',cash(q.totalCents))}
    </div><div class="paper-upper">人民币大写　<b>${text(q.uppercase)}</b></div>
    <p>面积项目按长 × 宽（高）× 数量 × 每平方米单价计算，逐行四舍五入至分。尺寸以现场复尺为准，变更后需另行确认报价。</p>`:
    `<p class="paper-turn">本页小计　${cash(part.reduce((sum,r)=>sum+r.subtotalCents,0))}　·　明细续下页</p>`}`
}
function agreement(q,s,meta,brand,receipt) {
  const account=receipt?`甲方于 ${when(receipt.signedAt)} 签收提案第 ${receipt.proposalVersion} 版，金额 ${cash(receipt.totalCents)}。`:'本版报价尚待甲方确认。'
  return `<div class="party">${field('委托方（甲方）',meta.clientName||receipt?.company)}${field('承接方（乙方）',brand.brandName)}</div>
    <div class="clauses">
    <h3>一　委托内容与范围</h3>
    <p>乙方按双方确认的布置方案及本合同所附报价明细执行。活动场地为 ${text(s.venue)}，计划 ${s.people} 人。效果图为示意，材质、规格、数量以双方签认的清单及现场复尺记录为准。</p>
    <h3>二　价款与结算</h3>
    <p>含税合同价 <strong>${cash(q.totalCents)}</strong>，人民币大写 ${text(q.uppercase)}。计入税额 ${cash(q.taxCents)}，税率 ${text(s.taxRate)}%。</p>
    <p class="paper-line">付款节点、开票信息及结算方式</p>
    <h3>三　工期与交付</h3>
    <p class="paper-line">进场、交付及撤场时间</p>
    <p>双方书面确认新增或调整的项目、工期与价款。现场点位逐一留存打卡和整改记录，由现场负责人另行进行安全检查、签署验收意见。</p>
    <h3>四　验收及补充约定</h3>
    <p>${text(account)}提案回执仅用于核对方案及金额。合同由双方签署，现场安全验收另行办理。</p>
    <p class="paper-line">验收标准、违约责任及争议处理</p><p class="paper-line">其他约定</p>
    </div>
    <div class="paper-sign"><div>甲方签字 / 盖章<br>签订日期　　　年　　月　　日</div><div>乙方签字 / 盖章<br>签订日期　　　年　　月　　日</div></div>`
}
export function makePaper({s,meta={},brand={},revision,source,receipt,mode='quote',at,history},book) {
  const q=bill(s),addAgreement=mode==='contract'
  const label=history?'历史存档':source==='示例基准价表'?'示例价 · 待核价':receipt?'已签收报价':'报价待确认'
  const frame=(page,i,count,contract=false)=>{
    return `<article class="paper-page">
      <header><div><b>${text(brand.brandName||'蜂鸟活动')}</b><span>${text(brand.contactPhone||'活动工程')}</span></div><div>${text(label)}　/　项目第 ${revision||1} 版</div></header>
      <h1>${contract?'活动布置服务合同':(addAgreement?'附件　':'')+'活动工程报价单'}</h1>
      <div class="paper-sub">${text(meta.name&&meta.id!=='default'?meta.name:s.title)}　·　${text(s.name)}</div>
      <section>${field('活动日期',meta.eventDate||'待定')}${field('场地',s.venue)}${field('宽 × 进深',s.w+' × '+s.d+' 米')}${field('预计人数',s.people+' 人')}</section>
      ${!contract?`<div class="paper-customer">委托方　${text(meta.clientName||receipt?.company||'待确认')}　　　报价依据　${text(source||'项目价目表')}</div>`:''}
      ${page}
      <footer><span>${text(meta.id==='default'?'演示样例 · ':'')}${text(s.title)}　/　${when(at||Date.now())}</span><b>${i+1}　/　${count}</b></footer>
    </article>`
  }
  let cuts
  if(book){
    // 与打印共用实际字号、列宽与页眉，按 100% A4 实测每行。手机预览缩放放到分页后。
    book.style.zoom=1
    book.innerHTML=frame(quoteSheet(q,s,q.rows,true),0,1)
    const page=book.firstElementChild,table=page.querySelector('tbody')
    const rect=e=>e.getBoundingClientRect()
    const footer=rect(page.querySelector('footer'))
    const space=parseFloat(getComputedStyle(page).minHeight)-(rect(table).top-rect(page).top)
      -(rect(page).bottom-footer.top)-24
    const tail=rect(page.querySelector('p:last-of-type')).bottom-rect(table).bottom
    cuts=splitQuoteRows(Array.from(table.rows,r=>rect(r).height),Math.max(1,space-44),Math.max(1,space-tail))
  }else{
    cuts=splitQuoteRows(q.rows.map(r=>Math.max(1,Math.ceil(String(r.name).length/14),Math.ceil(String(r.materialName||'').length/14))),13,10)
  }
  const pages=cuts.map((end,i)=>quoteSheet(q,s,q.rows.slice(cuts[i-1]||0,end),i===cuts.length-1))
  if(addAgreement)pages.unshift(agreement(q,s,meta,brand,receipt))
  return pages.map((page,i)=>frame(page,i,pages.length,addAgreement&&i===0)).join('')
}

export function renderPaper(doc,book){
  book.replaceChildren()
  book.innerHTML=makePaper(doc,book)
  if(doc.mode==='contract'){
    const page=book.firstElementChild
    const gap=page.querySelector('footer').getBoundingClientRect().top-page.querySelector('.paper-sign').getBoundingClientRect().bottom
    if(gap<16||page.offsetHeight>Math.ceil(parseFloat(getComputedStyle(page).minHeight)))page.classList.add('paper-compact')
  }
}

// 归档不改变现有的发布或审批记录。审批针对版本，不能用新版审批解锁旧报价。
export function archivePrintBlock(v,versions){
  if(!v.auditOk)return '未通过核价，仅可查阅'
  if(versions.some(r=>r.type==='strict')&&!versions.some(r=>r.type==='approval'&&r.key===v.key))return '此版未审批，仅可查阅'
  return ''
}
