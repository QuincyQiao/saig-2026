import {createHash,randomUUID} from 'node:crypto'
import {businessDate,ledgerSummary} from './booth.mjs'
import {sameProduct} from './generator.mjs'

export const boothDay=at=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(at?new Date(at):new Date())
export const fingerprint=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex')
const check=(ok,text,statusCode=400)=>{if(!ok)throw Object.assign(Error(text),{statusCode})}
const cents=x=>Math.round(Number(x)*100)
const amount=value=>{
  check(/^-?\d{1,9}(\.\d{1,2})?$/.test(String(value)),'金额请保留至多两位小数')
  return cents(value)
}
export function receipt(req,body,scope) {
  const id=req.headers['idempotency-key']
  if(!id)return {}
  check(typeof id==='string'&&/^[a-zA-Z0-9_.:-]{1,128}$/.test(id),'操作编号无效')
  return {once:fingerprint([scope,id]),digest:fingerprint(body)}
}
export function replay(rows,proof) {
  const old=proof.once&&rows.find(r=>r.once===proof.once)
  if(old)check(old.digest===proof.digest,'不能用同一编号提交不同内容',409)
  return old
}
export function pickupOwner(req) {
  const id=req.headers['x-pickup-key']
  if(!id)return null
  check(typeof id==='string'&&/^[\w-]{24,128}$/.test(id),'预约凭据无效')
  return fingerprint(id)
}
export function publicIntent(intent) {
  const {customerHash,once,digest,...rest}=intent
  return rest
}
const match=(item,p)=>item.itemName===p.name&&item.spec===p.spec
export function stockOf(shop,events,intents) {
  return shop.products.map(p=>{
    const records=events.filter(e=>e.shopSlug===shop.slug&&sameProduct(e,p))
    const orders=intents.filter(t=>t.shopSlug===shop.slug&&match(t,p)&&t.status!=='cancelled')
    const sold=orders.filter(t=>t.status==='picked').reduce((n,t)=>n+t.quantity,0)
    const held=orders.filter(t=>t.status!=='picked').reduce((n,t)=>n+t.quantity,0)
    const balance=records.reduce((n,t)=>n+t.delta,0)-sold
    const onHand=records.length?balance:null
    return {name:p.name,spec:p.spec,price:p.price,onHand,held,quantity:onHand===null?null:onHand-held,balance}
  })
}
export function saleView(shop,events,intents) {
  const counts=stockOf(shop,events,intents)
  const products=shop.products.map((p,i)=>{
    const {quantity}=counts[i]
    return quantity===null?p:{...p,quantity,stock:quantity===0?'soldout':quantity<=3?'low':'available'}
  })
  return {...shop,products}
}
export function reserveProduct(shop,body) {
  if(!body.itemName||body.itemName==='到摊现选')return null
  const matches=shop.products.filter(p=>p.name===body.itemName&&(!body.spec||body.spec===p.spec))
  check(matches.length===1,'商品已变更，请重新选择规格',409)
  const p=matches[0]
  check(p.stock!=='soldout'&&(!Number.isInteger(p.quantity)||p.quantity>=Number(body.quantity??1)),'余量不足，请调整数量或选择其他商品',409)
  if(body.expectedPrice!==undefined)check(body.expectedPrice===p.price,'售价已更新，请重新核对',409)
  return {spec:p.spec,unitCents:cents(p.price)}
}
export function movement(shop,body,events,intents,proof) {
  const kind=body.kind,date=boothDay()
  const record={id:randomUUID(),date,createdAt:new Date().toISOString(),shopSlug:shop.slug,kind,...proof}
  if(kind==='close')return {...record,date:businessDate(body.date||date),actualCents:amount(body.actualYuan)}
  check(['count','sale'].includes(kind),'请选择盘点或现场销售')
  const item=stockOf(shop,events,intents).find(p=>sameProduct(p,body))
  check(item,'商品已变更',409)
  const {name,spec,onHand,held,quantity,price,balance}=item
  check(body.expectedOnHand===onHand&&body.expectedHeld===held,'库存已变化，请刷新后核对',409)
  const qty=body.quantity
  check(Number.isSafeInteger(qty)&&qty>=0&&qty<=1000000,'件数须为 0 至 100 万的整数')
  if(kind==='count') {
    check(qty>=held,'实物数量不能低于已预留的 '+held+' 件',409)
    return {...record,name,spec,quantity:qty,delta:qty-balance,previous:onHand}
  }
  check(body.expectedPrice===price,'售价已更新，请重新核对',409)
  check(quantity!==null&&qty>0&&qty<=quantity,'请先盘点并核对可售数量',409)
  return {...record,name,spec,quantity:qty,delta:-qty,unitCents:cents(price),paidCents:cents(price)*qty}
}
export function trades(events,intents){
  // 提货当次确认金额留在预约原记录。日结按凭证汇总，避免重复扣货、重复记账。
  const pickup=intents.filter(t=>t.status==='picked'&&Number.isInteger(t.paidCents)).map(t=>({
    shopSlug:t.shopSlug,id:t.id,item:'自提 · '+t.itemName,quantity:t.quantity,date:boothDay(t.pickedAt),
    type:'income',amountYuan:t.paidCents/100,note:t.spec,createdAt:t.pickedAt
  }))
  return pickup.concat(events.filter(e=>e.kind==='sale').map(e=>({shopSlug:e.shopSlug,id:e.id,
    item:'现场 · '+e.name,quantity:e.quantity,date:e.date,type:'income',amountYuan:e.paidCents/100,note:e.spec,createdAt:e.createdAt})))
}
export function account(shop,date,events,intents,ledger) {
  const rows=[...ledger,...trades(events,intents)]
    .filter(e=>e.shopSlug===shop.slug&&e.date===date).sort((a,b)=>b.createdAt.localeCompare(a.createdAt))
  const summary=ledgerSummary(rows)
  const count=events.find(e=>e.shopSlug===shop.slug&&e.kind==='close'&&e.date===date)
  return {shopSlug:shop.slug,shopName:shop.name,date,today:boothDay(),inventory:stockOf(shop,events,intents).map(({balance,...item})=>item),
    entries:rows.map(({once,digest,...row})=>row),summary,actualYuan:count?count.actualCents/100:null,
    differenceYuan:count?(count.actualCents-cents(summary.netYuan))/100:null,
    movements:events.filter(e=>e.shopSlug===shop.slug&&e.kind==='count'&&e.date===date).map(({name,spec,previous,quantity,createdAt})=>({name,spec,previous,quantity,createdAt}))}
}
export function reconcileRows(a) {
  const rows=a.entries.map(e=>[a.date,a.shopName,e.type==='income'?'收入':'支出',e.item,e.quantity??'',e.amountYuan.toFixed(2),e.note])
  for(const [key,label] of [['incomeYuan','总收入'],['expenseYuan','总支出'],['netYuan','账面净额']])rows.push([a.date,a.shopName,'汇总',label,'',a.summary[key].toFixed(2),''])
  for(const [key,label] of [['actualYuan','实点净额'],['differenceYuan','差额']])rows.push([a.date,a.shopName,'核对',label,'',a[key]?.toFixed(2)??'未核对',''])
  for(const e of a.inventory)rows.push([a.today,a.shopName,'库存快照',e.name,e.quantity??'未盘点','',e.spec+'，在手 '+(e.onHand??'未盘点')+'，预留 '+e.held])
  return rows
}
export function restoreEvents(list,shops){
  check(Array.isArray(list),'库存记录格式不符')
  for(const e of list) {
    check(shops.has(e.shopSlug)&&typeof e.id==='string'&&Number.isFinite(Date.parse(e.createdAt)),'库存记录缺少摊位或时间')
    businessDate(e.date)
    if(e.kind==='close')check(Number.isSafeInteger(e.actualCents),'核对金额有误')
    else check(['count','sale'].includes(e.kind)&&Number.isSafeInteger(e.delta)&&typeof e.name==='string'&&typeof e.spec==='string'&&
      (e.kind!=='sale'||(e.paidCents>=0&&Number.isSafeInteger(e.paidCents))),'库存记录有误')
  }
  return list
}
