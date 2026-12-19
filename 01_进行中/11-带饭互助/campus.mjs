export function check(ok, message='请求格式不正确', extra) {
  if (!ok) throw Object.assign(new Error(message), {status:400}, extra)
}
export function fields(value, keys) {
  check(value && typeof value==='object' && !Array.isArray(value)
    && Object.keys(value).length===keys.length && keys.every(k=>Object.hasOwn(value,k)),
    '仅支持虚拟同学和虚拟积分，不能附带个人资料或其他字段')
}
export const halls=['北苑一食堂','东苑二食堂','南苑食堂','西苑食堂','一食堂','二食堂','三食堂','北苑食堂','东苑食堂','南苑一食堂']
const gardens=['桂园','梅园','竹园','桃园','樱园','枫园','兰园','松园']
export const buildings=gardens.flatMap(g=>Array.from({length:12},(_,i)=>g+(i+1)+'栋'))
// 虚拟食堂菜单：前段为 v1.0 原有词表，后段为校园常见口语餐食（均为虚拟菜单项）。
export const meals=('黑椒牛柳饭 黄焖鸡米饭 番茄炒蛋饭 番茄鸡蛋饭 红烧牛肉面 鸡腿饭 咖喱鸡饭 照烧鸡腿饭 番茄牛腩饭 鸡排饭 宫保鸡丁饭 麻辣香锅 牛肉面 热干面 牛肉饭 牛腩饭 炒饭 蛋炒饭 盖浇饭 叉烧饭 米饭 麻辣烫 饺子 沙拉 轻食套餐 套餐 午饭 晚饭 饭 '+
  '三鲜豆皮 豆皮 小笼汤包 小笼包 汤包 过桥米线 米线 猪脚饭 煲仔饭 腊味煲仔饭 酸辣粉 轻食 轻食沙拉 鸭血粉丝汤 牛肉粉 炒粉 炒面 炒河粉 凉皮 肉夹馍 馄饨 抄手 煎饺 水饺 面窝 蛋酒 卤肉饭 烧鹅饭 烤肉饭 石锅拌饭 冒菜 麻辣拌 拉面 刀削面 包子 烧麦 皮蛋瘦肉粥 粥 豆浆 油条 手抓饼 鸡蛋灌饼 汉堡 早饭 早餐 午餐 晚餐 夜宵').split(' ')
const generic=['饭','套餐','午饭','晚饭','早饭','早餐','午餐','晚餐','夜宵']
export const notes=['少辣','微辣','不辣','不要辣','不加辣','不要葱','不要香菜','不加香菜','少油','多加米饭','多点饭','加蛋','带餐具','不用餐具','重物','大份','两份','三份',
  '加辣','少盐','少饭','不要葱花','不要蒜','不要辣椒','汤分开装','多放醋']
