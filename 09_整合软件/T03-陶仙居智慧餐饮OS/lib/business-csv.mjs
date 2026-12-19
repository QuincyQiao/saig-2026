import {randomUUID} from 'node:crypto';
import {parseCsv,toCsv} from './enterprise-kit.mjs';
import {guard,number,oneOf,requireThat,str} from './compliance.mjs';
import {getItemAllergens} from './dietary-solver.mjs';
import {estimate,shiftClose} from './operations.mjs';

const columns={
  orders:['id','createdAt','tableNo','status','paymentMethod','paidAt','totalCents','discountCents','paidCents','refundCents','costCents','items'],
  ledger:['id','date','type','source','action','orderId','itemName','qty','paymentMethod','amountCents','costCents'],
  members:['id','nickname','status','consent','consentChannel','visitCount','points','totalSpentCents','lastVisitAt'],
  'menu-template':['name','category','priceCents','costCents','desc','soldOut']
};
export function exportCsv(state,key) {
  if (key==='shift-close') {
    const report=shiftClose(state);
    const methods={cash:'现金',wechat_qr:'微信收款',alipay_qr:'支付宝收款',coupon:'券抵扣',unpaid:'待收款'};
    const yuan=n=>(n/100).toFixed(2);
    const row=(label,d)=>[report.date,label,d.orderCount,...[d.receivedCents,d.refundCents,d.netCents,d.costCents,d.grossProfitCents].map(yuan),
      d.netCents>0?(d.grossMarginRate*100).toFixed(2)+'%':'—'];
    return toCsv(['营业日','收款方式','单数','收款（元）','退回（元）','净收（元）','参考成本（元）','毛利（元）','毛利率'],
      [...Object.entries(methods).map(([k,label])=>row(label,report.byPaymentMethod[k])),row('订单合计',report)]);
  }
  let rows=state[key];
  if (key==='orders') rows=rows.map(o=>({...o,items:o.items.map(i=>i.name+' × '+i.qty).join('、')}));
  if (key==='menu-template') rows=state.menu.filter(d=>!d.system);
  return toCsv(columns[key],rows);
}

function integer(value,min) {
  requireThat(/^\d+$/.test(value),'价格和成本请填写整数分',422);
  return number(Number(value),min,100000);
}

export function importMenu(state,text) {
  let csv;
  try { csv=parseCsv(text); }
  catch (e) { requireThat(false,e.message,422); }
  const {headers,rows}=csv;
  requireThat(headers.includes('name') && headers.includes('priceCents') &&
    headers.every(k=>columns['menu-template'].includes(k)),'请按菜单模板填写 name、priceCents 等列',422);
  requireThat(rows.length>0 && rows.length<=1000,'请一次导入 1 至 1000 行',422);
  const summary={created:0,updated:0,total:rows.length};
  const seen=new Set();
  for (const [index,row] of rows.entries()) {
    try {
      const name=str(row.name,18);
      requireThat(!seen.has(name),'表内菜名重复',422);
      seen.add(name);
      let item=state.menu.find(d=>d.name===name);
      requireThat(!item?.system,'系统包装项不可导入',422);
      if (!item) {
        item={id:'dish-'+randomUUID(),name,category:'side',spice:0,desc:'',aliases:[],allergens:[],soldOut:false};
        state.menu.push(item);
        summary.created++;
      } else summary.updated++;
      if (row.category) {
        const category=state.categories.find(c=>[c.id,c.name].includes(row.category.trim()));
        requireThat(category,'菜单分类无效',422);
        item.category=category.id;
      }
      item.box??=item.category!=='side';
      item.priceCents=integer(row.priceCents.trim(),1);
      if (row.costCents) item.costCents=integer(row.costCents.trim(),0);
      item.costCents??=estimate(item.priceCents);
      if (row.desc!==undefined) item.desc=str(row.desc,160,true);
      if (row.soldOut) item.soldOut=['true','1'].includes(oneOf(row.soldOut.trim().toLowerCase(),['true','false','1','0']));
      guard(item.name+' '+item.desc);
      item.allergens=getItemAllergens(item);
    } catch (e) {
      if (e.status) { e.status=422; e.extra={...e.extra,row:index+2}; }
      throw e;
    }
  }
  return {summary,audit:summary};
}
