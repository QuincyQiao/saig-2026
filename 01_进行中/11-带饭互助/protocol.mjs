import {createHash,randomUUID} from 'node:crypto'
import {check,students,halls,buildings,meals,points,comments,notes} from './campus.mjs'
const obj=properties=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false})
const one=(...values)=>({type:'string',enum:values})
const str=pattern=>({type:'string',pattern})
const int=(minimum,maximum)=>({type:'integer',minimum,maximum})
const list=(values,maxItems)=>({type:'array',items:one(...values),uniqueItems:true,maxItems})
const time=str('^([01][0-9]|2[0-3]):[0-5][0-9]$'), units=int(1,50), bool={type:'boolean'}
const role=one('requester','helper')
const agent=one('home',...students.map(s=>s.id))
const deal={units,arrival:time,zone:one('楼外公共区')}
const payloads={
  TaskProposal:{meal:one(...meals),meters:int(100,1200),earliest:time,deadline:time,budget:units,heavy:bool,remarks:list(notes,3)},
  RuleFilterResult:{pass:bool,reasons:list(['超出顺路距离','空闲时间不符','低于积分预设','不接重物'],4)},
  OwnerConsentRequest:{decision:one('ask','accept','decline','closed','withdraw','release')},
  OfferNegotiate:deal,
  MutualConfirm:{step:one('start','share','freeze','settle'),role,...deal},
  RouteShare:{pickup:one(...halls),destination:one(...buildings),point:one(...points)},
  StatusSync:{status:one('frozen','picked','delivered','settled','unfrozen','cancelled'),units},
  MutualReview:{role,stars:int(1,5),comment:one(...comments)}
}
const uuid=str('^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$')
const base={message_id:uuid,trace_id:uuid,protocol_version:one('1.0'),from_agent:agent,to_agent:agent,
  timestamp:str('^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\\.[0-9]{3}Z$'),
  nonce:uuid,ack_required:{const:false},signature:str('^sha256:[0-9a-f]{64}$')}
export const schema={$schema:'https://json-schema.org/draft/2020-12/schema',title:'Campus Mutual Aid v1',
  oneOf:Object.entries(payloads).map(([type,p])=>obj({...base,msg_type:one(type),payload:obj(p)}))}
function conforms(v,s) {
  if('const' in s) return v===s.const
  switch(s.type){
    case 'object':return !!v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===s.required.length&&
      s.required.every(k=>Object.hasOwn(v,k)&&conforms(v[k],s.properties[k]))
    case 'string':return typeof v==='string'&&(s.enum?s.enum.includes(v):new RegExp(s.pattern).test(v))
    case 'integer':return Number.isInteger(v)&&v>=s.minimum&&v<=s.maximum
    case 'boolean':return typeof v==='boolean'
    case 'array':return Array.isArray(v)&&v.length<=s.maxItems&&new Set(v).size===v.length&&v.every(x=>conforms(x,s.items))
  }
}
function canonical(v) {
  if(Array.isArray(v)) return '['+v.map(canonical).join(',')+']'
  if(v&&typeof v==='object') return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}'
  return JSON.stringify(v)
}
export function digest({signature,...rest}) {
  return 'sha256:'+createHash('sha256').update(canonical(rest)).digest('hex')
}
export function validate(m) {
  check(schema.oneOf.some(branch=>conforms(m,branch)),'消息不符合协议 Schema')
  check((m.from_agent==='home')!==(m.to_agent==='home'),'通信双方无效')
  check(Number.isFinite(Date.parse(m.timestamp))&&new Date(m.timestamp).toISOString()===m.timestamp,'时间无效')
  const p=m.payload
  const sendsFromHome={
    TaskProposal:true,RuleFilterResult:false,OwnerConsentRequest:['ask','closed','release'].includes(p.decision),
    OfferNegotiate:false,MutualConfirm:p.role==='requester',RouteShare:true,
    StatusSync:['frozen','settled','unfrozen','cancelled'].includes(p.status),MutualReview:p.role==='requester'
  }
  check(sendsFromHome[m.msg_type]===(m.from_agent==='home'),'消息方向不匹配')
  if(m.msg_type==='RuleFilterResult') check(p.pass===!p.reasons.length,'初筛理由不一致')
  check(m.signature===digest(m),'消息摘要不一致')
  return true
}
export function emit(state,msg_type,from_agent,to_agent,payload) {
  const m={message_id:randomUUID(),trace_id:state.trace,protocol_version:'1.0',msg_type,from_agent,to_agent,
    timestamp:new Date().toISOString(),payload,nonce:randomUUID(),ack_required:false}
  m.signature=digest(m)
  validate(m)
  state.messages.push(m)
  return m.payload
}

// 审计链：seed=sha256(trace_id)，逐条 chain_i=sha256(chain_{i-1}+signature_i)，任何删改、插入或重排都会改变链头。
export function auditChain(messages,trace) {
  let head=createHash('sha256').update(String(trace)).digest('hex')
  return messages.map((m,i)=>{
    head=createHash('sha256').update(head+m.signature).digest('hex')
    return {seq:i+1,message_id:m.message_id,msg_type:m.msg_type,from_agent:m.from_agent,to_agent:m.to_agent,signature:m.signature,chain:'sha256:'+head}
  })
}
export function report(messages,trace) {
  const invalid=[],byType={}
  messages.forEach((m,i)=>{
    try{validate(m)}catch(e){invalid.push({seq:i+1,message_id:m?.message_id??null,error:e.message})}
    byType[m?.msg_type]=(byType[m?.msg_type]||0)+1
  })
  const audit=auditChain(messages,trace)
  return {total:messages.length,valid:messages.length-invalid.length,invalid,by_type:byType,
    trace_consistent:messages.every(m=>m.trace_id===trace),
    unique_message_ids:new Set(messages.map(m=>m.message_id)).size===messages.length,
    unique_nonces:new Set(messages.map(m=>m.nonce)).size===messages.length,
    chronological:messages.every((m,i)=>!i||m.timestamp>=messages[i-1].timestamp),
    chain_head:audit.at(-1)?.chain??null,audit}
}
