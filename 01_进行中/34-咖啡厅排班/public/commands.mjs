export const commands={
  开始培训:'train',上岗打卡:'start',查看今日排班:'today',暂停休息:'pause',
  继续上岗:'resume',下岗结算:'finish',查看工时:'ledger',朗读排班:'read',朗读计时:'timer',
  播报我的今日班次:'mine',把周六早班空位补齐:'fill',我的下一班请假:'leave',
  AI体检排班:'aiAudit',朗读AI裁决:'aiRead',采纳AI重排:'aiAdopt'
}
export const clean=words=>typeof words==='string'?words.normalize('NFKC').replace(/[\s。！？,.，!?、~～]/gu,''):''
export const blocked=text=>!text || text.length>80 || /不|别|取消|不要|无需|无须|停止|暂缓|禁止|勿|算了|免了|否|撤|拒|再说|先等等|能否|能不能/.test(text)
const aliases=[
  ['train',/^(?:打开|我要|开始|去)?(?:岗前)?(?:培训|学习|微课)$/],
  ['start',/^(?:我要|开始)?(?:上岗|上班|签到|打卡|上班打卡|上岗打卡)$/],
  ['pause',/^(?:暂停(?:一下|计时|上岗|休息)?|休息(?:一会儿?|一下)?)$/],
  ['resume',/^(?:恢复|继续)(?:上班|计时|上岗|工作)?$/],
  ['finish',/^(?:下岗|下班|结束工作|签退)(?:并?结算)?$/],
  ['ledger',/^(?:查看|查查|看看|打开)?(?:我的?)?(?:工时|工时台账|台账|结算单)$/],
  ['timer',/^(?:朗读|播报|读出)(?:我的?)?(?:计时|上岗状态|工时)$/],
  ['read',/^(?:朗读|播报|读出)(?:本周|当前)?(?:排班|班表)$/],
  ['today',/^(?:查看|看看|打开)?今[天日](?:的)?(?:班表|排班)$/],
  ['aiAudit',/^(?:AI|ai|智能)?(?:一键)?(?:体检|检查|核查|审查)(?:本周|当前|一下)*(?:的)?(?:排班|班表)(?:护栏|疲劳)?$/],
  ['aiRead',/^(?:朗读|播报|读出)(?:AI|ai)?(?:的)?裁决(?:结果)?$/],
  ['aiAdopt',/^(?:一键)?采纳(?:AI|ai)?(?:的)?(?:推荐)?(?:重排|方案)(?:方案)?$/],
]
const dayPattern=/(?:本|这|下)?(?:周|星期|礼拜)[一二三四五六日天1-7]|今天|今日|明天|明日|后天/g
const periodPattern=/早班|上午班?|早上|午班|中班|下午班?|中午|晚班|晚上|夜班/g
// 保留口述中明确给出的日期和班段，模型只需解析剩余语义。
export function explicitWindow(words) {
  const text=clean(words)
  const days=text.match(dayPattern)??[],parts=text.match(periodPattern)??[]
  if(days.length>1||parts.length>1)return null
  const day=days[0], p=parts[0], when={}
  if(day){
    if(/今|明|后/.test(day))when.offset='今明后'.indexOf(day[0])
    else{
      const n=day.at(-1).replace('天','日')
      when.weekday=Number(n)-1
      if(!Number.isInteger(when.weekday))when.weekday='一二三四五六日'.indexOf(n)
      when.nextWeek=day.startsWith('下')
    }
  }
  if(p)when.period=/早|上午/.test(p)?0:/晚|夜/.test(p)?2:1
  return when
}
export function parseCommand(words) {
  const text=clean(words)
  if(blocked(text)||(/吗/.test(text)&&!text.endsWith('有班吗')))return null
  const value=text.replace(/^(?:(?:你好|麻烦|帮忙|请(?!假)|帮我|给我|替我|能帮我|我想|我要))+/, '').replace(/(?:谢谢|一下吧|吧|一下|啦)$/,'')
  if(Object.hasOwn(commands,value)&&!['mine','fill','leave'].includes(commands[value]))return {op:commands[value]}
  for(const [op,pattern] of aliases)if(pattern.test(value))return {op}
  const when=explicitWindow(value)
  if(!when)return null
  const day=when.offset!==undefined||when.weekday!==undefined,p=when.period!==undefined
  const rest=value.replace(dayPattern,'').replace(periodPattern,'').replace(/的|一下|把|将|给|个|帮我|帮忙/g,'')
  if(/^(?:播报|朗读|读出|读|查看|查询|看看|查查|告诉我|说说)?(?:我|本人)?(?:班次|排班|班表|上班时间|工作安排|几点上班|有什么班|有什么安排|有班吗|有没有班|有班么)$/.test(rest))
    return {op:'mine',...when}
  if((day||p)&&/^(?:空位|缺口|空缺|空岗|缺岗|空班|人手|班次)?(?:补齐|补上|填满|填补|补满|补岗|补足|安排替补|安排人手|找人补上|补)(?:空位|缺口|空缺|空岗|缺岗|空班|人手|班次)?$/.test(rest))
    return {op:'fill',...when}
  if(/^(?:我)?(?:下一班|下班次)?(?:要|想)?(?:请假|找人替班|申请替班)(?:并替补)?$/.test(rest)){
    if(day&&rest.includes('下一班'))return null
    return {op:'leave',...when}
  }
  return null
}
export function targetDay(command,today){
  const start=new Date(today+'T00:00:00Z')
  const delta=command.weekday===undefined?command.offset??0:
    command.weekday-(start.getUTCDay()+6)%7+(command.nextWeek?7:0)
  start.setUTCDate(start.getUTCDate()+delta)
  return start.toISOString().slice(0,10)
}
