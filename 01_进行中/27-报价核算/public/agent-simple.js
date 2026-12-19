import {cleanText,printable} from './workbench.mjs'
import {audit,editable,simulate} from './lib/audit.mjs'
import {lineCents,yuan} from './lib/calc.mjs'
import {fromCSV} from './lib/csv.mjs'
import {parseMaterials,mergeMaterials,explain,privateText,previewChange} from './lib/assistant.mjs'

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
  let prior=null
  function changePreview(text) {
    const {q,last,base}=state()
    const candidate=previewChange(base,q,text,prior?.last===last ? prior.context : null)
    if(!candidate) return false
    prior={last,context:candidate.context}
    const {changes,before,after,delta,issues,readOnly}=candidate
    const labels={qty:'数量',unitCents:'单价',taxRate:'',remove:'数量',size:'尺寸',length:'长',width:'宽'}
    const deltaText=delta===0?'含税总计不变':(delta<0?'含税少 ':'含税多 ')+yuan(Math.abs(delta))+' 元'
    const comparison=changes.map(c=>c.name+labels[c.field]+' '+c.from+' → '+c.to)
    const summary=deltaText+'，调整后 '+yuan(after.totalCents)+' 元。'
    const checkNote=issues?'试算后有 '+issues+' 处与原基准或填报值不一致，原基准、手填小计和大写均保留。':'试算后与基准一致。'
    preview.innerHTML='<div class="ai-card"><div class="flex ai-head"><span class="ai-label">'+wand+
      (readOnly?'本机试算':'改动预览')+'</span><b>'+esc(deltaText)+'</b><button id="cancelEntry">取消</button></div>'+
      '<div class="change-lines">'+comparison.map(line=>'<p>'+esc(line)+'</p>').join('')+'</div>'+
      '<div class="ai-sum"><span>含税总计</span><strong>¥'+yuan(before.totalCents)+' → ¥'+yuan(after.totalCents)+'</strong></div>'+
      '<p class="basis">税额 ¥'+yuan(before.taxCents)+' → ¥'+yuan(after.taxCents)+'。'+esc(checkNote)+'当前报价未改。</p>'+
      (readOnly?'':'<div class="actions"><button type="button" class="primary" id="applyChange">确认改动并复核</button></div>')+'</div>'
    preview.hidden=false
    begin(comparison.join('，').replaceAll('→','改成')+'。')
    finish(summary+(readOnly?'仅作试算，原报价未改。':'请核对后在页面确认。'))
    $('cancelEntry').onclick=()=>{prior=null;clearPreview()}
    if(!readOnly)$('applyChange').onclick=()=>{
      if(state().last!==last || state().base!==base || state().q!==q) {
        prior=null;clearPreview()
        return toast('报价已变，请重新试算')
      }
      clearPreview()
      prior=null
      prompt.value=''
      load(candidate.quote,'已更新并复核，可撤销',false,base,true,'',state().privateOnly)
      answer('已更新 '+changes.length+' 项',summary+checkNote)
    }
    return true
  }
  function propose(parsed) {
    prior=null
    const initial=state().last
    const items=parsed.rows.map(r=>{
      const spec=r.mode==='area'?r.length+' × '+r.width+' m':'计件'
      return '<li><code>'+esc(r.id||'新增')+'</code><span class="nm">'+printable(r.name)+'<small>'+esc(r.material+' · '+spec)+'</small></span>'+
        '<span class="qx">'+esc(r.qty+' × ¥'+yuan(r.unitCents))+'</span><strong>¥'+yuan(lineCents(r))+'</strong></li>'
    }).join('')
    const sum=parsed.rows.reduce((a,r)=>a+lineCents(r),0)
    const source=parsed.source==='model'?'AI 匹配 · 本机复算':'本机整理'
    const tax=parsed.taxRate!=null?'　税率 '+parsed.taxRate+'%':''
    const pendingList=Array.isArray(parsed.pendingReview)?parsed.pendingReview:[]
    const pendingHtml=pendingList.map(p=>'<li><code>待核价</code><span class="nm">'+printable(p.name)+'<small>'+printable((p.material||'表外项')+' · '+p.reason)+'</small></span><span class="qx">'+(p.qty?esc(p.qty)+' 项':'数量待补')+'</span><strong>人工核价</strong></li>').join('')
    const notes=[...new Set([parsed.fallback,...(parsed.notes||[])].filter(Boolean).map(cleanText))].join('。')
    const countLabel=parsed.rows.length+' 项'+(pendingList.length?'（另 '+pendingList.length+' 项待人工核价）':'')+tax
    preview.innerHTML='<div class="ai-card"><div class="flex ai-head"><span class="ai-label">'+wand+'AI 物料整理</span><b>'+esc(countLabel)+'</b>'+
      '<span class="src '+(parsed.source==='model'?'model':'')+'">'+esc(source)+'</span><button id="cancelEntry">取消</button></div>'+
      (items||pendingHtml?'<ul>'+items+pendingHtml+'</ul>'+(items?'<div class="ai-sum"><span>未税合计</span><strong>¥'+yuan(sum)+'</strong></div>':''):'')+
      '<div class="change-lines" id="entryImpact" role="status"></div>'+
      '<p class="basis"><em>依据</em>'+esc(notes||'按本单基准价格表匹配材质、计价方式与单价')+'</p><div class="actions">'+
      (items?'<select id="mergeMode" aria-label="录入方式"><option value="merge">同编号更新，其余新增</option><option value="append">全部追加</option><option value="replace">替换整表明细</option></select>':'')+
      (items||parsed.taxRate!=null?'<button class="primary" id="applyEntry">'+check+'写入并核价</button>':'')+'</div></div>'
    preview.hidden=false
    const impact=$('entryImpact'), apply=$('applyEntry'), mode=$('mergeMode')
    function showImpact() {
      impact.hidden=!apply
      if(!apply)return
      const {q,base,last}=state()
      try {
        if(last!==initial)throw Error('明细已变化，请重新解析')
        const proposal=mergeMaterials(q,parsed,mode?.value)
        const projected=audit(base,proposal)
        const messages=[]
        if(mode?.value==='replace')messages.push('将整表 '+q.rows.length+' 行替换为 '+proposal.rows.length+' 行。')
        if(mode?.value==='merge'){
          const shared=parsed.rows.filter(r=>r.id&&q.rows.some(prev=>r.id===prev.id))
          if(shared.length)messages.push('将更新 '+shared.map(r=>r.id).join('、')+'，其余新增。')
          for(const r of shared) {
            const prev=q.rows.find(a=>a.id===r.id)
            if(prev.unitCents!==r.unitCents&&Number.isSafeInteger(prev.unitCents)&&prev.unitCents>=0)
              messages.push(r.name+' 单价 ¥'+yuan(prev.unitCents)+' → ¥'+yuan(r.unitCents)+'。')
          }
        }
        if(pendingList.length)messages.push('待核价项未计入。')
        if(!projected.computed) throw Error('整单有无效数值，请先核对原表')
        const total=projected.computed.totalCents, diff=total-(last.computed?.totalCents||0)
        messages.push('写入后含税 ¥'+yuan(total)+(last.computed?(diff===0?'，金额不变':'，比当前'+(diff>0?'多':'少')+' ¥'+yuan(Math.abs(diff))):'')+'。')
        if(projected.issues.length)messages.push('与基准或填报值有 '+projected.issues.length+' 处差异。')
        impact.textContent=messages.join('')
        apply.disabled=false
      } catch(e){apply.disabled=true;impact.textContent=e.message}
    }
    if(mode)mode.onchange=showImpact
    showImpact()
    finish((parsed.rows.length?'整理出 '+parsed.rows.length+' 项，未税合计 '+yuan(sum)+' 元。':'')+
      (pendingList.length?'另有 '+pendingList.length+' 项待核实。':parsed.rows.length?'请核对规格后写入。':notes||'请核对税率。'))
    $('cancelEntry').onclick=()=>{prior=null;clearPreview()}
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
  // 本机结果立即可用。在线核对只附在发起它的这次预览上。
  async function organize(text,online) {
    const {base,last}=state()
    let local
    try{local=parseMaterials(base,text)}
    catch(e){if(!online)throw e}
    if(local)propose(local)
    if(!online)return
    const marker=document.createElement('div')
    marker.className='material-review'
    marker.setAttribute('role','status')
    marker.textContent=local?'可先核对本机结果。AI 正在比对物料和价目表…':'AI 正在核对新需求，原报价未改…'
    preview.hidden=false
    preview.prepend(marker)
    const valid=()=>preview.contains(marker)&&state().base===base&&state().last===last&&!state().privateOnly
    let other
    try{other=await api('assistant',{text,useAI:true,comparePreview:true})}
    catch{other=null}
    if(!valid()){
      if(preview.contains(marker))marker.textContent='原表已改变，请重新核对。'
      return
    }
    if(other?.source!=='model'){
      if(local){marker.textContent='未取得 AI 补充结果，以下为本机计算。';return}
      marker.remove()
      if(other?.rows?.length || other?.pendingReview?.length)return propose(other)
      return answer('尚未写入','暂未匹配，请补充物料名称、件数或实测长宽。')
    }
    if(!local){marker.remove();propose(other);return}
    const key=item=>[item.id,item.name,item.material,item.mode,item.length,item.width,item.qty,item.unitCents].join('/')
    const shape=p=>JSON.stringify([p.rows.map(key).sort(),p.taxRate??null])
    const same=shape(other)===shape(local)&&!other.pendingReview?.length
    const render=(selected,alternate)=>{
      if(!valid())return
      propose(selected)
      preview.prepend(marker)
      compare(alternate,selected)
    }
    function compare(candidate,current) {
      const button=document.createElement('button')
      button.type='button'
      button.textContent=current===local?'查看 AI 结果':'返回本机结果'
      button.onclick=()=>render(candidate,current)
      const n=other.pendingReview?.length||0
      marker.replaceChildren(same?'AI 与本机的物料、规格和金额一致。':
        '两份结果有差异。AI 匹配 '+other.rows.length+' 项'+(n?'，另有 '+n+' 项待核对':'')+'。请对照原话选择。',button)
    }
    compare(other,local)
  }

  async function submit(raw,localOnly=false,spoken=false) {
    if(pending) return
    const text=raw.trim()
    localInput=localOnly||privateText(text)
    if(!text)return diagnosis()
    if(spoken && /模拟|修复|覆盖|写入|导入|提交|发送|确认采用|^\{|点位编号,/.test(text.replace(/(?:不|别)写入/g,'')))
      return answer('请手动核对','语音只做预览。请在页面确认修改。')
    const {base,last}=state()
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
      if(/^(取消|算了|不要改|不用了)[。！!]?$/u.test(text)){prior=null;return answer('已取消','报价未改。')}
      if(changePreview(text))return
      prior=null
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
      if(useAI) {
        // 允许在等待期间继续改口或取消。不替换仍在核对的版本。
        void organize(text,true).catch(()=>{if(state().last===last&&prompt.value.trim()===text)answer('尚未写入','请核实物料规格。')})
      } else await organize(text,false)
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
  $('useAI').onchange=()=>{clearPreview();$('engine').textContent=defaultEngineLabel()}
  $('engine').textContent=defaultEngineLabel()
  $('example').onclick=()=>{
    if(pending) return
    prompt.value='做两块签到墙，长5米，宽2.8米，每平65元；导视立牌八个，每个158元；税率6%'
    submit(prompt.value)
  }
  $('diagnose').onclick=()=>{localInput=false;return diagnosis()}
  $('clearChat').onclick=()=>{talk?.stop();prior=null;localInput=false;feed.replaceChildren();prompt.value='';clearPreview()}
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
  talk=window.SaigDialogue.setup({input:prompt,mic:$('voice'),notice:toast,send:value=>{prompt.value=value;return submit(value,false,true)},
    // Voice never imports, repairs or overwrites a quotation.
    onCall:async text=>{
      if(state().privateOnly||privateText(text)){talk.stop();return toast('请仅在本机核对历史单据。')}
      localInput=false
      if(/^(取消|算了|不用了)[。！!]?$/u.test(text)){prior=null;clearPreview();return answer('已取消','报价未改。')}
      if(/模拟|修复|覆盖|写入|导入|提交|发送|确认采用|^\{|点位编号,/.test(text))
        return answer('请手动核对','通话只核对需求。请在页面确认修改。')
      if(pending)return answer('请稍候','上一条仍在核对中。')
      clearPreview()
      try{if(changePreview(text))return}
      catch(e){return answer('尚未写入',e.message)}
      prior=null
      if(/核对|查错|审价|诊断|解释|解读|为什么|合计|税额|总价|总额/.test(text)){
        const {base,q,last}=state()
        return answer('核对当前报价',explain(base,q,last))
      }
      begin('正在整理口述需求。')
      try{await organize(text,Boolean(state().base.event&&options.model&&$('useAI').checked))}
      catch{return answer('尚未写入','请核对物料、数量和规格后再说。')}
    },
    authorize:()=>{
      if(state().privateOnly){toast('本机文件核对不使用在线听写。');return false}
      consent=consent||confirm('浏览器听写可能使用在线服务。仅描述本次新需求，请勿口述历史报价和客户资料。确认使用听写？')
      return consent
    }})
  window.addEventListener('quote:privacy',()=>{
    talk.stop();prior=null;clearPreview();feed.replaceChildren();localInput=false
    $('remote').hidden=state().privateOnly||!options.model
    $('engine').textContent=defaultEngineLabel()
  })
  const params=new URLSearchParams(location.search)
  if(params.get('mode')==='simple'&&!params.has('autodemo')) expand(true)
}
