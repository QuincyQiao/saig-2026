import {toCents,yuan} from './calc.mjs'
import {modes,moneyFields} from './audit.mjs'
const header=['点位编号','点位名称','材质编号','计价方式','长(m)','宽(m)','数量','单价(元)','行小计(元)','税率(%)','未税小计(元)','税额(元)','含税总计(元)','大写金额']
function cell(value) {
  const s=String(value??'')
  return '"'+(/^[\s]*[=+@\-']/.test(s)?"'":'')+s.replaceAll('"','""')+'"'
}
const withArea=[...header,'填报面积(㎡)']
const currency=n=>Number.isSafeInteger(n)&&n>=0?yuan(n):n
export function toCSV(q) {
  const columns=q.rows.some(r=>'area' in r)?withArea:header
  const rows=q.rows.map(r=>[r.id,r.name,r.material,modes[r.mode],r.length,r.width,r.qty,yuan(r.unitCents),currency(r.subtotalCents)])
  if(!rows.length) rows.push(Array(9).fill(''))
  rows.forEach((row,i)=>row.push(...(i?Array(5).fill(''):[q.taxRate,...moneyFields.map(k=>currency(q[k])),q.uppercase])))
  if(columns===withArea) rows.forEach((row,i)=>row.push(q.rows[i].area))
  return '\uFEFF'+[columns,...rows].map(row=>row.map(cell).join(',')).join('\r\n')
}
export function parse(text) {
  const result=[]
  let quoted=false, row=[], s=''
  text=text.replace(/^\uFEFF/,'')+'\n'
  for(let i=0;i<text.length;i++) {
    const c=text[i]
    if(c==='"') {
      if(quoted&&text[i+1]==='"') {s+='"'; i++}
      else quoted=!quoted
    } else if(!quoted && [',','\r','\n'].includes(c)) {
      row.push(s.replace(/^'(?=\s*[=+@\-'])/,'')); s=''
      if(c!==',') {
        if(row.length>1||row[0]) result.push(row)
        row=[]
      }
    } else s+=c
  }
  if(quoted) throw Error('CSV 引号未闭合')
  return result
}
export function fromCSV(text) {
  const [columns,...data]=parse(text)
  if(!data.length || ![header,withArea].some(h=>JSON.stringify(columns)===JSON.stringify(h)) || data.some(r=>r.length!==columns.length))
    throw Error('CSV 列格式错误，请使用本页导出的模板')
  const q={rows:[],taxRate:data[0][9].trim().replace(/[%％]$/,''),uppercase:data[0][13]}
  const decimal=s=>!s.trim()?null:s
  const amount=s=>{
    if(!s.trim()) return null
    const value=s.trim().replace(/^[¥￥]/,'')
    try {return toCents(/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(value)?value.replaceAll(',',''):value)}
    catch {return s}
  }
  moneyFields.forEach((k,i)=>q[k]=amount(data[0][10+i]))
  for(const [i,row] of data.entries()) {
    if(i && row.slice(9,14).some(Boolean)) throw Error('整单金额和税率只填写在首条数据行')
    if(data.length===1 && row.slice(0,9).every(x=>!x)) continue
    const [id,name,material,method,l,w,n,u,a]=row
    const mode=Object.keys(modes).find(k=>modes[k]===method||k===method)
    if(!mode) throw Error('第 '+(i+1)+' 项计价方式需为面积或数量')
    const entry={id,name,material,mode,length:decimal(l),width:decimal(w),qty:decimal(n),unitCents:amount(u),subtotalCents:amount(a)}
    if(row[14]) entry.area=row[14]
    q.rows.push(entry)
  }
  return q
}
