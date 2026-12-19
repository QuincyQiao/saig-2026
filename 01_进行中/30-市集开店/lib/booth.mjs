import {randomUUID} from 'node:crypto'
import {stockLabels} from './generator.mjs'

export const ledgerHeaders=['shopSlug','type','item','amountYuan','note','date']
export const checklistHeaders=['shopSlug','category','item','spec','stock','quantity','checked']
const localDay=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'})

export function businessDate(date){
  if(typeof date!=='string'||!/^\d{4}-\d\d-\d\d$/.test(date)||
    !Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)
    throw Error('出摊日期须为有效的 YYYY-MM-DD')
  return date
}

export function ledgerEntry(row,shops,restore=false){
  const {shopSlug,type,item,amountYuan,note=''}=row
  if(!shops.has(shopSlug))throw Error('未找到店铺')
  if(type!=='income'&&type!=='expense')throw Error('收支类型须为收入或支出')
  if(typeof item!=='string'||!item.trim()||item.length>100)throw Error('收支项目须为 1 至 100 字')
  if(typeof note!=='string'||note.length>500)throw Error('备注限 500 字')
  if(!['number','string'].includes(typeof amountYuan)||!/^\d{1,10}(?:\.\d{1,2})?$/.test(amountYuan)||Number(amountYuan)<=0)
    throw Error('金额须为正数，最多 10 位整数和两位小数')
  const id=restore?row.id:randomUUID()
  const createdAt=restore?row.createdAt:new Date().toISOString()
  if(typeof id!=='string'||!/^[-a-f0-9]{36}$/.test(id)||typeof createdAt!=='string'||!Number.isFinite(Date.parse(createdAt)))
    throw Error('流水编号或时间有误')
  const date=businessDate(row.date===undefined||row.date===''?localDay.format(new Date(createdAt)):row.date)
  return {id,shopSlug,type,item:item.trim(),amountYuan:Number(amountYuan),note:note.trim(),date,createdAt}
}

export function ledgerSummary(entries){
  let income=0,expense=0
  for(const {type,amountYuan} of entries){
    const cents=Math.round(amountYuan*100)
    if(type==='income')income+=cents
    else expense+=cents
  }
  return {incomeYuan:income/100,expenseYuan:expense/100,netYuan:(income-expense)/100}
}

export function checklist(shops){
  const items=[]
  for(const {slug:shopSlug,products} of shops){
    for(const product of products){
      items.push({shopSlug,category:'商品',item:product.name,spec:product.spec,
        stock:stockLabels[product.stock]||'待确认',quantity:product.quantity??'',checked:false})
    }
    for(const item of ['摊位桌椅','桌布','商品价签','店铺二维码','包装袋','移动电源','垃圾袋']){
      items.push({shopSlug,category:'物资',item,spec:'',stock:'',quantity:'',checked:false})
    }
  }
  return items
}