export const points=['正门长椅','侧门雨棚']
export const comments=['准时又贴心','沟通很顺畅','谢谢你的耐心','时间可以更准']
export const heavyNotes=['重物','两份','三份']
export const minutes=t=>Number(t.slice(0,2))*60+Number(t.slice(3))
export const clock=n=>[Math.floor(n/60),n%60].map(x=>String(x).padStart(2,'0')).join(':')
const num=s=>s.replace(/[零〇一二两三四五六七八九]?十[零〇一二三四五六七八九]?|[零〇一二两三四五六七八九]+/g,w=>{
  const digit=c=>'零一二三四五六七八九'.indexOf(c.replace('两','二').replace('〇','零'))
  const [a,b]=w.split('十')
  return b===undefined?[...a].map(digit).join(''):10*(a?digit(a):1)+(b?digit(b):0)
})
const alt=list=>new RegExp([...list].sort((a,b)=>b.length-a.length).join('|'))
const specificMeal=alt(meals.filter(m=>!generic.includes(m)))
const genericMeal=alt(generic)
const hallPattern=alt(halls)
const noteList=[...notes].sort((a,b)=>b.length-a.length)
const CN='[0-9零〇一二两三四五六七八九十]'
const periods=/早上|上午|中午|下午|傍晚|晚上|今晚|夜里/
export const hints={
  pickup:'取餐点（如 北苑一食堂、二食堂）',
  destination:'送达楼栋（如 桂园4栋，园区 1–12 栋）',
  deadline:'送达时间（如 12:15 前、十二点半、一点一刻）',
  budget:'互助积分（1–50 虚拟积分，如 8积分）',
  meal:'餐食（虚拟菜单，如 热干面、豆皮、小笼包）'
}
// 口语填充词，只在全部字段提取完后清理；数字与“-”刻意不在其中，避免吞掉房号或负数。
const fillers=('互助激励 有没有人 有没有 能不能 可不可以 谁可以 谁有空 谁能 有谁 有人 哪位 小伙伴 同学 顺路 顺手 顺便 激励 劳驾 加急 急求 尽快 尽量 准时 左右 以内 帮忙带 豚豚 麻烦 拜托 求求 请问 可以 今天 希望 最好 之前 以前 送达 送到 送至 送过来 送来 带到 带过来 拿过来 拿回来 带回来 回来 过来 帮忙 帮帮 帮我 帮带 带回 带上 带份 带个 捎带 捎 来一份 一份 一碗 一盒 一笼 一屉 一个 一下下 一下 愿意 愿付 出价 奖励 预算 跑腿费 辛苦费 感谢费 跑腿 互助 感谢 谢谢 多谢 谢啦 辛苦 不超过 截止 备注 取餐 楼下 门口 打包 外带 好饿 饿了 过早 大家 一起 早上 上午 中午 下午 傍晚 晚上 今晚 夜里').split(' ').sort((a,b)=>b.length-a.length)
const fillerPattern=new RegExp(fillers.join('|')+'|[谁急快请从去在取带捎买份碗盒个回到至前送付愿给出我想要能吗啦吧呀哦的有了和吃你饿嗯呃哈嘿诶哎呢嘛啊,.。!?、:;~…"\'“”‘’()（）【】「」《》·→|]','g')

const deliveryTime=new RegExp(`(早上|上午|中午|下午|傍晚|晚上|今晚|夜里)?(${CN}{1,3})(?::(\\d{2})|[点时]钟?(半|[一二三两]刻|${CN}{1,3})?分?)`)
const price=new RegExp(`(${CN}{1,3})个?(?:虚拟)?积分`)
function asBudget(digits){
  const budget=Number(num(digits))
  check(Number.isInteger(budget)&&budget>=1&&budget<=50,'单笔互助激励限 1 至 50 虚拟积分')
  return budget
}
// 只合并原文里同一项的明确更正。未表明最终选择或遗漏单位时保持原文，交给本人核对。
function revise(s,re,label,validate){
  const hits=[...s.matchAll(new RegExp(re.source,'g'))]
  if(hits.length<2)return s
  const edits=[]
  for(let i=0;i<hits.length;i++){
    const h=hits[i]
    validate?.(h)
    if(!i)continue
    const left=hits[i-1].index+hits[i-1][0].length
    const before=s.slice(left,h.index)
    const change=before.match(/(?:[，,。!！]?(?:不对|说错了|不)[,，。]?)?(?:时间|积分|预算|楼栋|餐食)?(?:改成|改为|改到|换成|换到|调整到|更正为|还是要|最后定在)(?:最多|最晚|上限)?$/)
    check(change,`请明确最终${label}，只写一个或用“改成”说明`)
    edits.push([hits[i-1].index,left],[h.index-change[0].length,h.index])
  }
  for(const [from,to] of edits.reverse())s=s.slice(0,from)+'|'+s.slice(to)
  return s
}

