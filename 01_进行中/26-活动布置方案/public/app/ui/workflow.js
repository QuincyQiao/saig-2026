import {archivePrintBlock,renderPaper} from './paper.js'
import {cash} from '../design.js'
const $=id=>document.getElementById(id)
const date=t=>new Date(t).toLocaleString('zh-CN',{hour12:false,month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'})
const types={receipt:'甲方签收',publish:'发给甲方',approval:'报价审批',strict:'启用人工审批',safety:'现场安全验收',block:'印前拦截',release:'印前放行',revision:'方案归档'}
const headings={approval:'复核报价与方案',safety:'现场安全验收',release:'印前复核放行',correction:'确认现场整改',strict:'启用人工审批'}
const clauses={
  approval:'我已核对当前版本的业务需求、点位、物料及价格，确认可交甲方审阅。',
  safety:'我作为现场负责人已逐项检查现场安全及整改结果，确认本次验收通过。',
  release:'我已核对更换后的稿件、尺寸、清晰度及出血，确认本件可以出图。',
  correction:'我已现场核实本点位的实物与布置要求一致，确认整改完成。',
  strict:'本项目此后每次改版须人工审批，印前逐件复核。启用后不可降低要求。'
}
export function verifyDrawer(value,esc,label='验真信息'){
  return `<details class="verify"><summary>${label}</summary><span>SHA-256</span><code>${esc(value)}</code></details>`
}
export function createRecords(ctx) {
  const {esc,api,toast}=ctx
  let listSeq=0,confirmation=null,archive=[]
  const dlg=$('versionDlg'), actionDlg=$('reviewDlg')
  function manual(action,summary,fn){
    const flow=ctx.flow
    const target={key:flow.key,progressKey:flow.progress?.key}
    $('reviewTitle').textContent=headings[action]
    $('reviewText').textContent=summary
    $('reviewClause').textContent=clauses[action]
    $('reviewPerson').value='';$('reviewNote').value='';$('reviewCheck').checked=false
    $('reviewInputs').hidden=action==='strict'
    $('reviewGo').textContent=action==='strict'?'确认加严':action==='release'?'复核放行':action==='safety'?'签署验收':'确认复核'
    $('reviewErr').textContent=''
    confirmation=async()=>{
      const body={action,...target,operator:$('reviewPerson').value.trim(),note:$('reviewNote').value.trim(),confirmed:$('reviewCheck').checked}
      if(action!=='strict'&&(!body.operator||!body.note))throw Error('请填写实际复核人及依据')
      if(!body.confirmed)throw Error('请本人核实后勾选确认')
      if(fn)await fn(body)
      else{
        const result=await api('./api/t05/workflow',{...body,required:true})
        ctx.updateFlow(result)
      }
      actionDlg.close()
      if(dlg.open)await open()
      toast(headings[action]+'已记录')
    }
    actionDlg.showModal()
  }
  $('reviewGo').onclick=async e=>{
    e.target.disabled=true
    try{await confirmation?.()}catch(err){$('reviewErr').textContent=err.message}
    finally{e.target.disabled=false}
  }
  async function check(action){
    try{
      await ctx.saveNow()
      await ctx.reloadFlow()
      const f=ctx.flow
      if(action==='safety'&&!f.signed)throw Error('请先由甲方签收本版方案')
      if(action==='safety'&&(!f.progress.summary.total||f.progress.summary.total!==f.progress.summary.done))throw Error('待打卡与整改点位需先全部复核完成')
      manual(action,`第 ${f.revision} 版 · ${ctx.cur().name} · ${cash(f.totalCents)} · ${f.points} 个点位`)
    }catch(e){toast(e.message)}
  }
  async function open() {
    try{
      const seq=++listSeq
      await ctx.saveNow()
      await ctx.reloadFlow()
      const {versions}=await api('./api/t05/versions')
      if(listSeq!==seq)return
      archive=versions
      const f=ctx.flow, prog=f.progress?.summary||{}
      $('historyStatus').innerHTML=`<div><small>项目第 ${f.revision||'—'} 版</small><b>${cash(f.totalCents||0)}</b></div><div><small>报价依据</small><b>${esc(f.catalogSource||'待核价')}</b></div><div><small>甲方</small><b>${f.signed?'已签收'+(f.signed.variantName?' · '+esc(f.signed.variantName):''):'待签收'}</b></div><div><small>现场打卡</small><b>${prog.done||0} / ${prog.total||0}</b></div>`
      $('strictMode').checked=Boolean(f.strict)
      $('strictMode').disabled=Boolean(f.strict)
      $('humanApproval').hidden=!f.strict||!!f.approved
      $('approvalText').textContent=f.strict?(f.approved?'本版报价已审批':'每版发送前须审批，印前逐件复核'):'自动核价与预检，签收和验收由本人办理'
      $('safeCheck').disabled=!!f.safety
      $('safeCheck').textContent=f.safety?'现场已验收':'现场安全验收'
      $('versionRows').innerHTML=versions.map((v,i)=>{
        const earlier=versions.slice(i+1).find(x=>x.type==='revision'),change=v.type==='revision'&&earlier?v.totalCents-earlier.totalCents:0
        const sub=v.type==='revision'?`${esc(v.name)} · ${v.w} × ${v.d} 米 · ${v.people} 人 · ${v.points} 个点位 · ${v.materials} 项物料`:
          [v.variantName,v.operator||v.signerName,v.note,v.item].filter(Boolean).map(esc).join(' · ')
        const verify=v.sha256?verifyDrawer(v.sha256,esc,v.verified?'回执一致 · 查看验真':'回执有异 · 请复核'):v.input?verifyDrawer(v.input,esc,'版本验真'):''
        return `<article class="vrow"><time>${date(v.at)}</time><div><b>${v.revision?'第 '+v.revision+' 版 · '+esc(v.source):esc(types[v.type]||'项目记录')}${v.version?' · 提案第 '+v.version+' 版':''}${v.proposalVersion?' · 提案第 '+v.proposalVersion+' 版':''}</b><span>${sub}</span>${verify}</div><strong>${v.totalCents!=null?cash(v.totalCents):''}${change?`<small>${change>0?'+':''}${cash(change)}</small>`:''}</strong>${v.revision?`<button class="btn small" data-snapshot="${v.revision}">查阅</button>`:''}</article>`
      }).join('')||'<div class="empty">保存方案后可追溯版本</div>'
      if(!dlg.open)dlg.showModal()
    }catch(e){toast(e.message)}
  }
  $('versionRows').onclick=async e=>{
    const n=e.target.closest('[data-snapshot]')?.dataset.snapshot
    if(!n)return
    try{
      const {version:v}=await api('./api/t05/versions/'+n)
      const s=v.project.variants[v.project.active||0]
      $('snapshotTitle').textContent=`第 ${n} 版 · ${s.title}`
      $('snapshotBody').innerHTML=`<p>${esc(v.catalogSource)}　·　${esc(s.name)}　·　${cash(v.totalCents)}</p>
        <p>${esc(s.brief||s.venue)}</p><div class="qtable"><table><thead><tr><th>点位与材质</th><th>数量</th><th>单价</th><th>小计</th></tr></thead><tbody>${v.quote.rows.map(r=>`<tr><td>${esc(r.name)} <small>${esc(r.materialName||'')}</small></td><td>${r.qty}</td><td>${cash(r.unitCents)}</td><td>${cash(r.subtotalCents)}</td></tr>`).join('')}</tbody></table></div><p>税率 ${s.taxRate}%　·　${esc(v.quote.uppercase)}</p>
        ${verifyDrawer(v.catalogHash,esc,'价表验真')}`
      const block=archivePrintBlock(v,archive)
      $('snapshotPrint').disabled=Boolean(block)
      $('snapshotPrint').textContent=block||'打印历史报价'
      $('snapshotPrint').onclick=()=>paper('quote',v)
      $('snapshotDlg').showModal()
    }catch(err){toast(err.message)}
  }
  $('strictMode').onchange=e=>{e.target.checked=false;check('strict')}
  $('humanApproval').onclick=()=>check('approval')
  $('safeCheck').onclick=()=>check('safety')
  async function paper(mode='quote',hist=null){
    try {
      if(!hist){
        await ctx.saveNow()
        await ctx.reloadFlow()
        if(!ctx.flow.revision)throw Error('请先保存项目')
        if(!ctx.flow.auditOk)throw Error('报价与基准价不符，请先修正')
        if(ctx.flow.strict&&!ctx.flow.approved)throw Error('本版需负责人完成审批后再打印')
        if(!ctx.canPrint())throw Error('当前核价单有未同步的修改，请先核查后使用已保存的方案')
      }else{
        const {versions}=await api('./api/t05/versions')
        const block=archivePrintBlock(hist,versions)
        if(block)throw Error(block)
      }
      const f=hist||ctx.flow
      const s=hist?hist.project.variants[hist.project.active||0]:ctx.cur()
      const doc={s,meta:ctx.meta||{},brand:ctx.brand,revision:f.revision,at:f.at||f.updatedAt,receipt:f.signed,mode,source:f.catalogSource,history:!!hist}
      if(!$('paperDlg').open)$('paperDlg').showModal()
      renderPaper(doc,$('printBook'))
      $('paperTitle').textContent=mode==='contract'?'合同与报价附件':'工程报价单'
      $('paperCount').textContent='共 '+$('printBook').children.length+' 页'
      $('paperStack').scrollTop=0
      fitPaper()
    }catch(e){
      if($('paperDlg').open)$('paperDlg').close()
      toast(e.message)
    }
  }
  function fitPaper(){
    if($('paperDlg').open)$('printBook').style.zoom=Math.min(1,($('paperStack').clientWidth-16)/795)
  }
  window.addEventListener('resize',fitPaper)
  $('printReady').onclick=()=>window.print()
  return {open,check,paper,manual}
}
