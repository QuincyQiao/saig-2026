// 企业与顾问使用同一套指标编辑器，草稿即时复算，明确保存后创建新版本。
;(function(){
  'use strict'
  const M=window.ZxMetrics,P=window.ZxPaper
  const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c])
  const key=()=>window.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)
  const value=(m,k,suffix)=>m?.complete&&m[k]!=null?M.format(m[k])+suffix:'—'
  function summary(m){
    return `<div class="zx-measures"><div><span>每月工时差</span><b>${value(m,'hours',' 小时')}</b></div><div><span>首年试点投入</span><b>${value(m,'annualCost',' 元')}</b></div><div><span>情景回报率</span><b>${m?.complete&&m.roi==null?'不适用':value(m,'roi','%')}</b></div></div>`
  }
  function fields(m){
    return M.fields.map((f,i)=>{
      const number=f.unit!==undefined
      return (i===0?'<h4>基线与来源</h4>':i===6?'<h4>试点假设</h4>':'')+
        `<label class="zx-mf${f.key==='source'?' full':''}"><span>${esc(f.label)}${number?' <small>'+esc(f.unit)+'</small>':''}</span>
        <input name="${f.key}" value="${esc(m?.values?.[f.key])}" aria-label="${esc(f.label)}" type="${number?'text':f.type||'text'}" maxlength="${f.maxLength||16}" ${number?'inputmode="'+(f.whole?'numeric':'decimal')+'"':''} placeholder="${esc(f.placeholder||'待填')}"></label>`
    }).join('')
  }
  function detail(m){
    return summary(m)+`<h4>计算依据</h4>${M.lines(m).map(line=>`<p>${P.esc(line)}</p>`).join('')}`
  }
  function form(m){
    return `<form class="zx-mform" autocomplete="off"><div class="zx-form-fields">${fields(m)}</div><aside class="zx-mcalc" aria-live="polite">${detail(m)}</aside><div class="zx-mactions"><p role="alert"></p><button class="zx-btn is-primary" type="submit">保存指标并生成新版本</button></div></form>`
  }
  function bind(parent,starting,submit,first=false){
    const target=parent.querySelector('.zx-mform'),calc=target.querySelector('.zx-mcalc'),err=target.querySelector('[role=alert]'),btn=target.querySelector('button[type=submit]')
    if(first)btn.textContent='用于本次访谈'
    let id=key(),pending=false
    const read=()=>M.calculate(Object.fromEntries(new FormData(target)),starting?.sample)
    target.oninput=()=>{
      err.textContent=''
      id=key()
      try{calc.innerHTML=detail(read());btn.disabled=false}
      catch(e){err.textContent=e.message;calc.innerHTML='<h4>请检查输入值</h4><p>'+esc(e.message)+'</p>';btn.disabled=true}
    }
    target.onsubmit=async e=>{
      e.preventDefault()
      if(pending)return
      pending=true
      try{
        const m=read()
        if(!first&&JSON.stringify(m.values)===JSON.stringify(starting?.values||{}))throw Error('指标与当前版本一致，无需重复保存。')
        if(!Object.keys(m.values).length)throw Error('请填写本次测算的指标。')
        btn.disabled=true;err.textContent='正在保存…'
        await submit(m,id)
        err.textContent=''
      }catch(error){err.textContent=error.message||'暂时无法保存，请重试'}
      finally{pending=false;btn.disabled=false}
    }
  }
  function open(m,submit,first){
    const dlg=document.createElement('dialog')
    dlg.className='zx-dialog zx-metric-dialog';dlg.id='metricDialog'
    dlg.innerHTML=`<header><div><h2>经营指标与试点测算</h2><div>${m?.sample?'虚构样例 · 仅用于演示':'未填项保留为空。测算假设不代表实际收益。'}</div></div><button class="zx-btn" type="button" data-close>返回</button></header>${form(m)}`
    document.body.append(dlg)
    dlg.querySelector('[data-close]').onclick=()=>dlg.close()
    dlg.onclose=()=>dlg.remove()
    bind(dlg,m,async(a,id)=>{await submit(a,id);dlg.close()},first)
    dlg.showModal()
  }
  function verify(rec){
    if(!/^[a-f0-9]{64}$/.test(rec?.sha256))return ''
    return `<details class="zx-verify"><summary>查看版本与验真依据</summary><p>第 ${rec.version||1} 版　·　${esc(rec.createdAt?.slice(0,10))}　·　${rec.sample?'虚构样例':'企业填报'}</p><p>访谈答案、经营指标、预算与准备度的 SHA-256 校验值</p><code>${esc(rec.sha256)}</code></details>`
  }
  window.ZxMeasurement={key,summary,detail,form,bind,open,verify}
})()
