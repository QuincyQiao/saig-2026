import {readFileSync} from 'node:fs'
import {parseCsv} from '../enterprise-kit.mjs'
import {layout} from './pdf.mjs'
const csv=readFileSync(new URL('../../assets/prepress/标准尺寸表.csv',import.meta.url),'utf8').trim()
const header=csv.split('\n')[0]
const keys=['id','name','w','h','bleed','safe','material','process','min']
function parse(s){
  const [head,...rows]=s.trim().split(/\r?\n/)
  if(head!==header||rows.length!==10)throw Error('请保留标准表头和 10 个编号')
  return rows.map(line=>{
    const values=line.split(',').map(v=>v.trim())
    if(values.length!==keys.length)throw Error('CSV 列数错误')
    return Object.fromEntries(keys.map((k,i)=>[k,[2,3,4,5,8].includes(i)?Number(values[i]):values[i]]))
  }).sort((a,b)=>a.id.localeCompare(b.id))
}
export const defaults=parse(csv)
// 标准 10 项之外，允许方案里追加的物料（HN-11 起）；编号唯一、名称与最低 DPI 有效即可
export function validate(rows){
  if(!Array.isArray(rows)||!rows.length||rows.length>40)throw Error('物料数量应在 1 到 40 之间')
  const ids=new Set()
  return rows.map(row=>{
    if(typeof row?.id!=='string'||!/^HN-\d{2}$/.test(row.id)||ids.has(row.id))throw Error('物料编号应为 HN-两位数字且不重复')
    ids.add(row.id)
    if(typeof row.name!=='string'||!/^[\p{Script=Han}a-zA-Z0-9 ·]{1,12}$/u.test(row.name))throw Error(row.id+' 物料名不正确')
    if(![72,100,120,150,300].includes(row.min))throw Error(row.id+' 最低分辨率不正确')
    for(const key of ['material','process']){
      if(typeof row[key]!=='string'||!/^([\p{Script=Han}a-zA-Z0-9()（） ·+\-]){1,18}$/u.test(row[key])||!row[key].trim()||/^[+\-]/.test(row[key]))throw Error(row.id+' 材质或工艺格式不正确')
    }
    for(const k of ['w','h','bleed','safe']){
      const v=row[k]
      if(!Number.isFinite(v)||v<(k==='w'||k==='h'?50:0.1)||v>(k==='w'||k==='h'?50000:500)||Math.abs(v*100-Math.round(v*100))>1e-6)throw Error(row.id+' 尺寸或留白不正确，请保留两位小数以内')
    }
    if(Math.max(row.bleed,row.safe)>.25*Math.min(row.w,row.h))throw Error(row.id+' 出血或安全留白过大')
    if(row.qty!=null&&(!Number.isSafeInteger(row.qty)||row.qty<1))throw Error(row.id+' 数量必须是正整数')
    layout(row)
    return {...Object.fromEntries(keys.map(k=>[k,row[k]])),...(row.qty!=null&&{qty:row.qty})}
  })
}
export const fromCsv=s=>validate(parse(s))
export const toCsv=rows=>[header,...rows.map(r=>keys.map(k=>r[k]).join(','))].join('\n')+'\n'

export function parseFlexibleCsv(text) {
  try {
    const {headers,rows}=parseCsv(text.trim())
    const names=headers.map(k=>k.trim()).join(',')
    const withQty=names===header+',数量'||names===keys.join(',')+',qty'
    if(!withQty&&names!==header&&names!==keys.join(','))throw Error('请按尺寸表模板填写表头')
    return validate(rows.map(row=>Object.fromEntries(headers.map((h,i)=>{
      const value=row[h].trim()
      return [keys[i]||'qty',[2,3,4,5,8,9].includes(i)?Number(value):value]
    }))))
  } catch(error) { throw Object.assign(error,{status:422}) }
}

export function validateState(state, hasAsset) {
  const {customRows=[],selectedIds=[],designAssets={}}=state||{}
  if(!state||!Array.isArray(customRows)||!Array.isArray(selectedIds)||!designAssets||
      typeof designAssets!=='object'||Array.isArray(designAssets)||
      ![...selectedIds,...Object.keys(designAssets)].every(id=>typeof id==='string'&&/^HN-\d{2}$/.test(id))||
      new Set(selectedIds).size!==selectedIds.length||!Object.values(designAssets).every(hasAsset))
    throw Object.assign(Error('印刷选择或关联图片无效'),{status:422})
  try { return {customRows:customRows.length?validate(customRows):[],selectedIds,designAssets} }
  catch(error){throw Object.assign(error,{status:422})}
}
