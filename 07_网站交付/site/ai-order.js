(() => {
  'use strict';
  const ai = window.saigAI;
  const id = String(ai?.id);
  if (!['11', '17', '30'].includes(id)) return;
  if (id === '30' && new URLSearchParams(location.search).get('view') === 'customer') return;

  const q = selector => document.querySelector(selector);
  if (id === '11') return installMeal();
  const compact = text => text.normalize('NFKC').replace(/[\s\p{Cf}]/gu, '');

  function checkPrivacy(text) {
    const s = compact(text);
    const flat = s.replace(/[\p{P}\p{S}]/gu, '');
    if (/@|https?:|www\.|(?:[\d零〇一二两三四五六七八九幺][.()\-、,]*){7}/i.test(s) ||
        /姓名|我叫|本人叫|同学|学生|学号|学校|班级|学院|宿舍|寝室|房间|门牌|\d室|住址|家庭地址|身份证|证件|护照|电话|手机|联系|微信|邮箱|邮件|座机|收件人|收货人|收货地址|银行卡|支付宝|转账|付款码|QQ|WeChat|加我|私信|studentid|passport|email/i.test(flat) ||
        /我是(?!阿禾|小川|阿原|青禾|老周|小乔|摊主|店主|做|卖|开|一个|一名)/.test(flat)) {
      throw Error('请移除姓名、联系方式和个人资料，仅使用虚构的演示内容。');
    }
  }

  function checkProducts(line, original) {
    const items = line.replace(/[。.]$/, '').split(/[，,、；;]/);
    const before = Array.from(compact(original).matchAll(/¥(\d+(?:\.\d+)?)|(\d+(?:\.\d+)?)(?:元|块)|免费(?![^,、。;]*\d元)/g),
      m => Number(m[1] || m[2] || 0));
    const after = items.map(item => {
      const m = compact(item).match(/^(.+?)(\d+(?:\.\d{1,2})?)元$/);
      if (!m || !/\p{L}/u.test(m[1]) || /[\d.\-−]$|\d元/.test(m[1])) return NaN;
      return Number(m[2]);
    });
    if (items.length < 3 || items.length > 6 || after.some(n => !Number.isFinite(n) || n > 999999) ||
        (before.length && before.join() !== after.join())) {
      throw Error('请核对 3 至 6 件商品及原价，每件写成“商品名（规格）数字元”，用逗号分隔。');
    }
  }

  function mount() {
    // #17 放在顾客表单的输入行下方。#30 保留 #go 为建店表单内的首个按钮。
    const anchor = q(id === '17' ? '#c-ask .ask-box' : '#desk > .row');
    if (!anchor || anchor.dataset.webAiButton) return;
    const fields = id === '30' ? ['#who', '#what', '#where'].map(q) : [q('#c-q')];
    if (fields.some(el => !el)) return;
    let original, checked;
    function read() {
      const values = fields.map(el => el.value);
      checked = null;
      const text = values.map(value => value.trim()).join('\n').trim();
      if (!text) throw Error('请先填写模拟内容。');
      if (text.length > 1000) throw Error('请将内容精简至 1000 字以内。');
      checkPrivacy(text);
      original = values;
      return { text };
    }

    async function validate(result) {
      if (typeof result !== 'string' || !result.trim()) throw Error('未取得可用的整理结果，请补充内容。');
      const lines = result.trim().split(/\r?\n/).map(line => line.trim());
      if (lines.length !== fields.length || lines.some((line, i) => !line || line.length > fields[i].maxLength ||
          /[<>`]|^(?:[-*#]|\d+[、.．](?!\d)|第[一二三]句|(?:身份|商品|地点|时间)[:：])/.test(line))) {
        throw Error(id === '30' ? '需要三行完整的建店资料，每行不超过 600 字。' : '请整理成符合输入框长度的一句话。');
      }
      checkPrivacy(result);
      // 复用原 app.js 已加载的同一模块，沿用当前演示房间的路径和规则。
      if (id === '17') {
        const { sanitizeCopy } = await import(new URL('./lib/redline.mjs', document.baseURI).href);
        if (!sanitizeCopy(result).ok || /已下单|提交订单|加入购物车|功效/.test(result)) {
          throw Error('仅支持客观的菜单问句，请去掉极限词、功效或评价话术。');
        }
      }
      if (id === '30') {
        const { inspect } = await import(new URL('./compliance.mjs', document.baseURI).href);
        if (lines.some(line => inspect(line).count)) throw Error('商品描述含夸大表述，请改用客观的模拟资料。');
        checkProducts(lines[1], original.join('\n'));
      }
      checked = { result, lines };
    }

    async function apply(result) {
      if (!checked || checked.result !== result) await validate(result);
      if (!anchor.isConnected || fields.some((el, i) => !el.isConnected || el.value !== original[i])) {
        throw Error('页面或原内容已变化，请重新整理。');
      }
      fields.forEach((el, i) => { el.value = checked.lines[i]; });
      fields[0].dispatchEvent(new Event('input', { bubbles: true }));
    }

    const label = { '17': 'AI 整理菜单提问', '30': 'AI 整理开店三句话' }[id];
    ai.add({ anchor, label, read, validate, apply });
  }

  function installMeal(){
    let decision=null, thinking='', hint='', failedCloud=false
    const instant=typeof dispatchRequest==='function'
    const localDemo=()=>window.__SAIG_DEMO__?.isRunning()&&!window.__SAIG_DEMO__.supportsMealAI
    const minFor=id=>(s.rules?.[id]||person(id).rules).min
    const byRoute=(a,b)=>a.meters-b.meters || person(b.id).credit-person(a.id).credit
    const rank=id=>decision?.plans.findIndex(p=>p.id===id)??-1
    const offerFor=id=>decision?.plans.find(p=>p.id===id && Number.isInteger(p.units) &&
     p.units>=(s.handoff==='fixed'?s.task.budget:minFor(id)) && p.units<=s.task.budget && typeof p.arrival==='string' &&
     /^([01]\d|2[0-3]):[0-5]\d$/.test(p.arrival) && p.arrival>=match(id).earliest && p.arrival<=s.task.deadline)
    function candidates(){
     const list=available()
     if(!decision)return list
     return list.sort((a,b)=>(rank(a.id)<0?99:rank(a.id))-(rank(b.id)<0?99:rank(b.id))||byRoute(a,b))
    }
    function suggested(m){
     return offerFor(m.id)||{units:s.handoff==='budget'?minFor(m.id):s.task.budget,arrival:s.task.deadline}
    }
    async function askMeal(mode,input){
     const res=await fetch('/saig26/ai/11',{method:'POST',headers:{'Content-Type':'application/json'},
       body:JSON.stringify({text:mode+'\n'+input,consent:true}),signal:AbortSignal.timeout(25000)})
     if(res.status===422)throw Object.assign(new Error('请只用虚拟菜单、园区和积分，去掉私人信息或菜单外的内容。'),{invalid:true})
     if(!res.ok)throw Error('暂时无法推荐')
     const data=await res.json()
     if(!data.model||data.model==='local-reasoning-engine')throw Error('暂时无法推荐')
     return data
    }
    async function chooseHelper(){
     const {deadline,budget}=s.task
     const rows=available().map(m=>{
      const p=person(m.id)
      return [Number(m.id.slice(1)),m.meters,m.earliest,p.credit,minFor(m.id),['顺路就好','看行程','很乐意'].indexOf(p.willingness)]
     })
     if(!rows.length||!decision.cloud)return
     thinking='正在比较 '+rows.length+' 位合适同学的路程、信用和意愿…'
     render()
     try{
      const data=await askMeal('顺路推荐',JSON.stringify([decision.priority,decision.ceiling,budget,deadline,rows]))
      decision.plans=data.plans.filter(({id,arrival,units})=>{
       const m=match(id)
       return m?.pass&&!m.declined&&Number.isInteger(units)&&units>=(decision.ceiling?minFor(id):budget)&&units<=budget&&
         typeof arrival==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(arrival)&&arrival>=m.earliest&&arrival<=deadline
      })
     }catch{decision.plans=[]}
    }
    function progress(){
     return `<div class="ai-work" role="status"><i></i><b>${thinking}</b></div>`
    }
    function matching(){
     const list=candidates(),m=list[0],t=s.task
     if(thinking)return say('已整理好'+t.meal+'的需求，已匿名询问附近 24 只豚豚。')+progress()
     if(!m)return say('暂时没人能接单，试试换个时间或调整需求吧。')+btn('back','修改需求')
     const p=person(m.id),plan=suggested(m)
     const source=offerFor(m.id)?'AI 推荐'+({'尽快':' · 尽快送到','信用':' · 信用优先','省积分':' · 省积分','顺路':' · 顺路优先'}[decision.priority]||''):decision.cloud?'按路程推荐':'按已填信息推荐'
     return `<div class="recommend"><div class="row"><strong>${source}</strong><small>${list.length} 位符合条件</small></div>
     <div class="row">${avatar(p.id,46,true)}<div><h3>${p.name} · ${p.willingness}</h3>
     <span>约 ${m.meters} m　信用 ${p.credit}　${p.free.join('–')}</span></div></div>
     ${line('建议送达',plan.arrival)}${line('感谢积分',plan.units+' 虚拟积分')}
     </div>
     <div class="box"><h3>带饭方 · ${p.name}</h3>
     <p>方便顺路带${t.meal}${t.remarks.length?'（'+t.remarks.join('、')+'）':''}吗？按上面的方案送到楼外公共区。</p>
     ${btn('accept','我愿意接单', 'primary',m.id)}${btn('decline','这次不方便，询问下一位','link',m.id)}</div>
     <div class="row">${btn('back','修改需求','link')}<span class="spacer"></span><small>接单后即可去取餐</small></div>`
    }
    async function arrange(){
     const raw=draft.trim(),text=raw.normalize('NFKC').replace(/[\s\u200b-\u200f\ufeff]/g,'')
     hint='';failedCloud=false
     if(!text)return hint='先告诉我想带什么饭吧。'
     if(/微信|支付宝|现金|转账|扫码|银行卡|付款码|支付|红包|人民币|[¥￥元块$]/.test(text))return hint='只支持 1–50 虚拟积分，请移除真实支付信息。'
     if(/[A-Za-z@<>]|[0-9零〇一二两三四五六七八九幺]{4}|学生|学号|姓名|手机|电话|联系|宿舍号|寝室|房间|室|我叫|我是|身份证|邮箱|收件人|私信/.test(text))return hint='请移除身份、联系方式或房间号，只用虚拟资料。'
     clearTimeout(timer)
     thinking='正在理解餐食、时间、地点和预算…'
     render()
     let data
     try{
      data=await askMeal('带饭判断',raw)
      if(data.cancelled)return hint='已取消，没有发送互助需求。'
      if(data.needs?.length){
       const examples={'取餐点':'如北苑一食堂','餐食':'如鸡腿饭','楼栋':'如桂园4栋','送达时间':'如12:15前','虚拟积分':'1–50 积分','备注':'保留不冲突的 1–3 项'}
       const [key]=data.needs
       return hint='请补充或明确'+data.needs.join('、')+(data.needs.length===1?'（'+examples[key]+'）':'')+'。其余内容已保留。'
      }
      if(!data.result||!['综合','顺路','尽快','信用','省积分'].includes(data.priority))throw Error()
     }catch(err){
      if(err.invalid)return hint=err.message
      // Only a full, independently valid local sentence can continue when the cloud is unavailable.
      try{await api('preview',{text:raw})}catch{
       failedCloud=true
       return hint='暂时无法整理，原话已保留。请稍后重试，或用虚拟菜单中的标准说法。'
      }
      data={result:raw,priority:'综合',ceiling:false}
     }
     s=await api('parse-task',{text:data.result,revision:s.revision})
     decision={trace:s.trace,cloud:!!data.model,priority:data.priority,ceiling:data.ceiling===true,plans:[]}
     thinking='正在匿名询问附近的豚豚…'
     render()
     s=await api('action',instant?dispatchRequest(decision.ceiling):{action:'dispatch',revision:s.revision})
     await chooseHelper()
     sessionStorage.setItem('meal-plan:'+s.trace,JSON.stringify(decision))
    }
    // Render inside the current room. Older builds retain their legacy offer exchange.
    function mountMeal(){
     if(!s)return
     const box=q('#owner .body')
     if(!box)return
     if(decision?.trace!==s.trace){
      if(decision){hint='';failedCloud=false;sessionStorage.removeItem('meal-plan:'+decision.trace)}
      decision=null
      const stored=sessionStorage.getItem('meal-plan:'+s.trace)
      if(stored)try{decision=JSON.parse(stored)}catch{}
     }
     const scripted=localDemo()
     if(scripted && !thinking){
      if(s.stage==='idle' && q('#owner .notice span'))q('#owner .notice span').textContent='正在演示示例任务，退出演示即可发布自己的任务。'
      return
     }
     const control=q('#owner [data-do="parse"]')
     if(s.stage==='idle'&&control){
      const field=q('#text')
      if(field.dataset.webAiButton)return
      field.dataset.webAiButton='1'
      q('#owner .bubble').textContent='告诉我吃什么、在哪取、送到哪、几点前到、给多少积分。我来找人、谈时间和积分。'
      const area=document.createElement('div')
      area.className='ai-action'
      area.innerHTML='<div id="meal-hint" role="status" hidden></div>'+
        (thinking?progress():btn('parse','整理需求并发单 '+icon('arrow'))+
        '<small>将匿名询问同学。接单后按约定冻结虚拟积分，仅向接单人提供取餐和楼外交接地点。</small>')
      control.replaceWith(area)
      q('#owner .notice')?.remove()
      field.readOnly=!!thinking
      if(hint){
       q('#meal-hint').textContent=hint
       q('#meal-hint').hidden=false
      }
      if(failedCloud)area.insertAdjacentHTML('beforeend',btn('localMeal','根据已填内容生成','link'))
     }
     if(s.stage==='draft'&&thinking)box.innerHTML=progress()
     if(!decision||!s.task)return
     const t=s.task
     if(!q('#task .meal-facts')){
      const facts=document.createElement('div')
      facts.className='meal-facts row'
      facts.innerHTML='<b></b><span></span>'
      facts.firstChild.textContent=decision.cloud?'AI 已整理':'已按菜单整理'
      facts.lastChild.textContent=(t.remarks.join(' · ')||'无特殊备注')+' · 截止 '+t.deadline+' · 预算 '+t.budget+' 积分'
      q('#task').append(facts)
     }
     if(s.stage==='matching'){
      const exits=box.querySelector('.exits')
      box.innerHTML='<div class="row"><h2>'+icon('people')+'顺路互助</h2><div class="spacer"></div>'+btn('private','我的任务卡','link')+'</div>'+matching()
      if(exits&&!thinking)box.append(exits)
     }
    }
    const panel=q('#owner')
    if(!panel)return
    new MutationObserver(mountMeal).observe(panel,{childList:true})
    mountMeal()
    panel.addEventListener('input',e=>{
     if(e.target.id!=='text'||localDemo())return
     // The app's strict local preview rejects colloquial speech. Don't submit drafts while typing.
     e.stopPropagation()
     if(busy)return
     draft=e.target.value
     clearTimeout(timer)
     preview=null
     if(typeof previewError!=='undefined')previewError=''
     renderTask()
     hint=''
     if(q('#meal-hint'))q('#meal-hint').hidden=true
    })
    panel.addEventListener('click',async e=>{
     const button=e.target.closest('button[data-do]')
     if(!button||localDemo())return
     const action=button.dataset.do
     if(action==='sample'||action==='back'||action==='reset'){
      hint='';failedCloud=false
      if(q('#meal-hint'))q('#meal-hint').hidden=true
     }
     if(!['parse','localMeal'].includes(action)&&!(decision&&['accept','decline'].includes(action)))return
     e.stopPropagation()
     e.preventDefault()
     if(busy)return
     busy=true
     q('#error').hidden=true
     panel.setAttribute('aria-busy','true')
     try{
      if(action==='parse'){
       draft=q('#text').value
       await arrange()
      }else if(action==='localMeal'){
       s=await api('parse-task',{revision:s.revision,text:draft})
      }else{
       const id=button.dataset.value,m=candidates()[0]
       if(!m||m.id!==id)return
       const {units,arrival}=suggested(m)
       const taking=action==='accept'
       s=await api('action',{revision:s.revision,action,id,...(taking&&s.handoff?{units,arrival}:{})})
       if(taking&&s.stage==='negotiating')s=await api('action',{revision:s.revision,action:'offer',units,arrival})
      }
     }catch(err){error(err.message)}
     finally{
      thinking='';busy=false
      panel.setAttribute('aria-busy','false')
      render()
     }
    })
  }

  mount();
  // 原应用直接替换这两个容器的内容。按钮和预览的更新都不在监听范围内。
  const root = id === '17' ? q('#app') : null;
  if (root) new MutationObserver(mount).observe(root, { childList: true, subtree: true });
})();
