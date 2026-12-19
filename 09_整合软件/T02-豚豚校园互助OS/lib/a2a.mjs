// 与单题 #11 相同的规范化摘要。状态变化只通过受控命令产生，客户端不能上传信封。
import { randomUUID, createHash } from 'node:crypto';
import { now, check } from './common.mjs';

const object = properties => ({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
const choice = (...values) => ({type:'string',enum:values});
const pattern = pattern => ({type:'string',pattern});
const int = (minimum,maximum) => ({type:'integer',minimum,maximum});
const uuid = pattern('^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$');
const agent = pattern('^p(0[1-9]|1[0-9]|2[0-4])$');
const points = int(1,50);
const time = pattern('^([01][0-9]|2[0-3]):[0-5][0-9]$');
const text = {type:'string',minLength:1,maxLength:180};
const tone = {persona:choice('sun','care','save'),text};
const deal = {points,time,meeting:text};
const payloads = {
  'task.request': {round:int(1,8),category:text,item:text,budget:points,mode:choice('fixed','max'),deadline:time,...tone},
  'privacy.decision': {action:choice('spend','meet','location'),approved:{type:'boolean'},display:text},
  'task.quote': {points,eligible:{type:'boolean'},...tone},
  'task.counter': {points,...tone},
  'task.accept': {...deal,...tone},
  'owner.confirm': {...deal,...tone},
  'delivery.report': {text},
  'delivery.confirm': {points},
  'escrow.refund': {points},
  'escrow.dispute': {text},
  'escrow.settle': {refund:int(0,50),release:int(0,50)},
  'review.reveal': {stars:int(1,5)}
};
const base = {
  protocol_version:choice('1.0'),message_id:uuid,trace_id:uuid,nonce:uuid,
  order_id:pattern('^[A-Za-z0-9_-]{1,60}$'),seq:int(1,Number.MAX_SAFE_INTEGER),
  from_agent:agent,to_agent:agent,timestamp:{type:'string',format:'date-time'},
  signature:pattern('^sha256:[a-f0-9]{64}$')
};
export const protocol = {
  name:'T02 Campus A2A',version:'1.0',types:Object.keys(payloads),
  schema:{$schema:'https://json-schema.org/draft/2020-12/schema',
    oneOf:Object.entries(payloads).map(([type,p])=>object({...base,type:choice(type),payload:object(p)}))}
};
function conforms(v,s) {
  if (s.type==='object') return v && typeof v==='object' && Object.keys(v).length===s.required.length &&
    s.required.every(k=>Object.hasOwn(v,k) && conforms(v[k],s.properties[k]));
  if (s.type==='integer') return Number.isSafeInteger(v) && v>=s.minimum && v<=s.maximum;
  if (typeof v!==s.type) return false;
  if (s.enum) return s.enum.includes(v);
  if (s.pattern) return new RegExp(s.pattern).test(v);
  if (s.format) return Number.isFinite(Date.parse(v)) && new Date(v).toISOString()===v;
  return !s.maxLength || (v.length>=s.minLength && v.length<=s.maxLength);
}
function canonical(v) {
  if (Array.isArray(v)) return '['+v.map(canonical).join(',')+']';
  if (v && typeof v==='object') return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}';
  return JSON.stringify(v);
}
export function digest({signature,...data}) {
  return 'sha256:'+createHash('sha256').update(canonical(data)).digest('hex');
}
export function validate(m) {
  const branch = protocol.schema.oneOf[protocol.types.indexOf(m?.type)];
  return Boolean(branch && conforms(m,branch) && m.from_agent!==m.to_agent && digest(m)===m.signature);
}
export function emit(o,type,from,to,payload) {
  const m = {protocol_version:'1.0',message_id:randomUUID(),trace_id:o.traceId,nonce:randomUUID(),
    order_id:o.id,seq:o.messages.length+1,from_agent:from,to_agent:to,timestamp:now(),type,payload};
  m.signature = digest(m);
  check(validate(m),'消息格式无效');
  o.messages.push(m);
}
