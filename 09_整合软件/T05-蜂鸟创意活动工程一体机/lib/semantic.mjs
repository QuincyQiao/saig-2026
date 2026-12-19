import {safePhrase,materials} from '../src/material.js'
import {socketCall} from './ai-socket.mjs'

// 只回答词义。模型不能写入项目，不能变更数量或指定金额。
export async function resolveMaterial(body,{env=process.env,callEnterpriseAi}={}){
  const {phrase,unit}=body||{}
  if(body?.consent!==true || !safePhrase(phrase,unit) || Object.keys(body).some(k=>!['phrase','unit','consent'].includes(k))) {
    throw Object.assign(Error('请先核对要匹配的物料词和计量单位'),{status:400})
  }
  const catalog=materials(unit)
  const fallback={ok:true,type:null}
  if(!catalog.length||env.SAIG_AI_OFFLINE==='1')return fallback
  const packet={action:'识别用户口语中的布置物料类别，只解释给出的名词，不推断数量或品牌。',
    input:{phrase,unit},context:{catalog},
    schema:{phrase:'逐字复述 input.phrase',type:'同类物料的 catalog.type。意义不符、不确定或有多个合理选择时返回 null。禁止新增字段。'}}
  const timeoutMs=Math.max(50,Math.min(Number(env.SAIG_AI_TIMEOUT_MS)||8000,8000))
  let data,timer
  try {
    if(env.SAIG_AI_SOCKET){
      const reply=await socketCall('/work/26',packet,env,timeoutMs)
      if(reply?.ok&&!reply.error)data=reply.data
    }else if(callEnterpriseAi){
      const out=await Promise.race([
        callEnterpriseAi({system:'仅依 schema 返回词义选择 JSON。',prompt:JSON.stringify(packet),timeoutMs,maxTokens:120}),
        new Promise(resolve=>{timer=setTimeout(()=>resolve(null),timeoutMs)})])
      if(typeof out==='string'&&out.length<500)data=JSON.parse(out)
    }
    if(data?.phrase===phrase&&Object.keys(data).length===2&&catalog.some(x=>x.type===data.type))
      return {ok:true,type:data.type}
    return fallback
  }catch{return fallback}
  finally{clearTimeout(timer)}
}
