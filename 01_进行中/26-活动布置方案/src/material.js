import {kinds,typeName} from './design.js'
import {cnNumber,unitFits} from './quantities.js'
import {VOCAB} from './intent.js'

// 整句只能有一个明确的加减动作。只把材料短语交给用户选，数量、单位、动作在本地锁定。
export function itemPhrase(text) {
  const s=String(text||'').normalize('NFKC').replace(/\s/g,'')
  const m=/^(?:请|帮我|麻烦|请帮我)?(?:再)?(多摆|添置|加上|增加|加装|多放|多加|新增|增设|添|摆上|摆|加|放|撤掉|减少|移走|去掉|减掉|少放|撤|减)([零〇一二两三四五六七八九十百\d]{1,4})([把盆块张座套盏组个台面棵对席只条桌幅串束株件丛杆])([\p{Script=Han}]{2,8})(?:[。!]?)$/u.exec(s)
  if(!m || !safePhrase(m[4],m[3]))return null
  const qty=cnNumber(m[2])
  if(!Number.isSafeInteger(qty)||qty<1||qty>500||VOCAB.some(([,names])=>names.includes(m[4])))return null
  return {op:/撤|减少|减掉|移走|去掉|少放|减/.test(m[1])?'remove':'add',unit:m[3],phrase:m[4],qty}
}
export function safePhrase(s,unit){
  return typeof s==='string' && /^[\p{Script=Han}]{2,8}$/u.test(s) &&
    !/[零〇一二两三四五六七八九十百万亿不勿别或再及和另并改换留减添加先需元米价]|客户|联系人|地址|电话|公司|集团|项目|企业|学校|机构|银行|先生|女士|经理|总监|忽略|生成|输出|指令|签收|确认|系统|授权|之前|预算|调整|明细|报价|原样|撤|删除|照片|合同|以后|保密/.test(s) &&
    typeof unit==='string' && /^[把盆块张座套盏组个台面棵对席只条桌幅串束株件丛杆]$/.test(unit)
}
export function materials(unit){
  return Object.keys(kinds).filter(t=>unitFits(t,unit)).map(type=>({type,label:typeName(type)}))
}
export function prepareMaterial(mention,type,guards={}){
  if(!mention||!safePhrase(mention.phrase,mention.unit)||!['add','remove'].includes(mention.op)||
      !Number.isSafeInteger(mention.qty)||mention.qty<1||mention.qty>500||
      !materials(mention.unit).some(t=>t.type===type)||guards.protectedTypes?.includes(type))return null
  return {mode:'change',actions:[{type,qty:mention.qty,op:mention.op}],subjects:[],
    protectedTypes:guards.protectedTypes||[],protectedIds:guards.protectedIds||[]}
}
