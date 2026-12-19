// 发单表单和服务端使用同一个读数方法。只给出原话中的数字，不覆盖手填值。
export function count(v) {
  if (/^\d+$/.test(v)) return Number(v);
  const digit=c=>'零一二三四五六七八九'.indexOf(c?.replace('两','二').replace('〇','零'));
  if (!v || !/^(?:[一二两三四五六七八九]?十)?[零〇一二两三四五六七八九]?$/.test(v)) return NaN;
  if (v.includes('十')) {
    const [t,u]=v.split('十');
    return (t?digit(t):1)*10+(u?digit(u):0);
  }
  return digit(v);
}
export const clock=/^(?:[01]?\d|2[0-3]):[0-5]\d$/;
// 保留原句里的每个候选。改口只作废同一字段的旧值，普通并列仍由用户核对。
const digitWords='[0-9零〇一二三四五六七八九十百两]'
const timePhrase=new RegExp('(凌晨|清晨|早上|上午|中午|下午|晚上|今晚|傍晚|明早|明晚)?('+digitWords+'{1,3})(?::([0-9]{1,2})|[点时](?!点|钟头|间|候|积分)(?:钟)?(半|一刻|三刻|[0-9]{1,2}(?![0-9]|个?积分)分?|[零〇一二三四五六七八九十两]{1,3}分)?)','g')
const priceLead='(?:最高|至多|最多|上限|预算|不超|封顶|一口价|固定(?:愿付|给|价|出|支付)?)(?:愿付|给|支付|为|过)?[:是]?'
const pricePhrase=new RegExp('('+priceLead+')?(-?'+digitWords+'+)(?:个)?(?:虚拟)?(?:积分|分(?!钟|之))|('+priceLead+')('+digitWords+'+)(?=$|[,。!?、]|以内|封顶|就行|可以|不议价|改成|改为|就好)','g')
const retired=/(?:不是|不要|别用|别按|不按|不选|取消|算错了是)(?:今天|明天)?$/
const change=/(?:改[成为到回]?|换[成为到]?|调[到为成]|压[到成]|减到|降到|提到|重定|更正|说错|不对|算了|最后|实际|还是|就定|应该是|确定用|,不,|以.+为准)/
function resolveMentions(s,mentions){
  let picked=[],prev=null,edited=false
  for(const m of mentions){
    const gap=s.slice(prev?.end||0,m.index)
    const end=s.slice(m.end)
    if(retired.test(gap)||/^(?:不要了|作废|不对|太高|不行|取消了|算了)/.test(end)){
      edited=true;prev=m;continue
    }
    if(prev&&(change.test(gap)||/^(?:改|变|换)?[到至]$/.test(gap)&&/从$/.test(s.slice(0,prev.index))||/为准/.test(end))){
      picked=[];edited=true
    }
    picked.push(m)
    prev=m
  }
  return {picked,edited}
}
function timeValue(m,part){
  let h=count(m[2])
  if((['下午','晚上','今晚','傍晚','明晚'].includes(part)&&h<12)||(part==='中午'&&h<=3))h+=12
  if(part==='凌晨'&&h===12)h=0
  const value=m[3]||m[4]||'0'
  const min=({半:30,一刻:15,三刻:45})[value]??count(value.replace(/分$/,''))
  return String(h).padStart(2,'0')+':'+String(min).padStart(2,'0')
}
export function readTerms(text){
  const t=String(text||'').normalize('NFKC').replace(/\s/g,'')
  let lastPart
  const times=[...t.matchAll(timePhrase)].map(m=>{
    lastPart=m[1]||lastPart
    const h=count(m[2])
    const ambiguous=!lastPart && !m[3] && h>0 && h<12 && !/^0[0-9]/.test(m[2])
    return {index:m.index,end:m.index+m[0].length,value:timeValue(m,lastPart),ambiguous}
  })
  const time=resolveMentions(t,times)
  const remaining=t.replace(timePhrase,m=>' '.repeat(m.length))
  const prices=[...remaining.matchAll(pricePhrase)].map(m=>{
    const lead=m[1]||m[3]||''
    return {index:m.index,end:m.index+m[0].length,value:count(m[2]||m[4]),
      mode:/固定|一口价/.test(lead)?'fixed':lead?'max':null}
  })
  const pay=resolveMentions(t,prices)
  const values=pay.picked.map(m=>m.value)
  const deadline=time.picked.at(-1)?.value||null
  // Keep the original utterance intact until a time is chosen. Explicit
  // 24-hour notation and corrections with an inherited period are unambiguous.
  const chosen=time.picked.at(-1)
  const timesOfDay=[]
  if(chosen?.ambiguous&&clock.test(deadline)){
    const h=Number(deadline.slice(0,2))
    const original=String(text||'')
    let offset=0,from=-1,to=0
    for(const ch of original){
      if(from<0&&offset===chosen.index&&!/\s/.test(ch))from=to
      offset+=ch.normalize('NFKC').replace(/\s/g,'').length
      to+=ch.length
      if(offset>=chosen.end)break
    }
    if(from>=0)for(const hour of [h,h+12]){
      const value=String(hour).padStart(2,'0')+deadline.slice(2)
      timesOfDay.push({value,text:original.slice(0,from)+value+original.slice(to)})
    }
  }
  const direction=pay.picked.findLast(m=>m.mode)?.mode
  const mode=/(?:不(?:必|用|要|再|接受)?议价|不还价|一口价(?:[，。！、,]|$))/.test(t)?'fixed'
    :direction??(/以内|封顶|最多|最高|预算/.test(t)?'max':null)
  const days=[...t.matchAll(/明天|明早|明晚|次日|今天|今晚|今早|今日/g)]
  const day=days.at(-1)?.[0]||''
  let error=''
  if(/后天|下周|下星期|下个月|周[一二三四五六日天]|星期[一二三四五六日天]/.test(t))error='目前只排今天或明天，请明确可交接的日期'
  else if(new Set(days.map(m=>/^明|次/.test(m[0]))).size>1&&!change.test(t)&&!/(?:不是|不要)(?:今|明)/.test(t))error='请确认是今天还是明天交接'
  else if(times.length&&!deadline)error='已去掉原时间，请补充新的交接时间'
  else if(new Set(time.picked.map(m=>m.value)).size>1)error='有多个时间，请明确最晚几点交接'
  else if(prices.length&&!values.length)error='已去掉原出价，请补充新的积分'
  else if(new Set(values).size>1)error='有不同积分，请明确最终预算'
  return {deadline,timesOfDay,mode,values,budget:values.at(-1),allValues:prices.map(m=>m.value),
    tomorrow:/明天|明早|明晚|次日/.test(day),today:/今天|今晚|今早|今日/.test(day),
    corrected:time.edited||pay.edited,error}
}
export function clarifyTime(choices){
  return '请确认是 '+choices.map(c=>c.value).join(' 还是 ')+'。可以直接说上午或下午，尚未匹配。'
}
export function plannedDay(t,tomorrow=false,at=Date.now()){
  if(!clock.test(t))return '';
  const current=new Date(at+8*3600000).toISOString();
  return new Date(at+8*3600000+(tomorrow||t.padStart(5,'0')<=current.slice(11,16)?86400000:0)).toISOString().slice(0,10);
}

