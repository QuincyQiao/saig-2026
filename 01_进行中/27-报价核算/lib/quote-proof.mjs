import {createHash} from 'node:crypto'
import {existsSync,mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {snapshot} from './audit.mjs'

// 同一份明细、计价依据及预算才可共用复核意见。整理字段顺序，不随对象键序改变。
export const digest=value=>createHash('sha256').update(JSON.stringify(value,(_,v)=>
  v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v)).digest('hex')
export function proof(base,payload){
  if(!payload?.quote)return null
  const q=payload.quote
  let data=q
  try{data=snapshot(base,q)}catch{/* 无效数字只用于标识原稿，不能出单 */}
  return digest([base.quote,base.prices,data,String(payload.projectTitle||base.event||'').trim(),payload.budget??null])
}
export const conflict=(message,status=409)=>Object.assign(Error(message),{status})
export function requestKey(key){
  if(key==null||key==='')return null
  if(typeof key!=='string'||!/^[\w:.-]{1,128}$/.test(key))throw conflict('请重新提交，操作编号格式有误',400)
  return digest(key)
}
export function approvalGate(dir,env){
  const flag=join(dir,'quote-review-required')
  const required=()=>env.SAIG_REQUIRE_APPROVAL==='1'||existsSync(flag)
  return {required,enable(){
    mkdirSync(dir,{recursive:true,mode:0o700})
    if(!required())writeFileSync(flag,'1\n',{flag:'wx',mode:0o600})
  }}
}
