// 按摊位、营业日核对。实物含预留，意向单只有确认交货并收款后才进入流水。
const cash=value=>'¥'+Number(value).toFixed(2)
export function setupCounter({$,api,action,esc,popup,modal,shop,refresh,download}){
  const stamp=at=>new Date(at).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Shanghai',hour12:false})
  const open=async(date='',section='stock')=>{
    const slug=shop().slug
    const params='?shopSlug='+encodeURIComponent(slug)+(date?'&date='+encodeURIComponent(date):'')
    const a=await api('booth/day'+params)
    if(shop().slug!==slug)return
    const today=a.date===a.today
    const stats=[['收入',a.summary.incomeYuan],['支出',a.summary.expenseYuan],['账面净额',a.summary.netYuan]]
    const stock=a.inventory.map((p,i)=>`<article class="wares">
      <div><strong>${esc(p.name)}</strong><small>${esc(p.spec)} · ${cash(p.price)}</small></div>
      <div class="avail"><strong>${p.quantity==null?'未盘点':p.quantity+' 件可售'}</strong><small>在手 ${p.onHand??'—'} · 已留 ${p.held}</small></div>
      <div class="booth-btns"><button class="outline" data-count="${i}">盘点</button><button class="sell" data-sell="${i}" ${p.quantity>0?'':'disabled'}>卖出</button></div>
    </article>`).join('')
    const rows=a.entries.map(r=>`<div class="booth-line"><span>${stamp(r.createdAt)}</span><div><b>${esc(r.item)}${r.quantity?' ×'+r.quantity:''}</b>${r.note?'<small>'+esc(r.note)+'</small>':''}</div><strong>${r.type==='income'?'+':'−'}${cash(r.amountYuan)}</strong></div>`).join('')
    const history=a.movements.map(r=>`<div class="booth-line"><span>${stamp(r.createdAt)}</span><b>${esc(r.name)} · ${esc(r.spec)}</b><strong>${r.previous??'未盘点'} → ${r.quantity}</strong></div>`).join('')
    const tabs=[['stock','库存与销售'],['money','收支流水'],['close','收摊对账']]
    popup(a.shopName+' · 摊位账本',`<div class="booth-book">
      <div class="booth-stats">${stats.map(([title,value])=>`<div><small>${title}</small><strong>${cash(value)}</strong></div>`).join('')}</div>
      <div class="booth-period"><label for="boothDate">营业日</label><input id="boothDate" type="date" value="${a.date}" max="${a.today}"><button class="plain" id="bookRefresh">刷新</button></div>
      <div class="booth-tabs">${tabs.map(([key,text])=>`<button data-book="${key}" aria-pressed="${key===section}">${text}</button>`).join('')}</div>
      <section class="booth-stock" ${section==='stock'?'':'hidden'}>
        <p>当前库存 · 在手数量包含为顾客预留的商品。盘点后可直接登记销售。</p>${stock}
        <div id="recordSlot"></div>
        <details><summary>当日盘点记录 · ${a.movements.length}</summary>${history||'<p>当日尚未盘点。</p>'}</details>
      </section>
      <section ${section==='money'?'':'hidden'}>
        <form id="boothEntry" class="booth-form">
          <label>收支方向<select name="type"><option value="expense">支出</option><option value="income">其他收入</option></select></label>
          <label>金额（元）<input type="number" required name="amountYuan" min="0.01" step="0.01" max="99999999" inputmode="decimal"></label>
          <label>项目<input required name="item" maxlength="40" placeholder="如摊位费、包装"></label>
          <button class="primary">登记收支</button>
        </form>
        <p>销售与自提收款已自动记入，请勿重复登记。</p>
        ${rows||'<div class="booth-empty">当日暂无收支，成交后会自动显示。</div>'}
      </section>
      <section ${section==='close'?'':'hidden'}>
        <p>将当天各渠道实收合计减去实际支出，再与账面净额核对。</p>
        <div class="booth-balance"><small>实点净额</small><b>${a.actualYuan===null?'未填写':cash(a.actualYuan)}</b>
        <small>实点减账面</small><strong>${a.differenceYuan===null?'待核对':a.differenceYuan===0?'账实相符':(a.differenceYuan>0?'多出 ':'短少 ')+cash(Math.abs(a.differenceYuan))}</strong></div>
        <form id="boothClose" class="booth-form"><label>实点净额（元）<input type="number" name="actualYuan" required min="-99999999" max="99999999" step="0.01" value="${a.actualYuan??''}"></label><button class="primary">保存并核对</button></form>
        ${rows||'<div class="booth-empty">当日暂无收支。</div>'}
      </section>
      <div class="booth-btns booth-exports"><button class="outline" id="bookCsv">导出对账表</button><button class="outline" id="bookPrint">打印对账单</button></div>
    </div>`)
    const reopen=async tab=>{await refresh();await open(a.date,tab)}
    for(const b of modal.querySelectorAll('[data-book]'))action(b,()=>open(a.date,b.dataset.book))
    action($('bookRefresh'),()=>reopen(section))
    $('boothDate').onchange=()=>{if($('boothDate').value)open($('boothDate').value,section).catch(e=>$('error').textContent=e.message)}
    action($('bookCsv'),()=>download('export/booth-day.csv?shopSlug='+slug+'&date='+a.date,a.shopName+'-'+a.date+'-对账.csv'))
    action($('bookPrint'),async()=>{if(section!=='close')await open(a.date,'close');window.print()})
    action($('boothEntry'),async()=>{
      const data=Object.fromEntries(new FormData($('boothEntry')))
      await api('booth/ledger','POST',{shopSlug:slug,date:a.date,...data})
      await reopen('money')
    })
    action($('boothClose'),async()=>{
      await api('booth/stock','POST',{kind:'close',shopSlug:slug,date:a.date,actualYuan:$('boothClose').elements.actualYuan.value})
      await reopen('close')
    })
    for(const b of modal.querySelectorAll('[data-count],[data-sell]'))b.onclick=()=>{
      if(!today){$('error').textContent='库存操作按今天记录，请先切回今天。';return}
      const sale=b.hasAttribute('data-sell'),p=a.inventory[Number(b.dataset.sell??b.dataset.count)]
      $('error').textContent=''
      $('recordSlot').innerHTML=`<form id="counterMove" class="booth-form">
        <label>${esc(p.name)} · ${sale?'销售件数':'实物件数，含预留'}<input name="quantity" type="number" inputmode="numeric" step="1" min="${sale?1:p.held}" max="${sale?p.quantity:1000000}" value="${sale?1:p.onHand??''}" required></label>
        <button class="primary">${sale?'确认实收':'保存盘点'}</button>
      </form>`
      const form=$('counterMove'),q=form.elements.quantity
      q.oninput=()=>{if(sale)form.querySelector('button').textContent='确认实收 '+cash(Math.round(p.price*100)*Number(q.value)/100)}
      q.oninput();q.focus();q.select()
      action(form,async()=>{
        await api('booth/stock','POST',{shopSlug:slug,kind:sale?'sale':'count',name:p.name,spec:p.spec,
          expectedOnHand:p.onHand,expectedHeld:p.held,expectedPrice:p.price,quantity:Number(q.value)})
        await reopen('stock')
      })
    }
  }
  action($('counterOpen'),()=>open())
}

