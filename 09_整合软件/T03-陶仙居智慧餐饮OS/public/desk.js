// 桌台和后厨共用服务端订单。已收、待收、退回和参考成本始终分别展示。
import {icon} from './art.js';
const payment={cash:'现金',wechat_qr:'微信收款',alipay_qr:'支付宝收款',coupon:'券抵扣',unpaid:'待收款'};
const ticketType={sale:'新单',add:'加菜',refund:'退菜'};
const tableName={free:'空闲',occupied:'用餐中',settled:'待清台'};
const sum=rows=>rows.reduce((n,o)=>n+(o.paidAt?0:o.dueCents),0);
const meals=(d,no)=>d.orders.filter(o=>o.tableNo===no&&!o.clearedAt);
const dateTime=value=>new Date(value).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false});
const pack=o=>o.diningType==='takeout'?'打包':'堂食';

export function installDesk({S,owner,guest,esc,money,yuan,pct,shortId,toast,loadOwner,loadCustomer,refresh,download,AVOID,ls,openQr}) {
  const dialog=document.createElement('dialog');
  dialog.className='desk-dialog';
  dialog.setAttribute('aria-labelledby','desk-title');
  document.body.append(dialog);
  const recipe=document.createElement('style');
  document.head.append(recipe);
  dialog.addEventListener('close',()=>{recipe.textContent='';dialog.innerHTML='';delete document.body.dataset.paper;document.querySelector('#print-order')?.remove();});
  let submit;
  function show(title,body,label='',handler=null,cls='') {
    submit=handler;
    dialog.className='desk-dialog '+cls;
    dialog.innerHTML=`<div class="desk-head"><h2 id="desk-title">${esc(title)}</h2><button class="btn ghost icon" data-act="desk-close" aria-label="关闭">${icon('x')}</button></div>
      <form class="desk-form"><div class="desk-content">${body}</div><p class="desk-error" role="alert"></p>
      ${label?`<div class="desk-foot"><button class="btn" type="button" data-act="desk-close">取消</button><button type="submit" class="btn pri">${esc(label)}</button></div>`:''}</form>`;
    if (!dialog.open)dialog.showModal();
    dialog.querySelector('input,select,textarea,button[type=submit]')?.focus({preventScroll:true});
  }
  dialog.addEventListener('submit',async e=>{
    e.preventDefault();
    if(!submit||e.target.dataset.pending)return;
    const form=e.target, fields=Object.fromEntries(new FormData(form));
    const btn=form.querySelector('[type=submit]');
    const error=form.querySelector('.desk-error');
    form.dataset.pending='1';btn.disabled=true;error.textContent='';
    try {
      const message=await submit(fields);
      if(dialog.contains(form))dialog.close();
      refresh(true);
      toast(message||'已保存');
    } catch(err) {error.textContent=err.message||'操作未完成，请重试';}
    finally{delete form.dataset.pending;btn.disabled=false;}
  });
  const btn=(action,text,id='',kind='',extra='')=>`<button type="button" class="btn sm ${kind}" data-act="${action}" data-id="${esc(id)}" ${extra}>${text}</button>`;
  const field=(label,inner)=>`<label class="desk-field"><b>${label}</b>${inner}</label>`;
  const input=(name,attrs='',value='')=>`<input class="inp" name="${name}" ${attrs} value="${esc(value)}">`;
  const select=(name,pairs)=>`<select name="${name}" class="inp" required>${pairs.map(([v,l])=>`<option value="${esc(v)}">${esc(l)}</option>`).join('')}</select>`;
  const heading=(label,meta='')=>`<div class="desk-summary"><b>${esc(label)}</b><span>${esc(meta)}</span></div>`;
  function cash(d) {
    const r=d.shiftClose;
    if(!r)return '';
    const open=d.orders.filter(o=>!o.clearedAt&&!o.paidAt&&!o.awaitingApproval);
    return `<section class="sec cash"><div class="sec-h"><h3>${icon('receipt')}今日收银</h3><span class="meta">${r.date}</span><div class="acts">${btn('day','日结与导出','','ghost')}</div></div>
      <div class="cash-figures">${[['待收款',sum(open)],['净收款',r.netCents],['订单毛利',r.grossProfitCents]].map(([label,value])=>`<div><span>${label}</span><strong>${money(value)}</strong></div>`).join('')}</div>
      <p class="desk-hint">已收 ${money(r.receivedCents)} · 已退 ${money(r.refundCents)} · 参考成本 ${money(r.costCents)}</p></section>`;
  }
  function tables(d) {
    const active=d.tables.filter(t=>t.status!=='free');
    const cells=d.tables.map(t=>{
      const rows=meals(d,t.tableNo),held=rows.filter(o=>o.awaitingApproval).length;
      const due=sum(rows.filter(o=>!o.awaitingApproval));
      const label=held?'待接单':due?money(due):tableName[t.status];
      return `<button type="button" class="seat ${t.status}" data-act="desk-table" data-id="${esc(t.tableNo)}"><b>${esc(t.tableNo)}</b><small>${label}</small></button>`;
    }).join('');
    return `<section class="sec seat-section"><div class="sec-h"><h3>${icon('list')}桌台与收款</h3><span class="meta">在用 ${active.length} / ${d.tables.length}</span><div class="acts">
      ${d.role==='owner'?`<label class="desk-gate"><input type="checkbox" data-act="gate" ${d.requiresApproval?'checked':''}>接单需人工审批</label>`:''}</div></div>
      <div class="seats">${cells}</div></section>`;
  }
  function table(t) {
    const d=S.own, no=t.dataset.id,row=d.tables.find(r=>r.tableNo===no),orders=meals(d,no);
    const due=sum(orders),isFree=row.status==='free';
    const busy=orders.some(o=>o.awaitingApproval||o.refundRequests?.some(r=>r.status==='pending'));
    const url='tables/'+encodeURIComponent(no)+'/';
    const targets=d.tables.filter(x=>x!==row && x.status!=='settled');
    const head=heading(no+' · '+tableName[row.status],row.seats?row.seats+' 座':'外带取餐')+
      `<div class="desk-tools">${btn('table-code',icon('qr')+'本桌点单码',no)}${!isFree&&targets.length?btn('table-move','换桌或并桌',no):''}</div>`;
    if(isFree)return show('开台',head+field('用餐人数',input('guests','type="number" min="1" max="99" required',1)),
      '确认开台',async f=>{await owner(url+'open',{guests:Number(f.guests)});return no+' 已开台';});
    let lines=orders.map(o=>`<div class="bill-item"><div>${shortId(o.id)} · ${pack(o)}<b>${o.awaitingApproval?'待接单':o.paidAt?'已收':'待收'} ${money(o.dueCents)}</b></div>
      <small>${o.items.map(i=>esc(i.name)+' × '+i.qty).join('、')||'已全部退回'}</small></div>`).join('');
    if (busy) return show('收银',head+lines+'<p class="desk-hint">请先在后厨队列处理接单或退菜申请。</p>');
    show('结账清台',head+lines+heading('本次应收',money(due))+
      (due?field('已核实收款方式',select('paymentMethod',Object.entries(payment).filter(([k])=>!['unpaid','coupon'].includes(k)))):'')+
      '<p class="desk-hint">确认后关闭本桌所有未结订单，并记录实际收款。此操作不会发起支付。</p>',
      due?'已收 '+money(due)+'，确认清台':'确认清台',async f=>{await owner(url+'clear',{paymentMethod:f.paymentMethod||'cash',expectedDueCents:due,orderIds:orders.map(o=>o.id)});return no+' 已清台，日结已更新';});
  }
  function tableMove(t) {
    const no=t.dataset.id,targets=S.own.tables.filter(x=>x.tableNo!==no&&x.status!=='settled');
    show('换桌或并桌',heading(no,'原单号与价格保持不变')+field('目标桌台',select('target',targets.map(x=>[x.tableNo,x.tableNo+' · '+(x.status==='free'?'换桌':'并桌')]))),
      '确认调整',async f=>{const move=targets.find(x=>x.tableNo===f.target).status==='free';
        await owner('tables/'+encodeURIComponent(no)+'/'+(move?'transfer':'merge'),move?{toTableNo:f.target}:{targetTableNo:f.target});
        return '订单已转至 '+f.target;
      });
  }
  function orderActions(o,customer=false) {
    const key=esc(o.id);
    if(!customer && S.own?.role==='kitchen'){
      const waiting=(o.refundRequests||[]).filter(r=>r.status==='pending')
        .map(r=>`<p class="desk-hint">${esc(r.name)} × ${r.qty} 正在申请退菜，请先与店主核对。</p>`).join('');
      return waiting+`<div class="desk-tools">${btn('print-meal',icon('receipt')+'后厨小票',key,'ghost')}</div>`;
    }
    if (o.rejectedAt) return '<p class="desk-hint">店内未接单，未计费。</p>';
    if(o.awaitingApproval)return customer||S.own?.role==='staff'?'<p class="desk-hint">等店长确认后送往后厨。</p>':
      `<div class="desk-tools">${btn('decide-order','退回订单',key,'','data-v="rejected"')}${btn('decide-order','确认接单',key,'pri','data-v="approved"')}</div>`;
    const flags=o.refundRequests||[];
    const requests=flags.map(r=>{
      const pending=r.status==='pending';
      if(!pending&&!customer)return '';
      return `<div class="return-line">${esc(r.name)} × ${r.qty} · ${pending?'申请退菜':r.status==='approved'?'已退菜':'未同意退菜'}
        ${!customer&&S.own?.role!=='staff'?`<small>${esc(r.reason)}</small><div class="desk-tools">${btn('refund-rule','拒绝',key,'',`data-r="${esc(r.id)}" data-v="rejected"`)}${btn('refund-rule','同意退菜',key,'ink',`data-r="${esc(r.id)}" data-v="approved"`)}</div>`:''}</div>`;
    }).join('');
    const label=customer?'顾客':'店内';
    const customerAdd=!customer||(!o.paidAt&&!S.cust?.requiresApproval);
    const edit=!o.clearedAt&&o.items.length?btn('desk-add','加菜',key,'',`data-side="${label}"${customerAdd?'':' disabled'}`)+btn('desk-refund',customer?'申请退菜':'退菜',key,'',`data-side="${label}"`):'';
    const latest=o.kitchenTickets?.at(-1);
    const print=customer?'':btn('print-meal',icon('receipt')+(latest&&latest.kind!=='sale'?ticketType[latest.kind]+'小票':'后厨小票'),key,'ghost');
    const pay=!customer&&!o.clearedAt?btn('desk-table',o.paidAt||o.voidedAt?'清台':'收款',o.tableNo,'ink'):'';
    return requests+`<div class="desk-tools">${edit}${print}${pay}</div>`;
  }
  function adjust(t,refund) {
    const customer=t.dataset.side==='顾客',d=customer?S.cust:S.own;
    const o=(customer?d.myOrders:d.orders).find(x=>x.id===t.dataset.id);
    if(!o)return toast('订单状态已更新，请刷新','err');
    const names=new Map();
    if(refund)for (const l of o.items) names.set(l.itemId,[l.name,(names.get(l.itemId)?.[1]||0)+l.qty]);
    const choices=refund?[...names].map(([k,[n,q]])=>[k,n+' · 可退 '+q+' 份']):
      d.menu.filter(x=>!x.system&&!x.soldOut&&x.stock!==0).map(x=>[x.id,x.name+' · '+money(x.priceCents)]);
    if(!choices.length)return toast('暂无可选菜品','err');
    const label=refund?customer?'申请退菜':'确认退菜':'确认加菜';
    show(o.tableNo+' · '+label,heading('订单 '+shortId(o.id),pack(o))+field('菜品',select('item',choices))+
      field('份数',input('qty','type="number" step="1" min="1" max="99" required',1))+
      (refund?field('退菜原因',input('reason','maxlength="100" required placeholder="例如：多点了一份"')):'')+
      `<p class="desk-hint">${refund?customer?'店长同意后才会冲销。':'确认即按成交价冲销，更新后厨、库存和账本。':'按当前菜单价计费，后厨将收到一张加菜单。'}</p>`,
      label,async f=>{
        const qty=Number(f.qty),dish=d.menu.find(x=>x.id===f.item);
        const body=refund?{itemId:f.item,qty,reason:f.reason}:{items:[{itemId:f.item,qty,unitPriceCents:dish.priceCents}]};
        const action=customer?(refund?'request-refund':'extra'):(refund?'refund-item':'add-items');
        await (customer?guest:owner)('orders/'+o.id+'/'+action,body);
        return refund?(customer?'已提交，等店长同意':'退菜已入账'):'已将加菜单送往后厨';
      });
  }
  function decide(t,isRefund) {
    const {id,r,v}=t.dataset,o=S.own.orders.find(x=>x.id===id),request=o.refundRequests?.find(x=>x.id===r);
    const label=isRefund?(v==='approved'?'同意退菜':'拒绝退菜'):(v==='approved'?'确认接单':'退回订单');
    const text=request?request.name+' × '+request.qty+' · '+request.reason:o.items.map(i=>i.name+' × '+i.qty).join('、');
    show(label,heading(o.tableNo+' · '+shortId(id),money(o.dueCents))+`<p>${esc(text)}</p>`,label,async()=>{
      await owner('orders/'+id+'/'+(isRefund?'resolve-refund':'approve'),{decision:v,requestId:r});
      return '已处理，顾客端将同步更新';
    });
  }
  function dish() {
    const price='inputmode="decimal" required min="0" step="0.01" type="number" max="1000"';
    show('新增菜品',field('菜名',input('name','maxlength="18" required'))+field('分类',select('category',S.own.categories.map(c=>[c.id,c.name])))+
      `<div class="desk-pair">${field('售价（元）',input('price',price.replace('min="0"','min="0.01"')))}${field('成本（元）',input('cost',price))}</div>`+
      field('可售份数 · 留空不限制',input('stock','type="number" min="0" max="1000000" step="1"'))+
      field('食材与做法',input('desc','maxlength="160" required'))+
      `<fieldset class="desk-allergens"><legend>包含的食材</legend>${Object.entries(AVOID).map(([id,[,name]])=>`<label><input type="checkbox" name="allergy" value="${id}">${name}</label>`).join('')}</fieldset>`,
      '核对并上架',async f=>{await owner('menu',{name:f.name,desc:f.desc,category:f.category,
        priceCents:Math.round(+f.price*100),costCents:Math.round(+f.cost*100),stock:f.stock===''?null:+f.stock,
        allergens:[...dialog.querySelectorAll('[name=allergy]:checked')].map(x=>x.value)});
        return '菜品已上架';});
  }
  function printPaper(content,width) {
    const sheet=document.querySelector('#print-order')||document.body.appendChild(document.createElement('article'));
    sheet.id='print-order';sheet.innerHTML=content;
    sheet.className=width==='A4'?'paper-a4':'paper-roll';
    sheet.style.width=width==='A4'?'190mm':(width-7)+'mm';
    if(width==='A4')recipe.textContent='@page { size: A4 portrait; margin: 10mm; }';
    else {
      const length=Math.max(65,Math.ceil(sheet.scrollHeight*25.4/96)+10);
      recipe.textContent='@page { size: '+width+'mm '+length+'mm; margin: 3mm; }';
    }
    document.body.dataset.paper=width;
  }
  function receipt(o,id,width) {
    const ticket=o.kitchenTickets?.find(r=>r.id===id);
    const title=ticket?ticketType[ticket.kind]:'全单核对';
    const items=ticket?.items||o.items, boxes=ticket?.boxQty??o.boxQty;
    const notes=[...new Set([...(o.notes||[]),...(o.dietaryAvoid||[]).map(k=>AVOID[k]?.[0]).filter(Boolean)])];
    const html=`<div class="roll"><h3>${esc(S.own.enterpriseBrand?.brandName?.split(' · ')[0]||S.own.shop.short)} · 后厨</h3>
      <h2>${esc(o.tableNo)}　${title}</h2><p>${pack(o)} · 单号 ${shortId(o.id)}</p><p>${esc(dateTime(ticket?.createdAt||o.updatedAt||o.createdAt))}</p>
      <hr>${items.map(i=>`<div><b>${esc(i.name)}</b><b>${ticket?.kind==='refund'?'退':'×'} ${i.qty}</b></div>`).join('')||'<p>已全部退菜</p>'}
      ${boxes?`<div><span>打包盒</span><b>${ticket?.kind==='refund'?'退':'×'} ${boxes}</b></div>`:''}
      <hr><strong>${notes.length?'备注　'+notes.map(esc).join('、'):'无口味备注'}</strong>
      <p>${ticket?.kind==='refund'?'请按退菜数量停止制作':ticket?.kind==='add'?'仅补做以上加菜':'请核对菜品与份数'}</p></div>`;
    printPaper(html,width);
    dialog.querySelector('.desk-preview').innerHTML=html;
    dialog.querySelector('.desk-preview').style.width=(width-7)+'mm';
  }
  function printMeal(t) {
    const order=S.own.orders.find(o=>o.id===t.dataset.id),tickets=[...(order.kitchenTickets||[])].reverse();
    const opts=tickets.map(k=>[k.id,ticketType[k.kind]+' · '+dateTime(k.createdAt)]);
    opts.push(['all','全单核对 · 当前份数']);
    show('后厨小票',field('出单记录',select('ticket',opts))+field('打印纸宽',select('width',[[58,'58 毫米'],[80,'80 毫米']]))+
      '<div class="desk-preview"></div><p class="desk-hint">请关闭浏览器页眉页脚，按实际大小打印。</p>',
      '打印小票',async()=>{window.print();return '已调用打印窗口';},'desk-print');
    const form=dialog.querySelector('form');
    form.elements.width.value=String(ls.get('printer',58));
    function draw(){
      const width=Number(form.elements.width.value);
      ls.set('printer',width);receipt(order,form.elements.ticket.value,width);
    }
    form.addEventListener('change',draw);draw();
  }
  function day() {
    const d=S.own,r=d.shiftClose;
    const rows=Object.entries(payment).map(([k,label])=>{
      const v=r.byPaymentMethod[k];
      return `<tr><td>${label}</td><td>${v.orderCount}</td>${[v.receivedCents,v.refundCents,v.costCents,v.grossProfitCents].map(c=>`<td>${yuan(c)}</td>`).join('')}</tr>`;
    }).join('');
    const daily=d.reports.daily;
    const html=`<div class="a4-sheet"><h1>${esc(d.enterpriseBrand?.brandName||d.shop.short)} · 营业日结</h1><p>${r.date}　按收款日汇总，单位为元</p>
      <h2>订单净收　${money(r.netCents)}</h2>
      <p>参考成本 ${money(r.costCents)}　订单毛利 ${money(r.grossProfitCents)}　毛利率 ${r.netCents>0?pct(r.grossMarginRate):'—'}</p>
      <div class="tbl-wrap"><table><thead><tr>${['渠道','单数','收款','退回','成本','毛利'].map(l=>`<th>${l}</th>`).join('')}</tr></thead>
        <tbody>${rows}<tr><th>合计</th><th>${r.orderCount}</th>${[r.receivedCents,r.refundCents,r.costCents,r.grossProfitCents].map(c=>`<th>${yuan(c)}</th>`).join('')}</tr></tbody></table></div>
      <h3>当天账本</h3><p>扫码净收 ${money(r.netCents)}　另记收入 ${money(daily.revenueCents-r.netCents)}　采购等支出 ${money(daily.expenseCents)}</p>
      <h2>收支结余　${money(daily.netCents)}</h2><p>订单毛利按成交时记录的成本估算。待收款不计入收入，采购开支只在收支结余中扣除。</p></div>`;
    show('日结与导出',html+'<div class="desk-tools">'+btn('download-close',icon('receipt')+'导出日结表')+'</div>',
      '打印 A4',async()=>{window.print();return '已调用打印窗口';},'desk-day');
    printPaper(html,'A4');
  }
  function stock(t) {
    const dish=S.own.menu.find(d=>d.id===t.dataset.id);
    show('盘点可售份数',heading(dish.name,dish.stock==null?'未限量':'当前 '+dish.stock+' 份')+
      field('可售份数',input('stock','type="number" min="0" step="1" max="1000000" placeholder="留空不限制"',dish.stock??''))+
      '<p class="desk-hint">填 0 自动停售。加菜会扣减，退菜会回补。手动沽清需单独恢复。</p>'+
      field('每份参考成本（元）',input('cost','type="number" min="0" max="1000" step="0.01" required',yuan(dish.costCents))),
      '保存盘点',async f=>{await owner('menu/'+dish.id,{stock:f.stock===''?null:+f.stock,expectedStock:dish.stock??null,expectedCostCents:dish.costCents,costCents:Math.round(+f.cost*100)},'PATCH');return '余量和成本已更新';});
  }
  const actions={
    'desk-close':()=>dialog.close(),
    'desk-table':table,'table-move':tableMove,
    'table-code':t=>{dialog.close();S.qrTable=t.dataset.id;openQr();},
    'desk-add':t=>adjust(t,false),'desk-refund':t=>adjust(t,true),
    'decide-order':t=>decide(t,false),'refund-rule':t=>decide(t,true),
    'desk-stock':stock,'desk-create':dish,'print-meal':printMeal,day,
    'download-close':async()=>{
      try{
        const res=await window.SaigEnterprise.authorizedFetch('./api/export/shift-close.csv',{headers:{'X-Role':'owner'}});
        if(!res.ok)throw Error('请以店主身份登录后再导出');
        download(await res.blob(),'陶仙居-日结-'+S.own.shiftClose.date+'.csv');
      }catch(e){dialog.querySelector('.desk-error').textContent=e.message;}
    },
    gate:async t=>{
      const requiresApproval=t.checked;t.disabled=true;
      try{
        await owner('settings/approval',{requiresApproval});
        toast(requiresApproval?'新订单需店长接单后才派厨':'新订单自动派厨，原有申请仍需确认');
      }catch(e){toast(e.message,'err');}
      finally{refresh(true);}
    }
  };
  return {actions,cash,tables,orderActions};
}