export function parseTask(text) {
  check(typeof text==='string' && text.trim().length>0 && text.length<=140,'请输入 140 字以内的一句话')
  let s=text.normalize('NFKC').replace(/\s/g,'')
  check(!/微信|支付宝|现金|转账|扫码|银行卡|付款码|支付|红包|人民币|钱|[¥￥元块$]|wechat|alipay|pay/i.test(s),'禁止真实支付，只接受虚拟积分（同学互助激励）')
  check(!/学生|学号|姓名|名字|我叫|手机|电话|联系|宿舍号|寝室|房间|房号|门牌|室友|身份证|班级|辅导员|\d{4}|\d{1,3}室|\d+号房|[零〇一二三四五六七八九]{5,}|[A-Za-z@]/.test(s),'请勿输入身份、联系方式或房间号，只能使用虚拟数据')
  check(!/明天|明早|明晚|后天|下周/.test(s),'仅支持当天的互助单，请写今天的送达时间')
  s=s.replace(/快一点|早一点|快点|早点|一点点|稍微/g,'|')
  const found=new Set()
  for(const n of noteList) while(s.includes(n)){found.add(n);s=s.replace(n,'|')}
  const remarks=notes.filter(n=>found.has(n))
  for(const group of [['两份','三份'],['带餐具','不用餐具'],['少辣','微辣','不辣','不要辣','不加辣','加辣','不要辣椒']])
    check(remarks.filter(n=>group.includes(n)).length<=1,'备注有冲突，请确认份数、餐具和辣度')
  s=revise(s,price,'积分',h=>asBudget(h[1]))
  s=revise(s,deliveryTime,'截止时间')
  s=revise(s,hallPattern,'取餐点')
  s=revise(s,/([桂梅竹桃樱枫兰松]园)([0-9一二三四五六七八九十两]{1,3})[栋号幢](?:楼(?!下))?/,'交接楼栋')
  if(/改成|改为|换成|还是要/.test(s)&&!/[和及与或]/.test(s))s=revise(s,specificMeal,'餐食')
  s=s.replace(/不超过|最多|最迟|最晚|上限(?:为)?|封顶/g,'|')
  function take(re) {
    const match=s.match(re)
    if(match) s=s.replace(match[0],'|')
    return match
  }
  const missing=[]
  const pickup=take(hallPattern)?.[0]
  if(!pickup) missing.push('pickup')
  const place=take(/([桂梅竹桃樱枫兰松]园)([0-9一二三四五六七八九十两]{1,3})[栋号幢](?:楼(?!下))?/)
  if(!place) missing.push('destination')
  const time=take(deliveryTime)
  if(!time) missing.push('deadline')
  const pay=take(price)||take(new RegExp(`积分(?:给|是|为)?(${CN}{1,3})个?`))
  if(!pay) missing.push('budget')
  let meal=take(specificMeal)?.[0]
  if(meal){
    check(!specificMeal.test(s),'一次只带一种餐食；需要多份请写备注“两份”，或分两单发起')
    s=s.replace(new RegExp(genericMeal.source,'g'),'|')
  } else meal=take(genericMeal)?.[0]
  if(!meal) missing.push('meal')
  check(!missing.length,`还差 ${missing.length} 项：${missing.map(k=>hints[k]).join('；')}`,{missing})
  const destination=place[1]+num(place[2])+'栋'
  check(buildings.includes(destination),'仅支持虚拟园区 1 至 12 栋')
  const [,near,hh,mm,part]=time
  const period=near??s.match(periods)?.[0]
  let h=Number(num(hh)), m=mm!==undefined?Number(mm):!part?0:part==='半'?30:part.endsWith('刻')?15*Number(num(part[0])):Number(num(part))
  if(['下午','傍晚','晚上','今晚','夜里'].includes(period)&&h<=12) h+=12 // 晚上12点即次日零点，按无效处理
  else if(period==='中午'&&h>=1&&h<=3) h+=12
  else if(!period&&h>=1&&h<=6) h+=12 // 校园用餐语境：未写时段的 1–6 点按下午理解
  check(Number.isInteger(h)&&Number.isInteger(m)&&h<24&&m<60,'截止时间无效，请写 00:00–23:59 之间的当天时间')
  const deadline=clock(60*h+m)
  const budget=asBudget(pay[1])
  check(remarks.length<=3,'最多三项备注')
  const rest=s.replace(fillerPattern,'')
  check(!rest,`无法识别「${rest.slice(0,10)}」：仅支持虚拟菜单、园区、时间、积分和预设备注，请移除私人信息或其他内容`)
  return {meal,pickup,destination,deadline,budget,remarks}
}

