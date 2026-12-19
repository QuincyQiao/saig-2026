import {cleanText,printable} from './workbench.mjs'
import {editable,simulate} from './lib/audit.mjs'
import {lineCents,yuan} from './lib/calc.mjs'
import {fromCSV} from './lib/csv.mjs'
import {parseMaterials,mergeMaterials,explain,privateText} from './lib/assistant.mjs'

const glyph=d=>'<i><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="'+d+'"/></svg></i>'
const wand=glyph('m3 18 12-12 3 3L6 21zM11 10l3 3M6 2v6M3 5h6M19 14v6m-3-3h6')
const check=glyph('M4 12l5 5L20 6')

export function startAssistant({$,api,esc,toast,options,load,state}) {
  const prompt=$('prompt'), preview=$('preview'), feed=$('feed')
  let pending=false,consent=false,talk,localInput=false
  const begin=message=>{if(!state().privateOnly&&!localInput){talk?.start();talk?.write(message)}}
  const finish=message=>{if(!state().privateOnly&&!localInput)talk?.finish(cleanText(message));else talk?.stop()}
  function expand(open) {
    $('more').hidden=feed.hidden=$('collapse').hidden=!open
    $('expand').hidden=open
    prompt.rows=open?3:1
    if(open) prompt.focus()
  }
  function defaultEngineLabel() {
    return state().privateOnly?'文件仅本机核对':options.model&&$('useAI').checked?'联网整理新需求':'本机整理'
  }
  function answer(question,message) {
    expand(true)
    const entry=document.createElement('div')
    entry.innerHTML='<strong>'+printable(question)+'</strong><p>'+printable(message)+'</p>'
    finish(message)
    feed.append(entry)
    feed.scrollTop=feed.scrollHeight
  }
  async function diagnosis(question='解读当前报价') {
    const {base,q,last}=state()
    begin('正在核对金额和差异。')
    if(!state().privateOnly&&!localInput&&base.event&&options.model&&$('useAI').checked) {
      try {
        const res=await api('assistant',{quote:q,useAI:true})
        if(state().last!==last)return finish('明细已更改，请重新核对。')
        if(res?.explanation) return answer(question,res.explanation)
      } catch {}
    }
    answer(question,explain(base,q,last))
  }
  function clearPreview() {
    preview.hidden=true
    preview.replaceChildren()
  }
  function propose(parsed) {
    const initial=state().last
    const items=parsed.rows.map(r=>{
      const spec=r.mode==='area'?r.length+' × '+r.width+' m':'计件'
      return '<li><code>'+esc(r.id||'新增')+'</code><span class="nm">'+printable(r.name)+'<small>'+esc(r.material+' · '+spec)+'</small></span>'+
        '<span class="qx">'+esc(r.qty+' × ¥'+yuan(r.unitCents))+'</span><strong>¥'+yuan(lineCents(r))+'</strong></li>'
    }).join('')
    const sum=parsed.rows.reduce((a,r)=>a+lineCents(r),0)
    const source='核对后写入报价'
    const tax=parsed.taxRate!=null?'　税率 '+parsed.taxRate+'%':''
    const pendingList=Array.isArray(parsed.pendingReview)?parsed.pendingReview:[]
    const pendingHtml=pendingList.map(p=>'<li><code>待核价</code><span class="nm">'+printable(p.name)+'<small>'+printable((p.material||'表外项')+' · '+p.reason)+'</small></span><span class="qx">'+(p.qty?esc(p.qty)+' 项':'数量待补')+'</span><strong>人工核价</strong></li>').join('')
    const notes=[...new Set([parsed.summary,parsed.fallback,...(parsed.notes||[])].filter(Boolean).map(cleanText))].join('。')
    const countLabel=parsed.rows.length+' 项'+(pendingList.length?'（另 '+pendingList.length+' 项待人工核价）':'')+tax
    preview.innerHTML='<div class="ai-card"><div class="flex ai-head"><span class="ai-label">'+wand+'AI 物料整理</span><b>'+esc(countLabel)+'</b>'+
      '<span class="src '+(parsed.source==='model'?'model':'')+'">'+esc(source)+'</span><button id="cancelEntry">取消</button></div>'+
      (items||pendingHtml?'<ul>'+items+pendingHtml+'</ul>'+(items?'<div class="ai-sum"><span>未税合计</span><strong>¥'+yuan(sum)+'</strong></div>':''):'')+
      '<p class="basis"><em>依据</em>'+esc(notes||'按本单基准价格表匹配材质、计价方式与单价')+'</p><div class="actions">'+
      (items?'<select id="mergeMode" aria-label="录入方式"><option value="merge">同编号更新，其余新增</option><option value="append">全部追加</option><option value="replace">替换整表明细</option></select>':'')+
      (items||parsed.taxRate!=null?'<button class="primary" id="applyEntry">'+check+'写入并核价</button>':'')+'</div></div>'
    preview.hidden=false
    finish((parsed.rows.length?'整理出 '+parsed.rows.length+' 项，未税合计 '+yuan(sum)+' 元。':'')+
      (pendingList.length?'另有 '+pendingList.length+' 项待核实。':parsed.rows.length?'请核对规格后写入。':notes||'请核对税率。'))
    $('cancelEntry').onclick=clearPreview
    if($('applyEntry')) $('applyEntry').onclick=()=>{
      try {
        if(state().last!==initial) {
          clearPreview()
          return toast('明细已变化，请重新解析后写入')
        }
        const {q}=state()
        const updated=mergeMaterials(q,parsed,$('mergeMode')?.value)
        clearPreview()
        prompt.value=''
        load(updated,'已录入并完成复核，可撤销',false,state().base,true,'',state().privateOnly||localInput)
        diagnosis(source+' · 已写入 '+parsed.rows.length+' 项'+tax)
      } catch(e) {toast(e.message)}
    }
  }
  async function submit(raw,localOnly=false) {
    if(pending) return
    const text=raw.trim()
    localInput=localOnly||privateText(text)
    if(!text)return diagnosis()
    const {base}=state()
    clearPreview()
    const useAI=!state().privateOnly&&!localInput&&base.event&&options.model&&$('useAI').checked
    pending=$('send').disabled=prompt.disabled=true
    $('engine').textContent='正在整理'
    try {
      if(text.startsWith('{')||/^"?点位编号"?,/.test(text)) {
        const data=text.startsWith('{')?JSON.parse(text):fromCSV(text)
        load(editable(base,data),'已在本机导入 '+data.rows.length+' 项，可撤销',false,base,true,'本机文件核对',true)
        prompt.value=''
        return diagnosis('表格核对结果')
      }
      if(!localOnly&&localInput)return answer('仅本机处理','内容可能涉及历史单据或隐私。请用导入按钮在本机核对。')
      if(/^模拟/.test(text)) {
        if(/[3三]/.test(text)&&base.event) {
          const test=simulate(base)
          test.rows.splice(3,1)
          delete test.uppercase
          load(test)
        } else $('demo').click()
        prompt.value=''
        return diagnosis(text)
      }
      if(/^(?:请|帮我)?(?:一键|自动)?(?:按基准)?修复(?:全部|差异|错漏|报价单)?$/.test(text)) {
        $('repair').click()
        prompt.value=''
        return diagnosis(text)
      }
      if(/(?:基准价格|价格表|单价表|点位清单|多少钱一平)/.test(text)) {
        $('reference').click()
        if(!text.includes('点位')) $('prices').click()
        return
      }
      if(/^(?:请|帮我)?(?:核对|审价|查错|检查|诊断|解读|为什么|哪里)|多少[?？]?$/.test(text)) {
        prompt.value=''
        return diagnosis(text)
      }
      begin('正在整理物料和尺寸。')
      let parsed
      if(useAI) {
        try {parsed=await api('assistant',{text,useAI:true})}
        catch {
          parsed={...parseMaterials(base,text),fallback:'已改用本机核算。'}
        }
      } else parsed=parseMaterials(base,text)
      if(state().base!==base) throw Error('核对基准已变化，请重新解析')
      propose(parsed)
    } catch(e) {
      answer('尚未写入',e instanceof SyntaxError?'请检查表格格式。':e.message+'。多项物料可用分号或换行分隔。')
    } finally {
      pending=$('send').disabled=prompt.disabled=false
      $('engine').textContent=defaultEngineLabel()
    }
  }
  $('expand').onclick=()=>expand(true)
  $('collapse').onclick=()=>expand(false)
  $('remote').hidden=!options.model
  $('useAI').checked=Boolean(options.model)
  $('useAI').onchange=()=>{$('engine').textContent=defaultEngineLabel()}
  $('engine').textContent=defaultEngineLabel()
  $('example').onclick=()=>{
    if(pending) return
    prompt.value='做两块签到墙，长5米，宽2.8米，每平65元；导视立牌八个，每个158元；税率6%'
    submit(prompt.value)
  }
  $('diagnose').onclick=()=>{localInput=false;return diagnosis()}
  $('clearChat').onclick=()=>{talk?.stop();localInput=false;feed.replaceChildren();prompt.value='';clearPreview()}
  $('composer').onsubmit=e=>{e.preventDefault();submit(prompt.value)}
  prompt.oninput=clearPreview
  prompt.onkeydown=e=>{
    if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing) {e.preventDefault();submit(prompt.value)}
  }
  async function fileInput(file) {
    if(!file||pending) return
    if(file.size>2097152) return toast('文件超过 2 MB')
    try {await submit(await file.text(),true)}
    catch {toast('文件读取失败')}
  }
  $('pasteFile').onclick=()=>$('textFile').click()
  $('textFile').onchange=()=>{fileInput($('textFile').files[0]);$('textFile').value=''}
  $('composer').ondragover=e=>e.preventDefault()
  $('composer').ondrop=e=>{e.preventDefault();fileInput(e.dataTransfer.files[0])}
  talk=window.SaigDialogue.setup({input:prompt,mic:$('voice'),notice:toast,send:value=>{prompt.value=value;return submit(value)},
    // Voice never imports, repairs or overwrites a quotation.
    onCall:text=>{
      if(state().privateOnly||privateText(text)){talk.stop();return toast('请仅在本机核对历史单据。')}
      localInput=false
      if(/^(取消|算了|不用了)[。！!]?$/u.test(text)){clearPreview();return answer('已取消','报价未改。')}
      if(/模拟|修复|覆盖|写入|导入|提交|发送|确认采用|^\{|点位编号,/.test(text))
        return answer('请手动核对','通话只核对需求。请在页面确认修改。')
      if(/核对|查错|审价|诊断|解释|解读|为什么|合计|税额|总价|总额/.test(text)){
        const {base,q,last}=state()
        return answer('核对当前报价',explain(base,q,last))
      }
      begin('正在整理口述需求。')
      try{propose(parseMaterials(state().base,text))}
      catch{return answer('尚未写入','请核对物料、数量和规格后再说。')}
    },
    authorize:()=>{
      if(state().privateOnly){toast('本机文件核对不使用在线听写。');return false}
      consent=consent||confirm('浏览器听写可能使用在线服务。仅描述本次新需求，请勿口述历史报价和客户资料。确认使用听写？')
      return consent
    }})
  window.addEventListener('quote:privacy',()=>{
    talk.stop();clearPreview();feed.replaceChildren();localInput=false
    $('remote').hidden=state().privateOnly||!options.model
    $('engine').textContent=defaultEngineLabel()
  })
  const params=new URLSearchParams(location.search)
  if(params.get('mode')==='simple'&&!params.has('autodemo')) expand(true)
}