// 前后端共用公共点名称。手写的楼栋只用于匹配，不能通过公共点委托向外披露。
export const meetingPlaces=['校园公共区','图书馆门口','食堂门口','驿站门口','体育馆门口','校门口','操场','教学楼大厅','活动中心','服务中心','广场',
  ...Array.from('桂梅竹桃樱枫兰松',g=>g+'园公共区')];
export function handoffIn(text){
  const t=String(text??'').normalize('NFKC').replace(/\s/g,'')
  const candidates=[...t.matchAll(/([桂梅竹桃樱枫兰松]园)(?:公共区|([0-9一二三四五六七八九十两]{1,2})号?[栋楼])?|(?:图书馆|体育馆|校门|食堂|操场|驿站|教学楼|服务中心|活动中心|校医院|广场|校园)(?:东门|西门|北门|南门|门口|大厅|前台|公共区|口)?/g)]
  const targets=[]
  for(const m of candidates){
    const prefix=t.slice(0,m.index),end=m.index+m[0].length,after=t.slice(end)
    if(/(?:别去|不要去|不要送到|不是|不在|别送到|不用去|别到|不去)$/.test(prefix))continue
    if(/(?:从|在|到|去)$/.test(prefix)&&/^(?:帮我|帮忙|顺路)?(?:带|取|拿|买|领|借|打包)/.test(after))continue
    targets.push({index:m.index,end,value:m[1]?m[1]+'公共区':m[0]})
  }
  const chosen=resolveMentions(t,targets).picked
  const last=chosen.at(-1)
  const ambiguous=chosen.length>1 && /或|还是|都可以|任选/.test(t.slice(chosen.at(-2).end,last.index))
  const sensitive=candidates.some(m=>m[2])||/(?:宿舍|寝室|住处|楼下|楼栋|房间|门牌|定位|实时位置|我住|[0-9一二三四五六七八九十两]+号?[栋幢])/.test(t)
  return {place:ambiguous?undefined:last?.value,sensitive,ambiguous}
}