const names='薄荷 米粒 橙子 阿栗 云朵 可可 栗球 羽毛 小麦 星芒 海盐 桃酥 泡芙 青柠 木棉 暖阳 小鹿 叶子 布丁 奶糖 波波 糯米 月牙 青团'.split(' ')
const traits='热心派 行动派 慢热派 细节控 规划派 乐天派 随性派 早起党'.split(' ')
export const students=names.map((name,i)=>({
  id:'p'+String(i+1).padStart(2,'0'),name,kind:'虚拟同学',trait:traits[i%8],
  building:gardens[(3*i+1)%8]+(i%12+1)+'栋',
  free:[['10:30','19:00'],['11:30','13:00'],['17:00','19:30'],['11:00','12:45'],['11:30','13:30'],['08:00','18:30']][i%6],
  willingness:['很乐意','看行程','顺路就好'][i%3],credit:99-i*7%16,
  rules:{maxMeters:[1100,800,550,400,700,900][i%6],min:[1,5,6,8,12,4,9][i%7],heavy:i%5===0}
}))
export const ruleLimits={maxMeters:[100,2000],min:[1,50]}
export const defaultRules=()=>Object.fromEntries(students.map(p=>[p.id,{...p.rules}]))
// 虚拟校区模拟，用区间匹配，不向候选发送楼栋或接头点。
export function estimate(task,student) {
  const i=students.indexOf(student)
  const meters=100+(((i<24?i*3:i)+halls.indexOf(task.pickup)*2+gardens.indexOf(task.destination.slice(0,2)))%12)*100
  return {meters,earliest:clock(minutes(student.free[0])+5+Math.ceil(meters/80))}
}
export function filter(student,{meters,deadline,budget,heavy,earliest},rules=student.rules) {
  const {free}=student, reasons=[]
  if(meters>rules.maxMeters) reasons.push('超出顺路距离')
  if(deadline<earliest||deadline>free[1]) reasons.push('空闲时间不符')
  if(budget<rules.min) reasons.push('低于积分预设')
  if(heavy&&!rules.heavy) reasons.push('不接重物')
  return reasons
}

// 扩充早饭、午饭、晚饭和夜间的虚拟路线。档案只用于筛选，不代表已接入的手机。
const extraNames='柚子 小雨 松果 布谷 夏至 芝麻 杨梅 阿茶 冰粉 西柚 春卷 豆沙 棉花 银杏 石榴 麦穗 红豆 桂花 秋梨 小满 果冻 海风 栀子 青麦 云杉 知秋 冬枣 林檎 阿竹 白露 芒果 小溪 南瓜 紫苏 小鹿角 蜜桃 香草 小荷 花卷 阿橘 早樱 晴天 栗子 明月 可颂 蘑菇 慕斯 海苔'.split(' ')
const shifts=[['05:30','10:30'],['09:30','14:30'],['12:00','18:30'],['16:00','23:59']]
for(const [i,name] of extraNames.entries()){
 const lane=i%12
 students.push({id:'p'+(25+i),name,kind:'虚拟同学',trait:traits[i%8],
  building:gardens[(i*5+Math.floor(i/12))%8]+(lane+1)+'栋',
  free:shifts[Math.floor(i/12)],credit:94-(i*5%13),willingness:['很乐意','看行程','顺路就好'][i%3],
  rules:{maxMeters:[1200,900,650,1000][lane%4],min:[1,3,5,7][lane%4],heavy:lane%3!==2}})
}
