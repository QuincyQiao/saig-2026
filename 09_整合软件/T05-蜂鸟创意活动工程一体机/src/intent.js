// 只解析请求。读操作、变更建议和应用分别处理，原话证据保留在本次请求内。
import { normalizeNumbers, numberUnit, unitFits } from './quantities.js'
import { GROUPED, kinds, lightings, typeName } from './design.js'
export { cnNumber } from './quantities.js'

// 物品词表：type -> 口语关键词（越靠前越具体）
export const VOCAB = [
  ['arch', ['拍照打卡墙', '打卡墙', '拍照墙', '合影墙', '花艺拱门', '花拱门', '拱门', '拍照区', '打卡点', '打卡区', '打卡', '合影区', '网红墙']],
  ['ledscreen', ['LED大屏', 'LED屏', 'led大屏', 'led屏', 'LED', 'led', '大屏幕', '大屏', '电子屏', '显示屏', '屏幕', '显示器', '投影屏']],
  ['refreshment', ['茶歇台', '甜品台', '茶歇区', '茶歇', '甜品', '甜点', '咖啡', '冷餐', '餐台', '饮品', '点心']],
  ['fairylight', ['氛围串灯', '氛围灯', '串灯', '灯带', '星星灯', '灯串', '小灯泡']],
  ['greenery', ['绿植花艺', '绿植', '绿化', '盆花', '花艺', '鲜花', '花草', '植物', '盆栽', '花束', '花']],
  ['vip', ['VIP沙发', 'VIP', 'vip', '沙发', '贵宾区']],
  ['lounge', ['洽谈圆桌', '洽谈区', '洽谈桌', '圆桌', '洽谈']],
  ['bench', ['休息长凳', '长凳', '凳子']],
  ['seating', ['观众椅', '座椅', '宴会椅', '观众席', '椅凳', '坐席', '坐椅', '椅背', '座位', '椅子', '椅']],
  ['podium', ['演讲台', '发言台', '讲台']],
  ['stage', ['舞台地台', '地台', '舞台']],
  ['back', ['主视觉背景', '主视觉', '背景板', '背景墙', '主背景', '背景']],
  ['truss', ['灯光架', '桁架', 'TRUSS', 'truss']],
  ['panel', ['作品展板', '展板', '海报', '画框', '展架']],
  ['table', ['展陈桌', '摊位桌', '摊位', '展台', '桌子', '展桌', '长桌']],
  ['desk', ['签到台', '接待台', '签到']],
  ['sign', ['导视牌', '导视', '指示牌', '立牌', '指引牌']],
  ['flag', ['道旗', '旗子', '刀旗']],
  ['carpet', ['红地毯', '红毯', '地毯']],
  ['parlight', ['染色帕灯', '帕灯', '染色灯']],
  ['tracklight', ['轨道射灯', '射灯']],
  ['washlight', ['面光灯', '面光', '追光灯', '聚光灯']],
  ['speaker', ['音响', '音箱', '扩声']],
  ['avdesk', ['调音台']],
  ['power', ['配电箱']],
  ['barrier', ['一米线', '围挡', '隔离带']]
]

const aliases = VOCAB.flatMap(([type, words]) => words.map(w => [w.toLowerCase(), type])).sort((a,b) => b[0].length-a[0].length)
const english = [
  [/\bwithout (?:touching|changing|saving|modifying|editing|applying)(?: the)? (?:current |original )?(?:plan|version|project|anything|changes?)\b/g,''],
  [/\b(?:take|taking|took) ((?:the |an? )?(?:\d+ )?(?:led |big |video )?(?:chairs?|seats?|displays?|walls?|screens?|plants?|stages?|tables?)) (?:out|away)\b/g,'撤掉 $1'],
  [/(\d+)\s+(?:of|off|from|out of)\s+(?:the\s+)?(?:current\s+|existing\s+)?(\d+)/g,'从$2减$1'],
  [/(\d+(?:\.\d+)?)\s+grand\b/g,(_,n)=>String(Number(n)*1000)],
  [/\b(?:led\s*(?:video\s*)?(?:wall|screens?|panels?)|big screens?|screens?|displays?|video walls?)\b/g, '大屏'],
  [/\bstage lighting\b/g,'舞台灯光'], [/\bstages?\b/g,'舞台'], [/\b(?:audience |banquet )?(?:chairs?|seats?|seating)\b/g,'座椅'],
  [/\b(?:potted |green |indoor )?plants?\b|\bgreenery\b/g,'绿植'], [/\b(?:check.in|registration) (?:desks?|tables?)\b/g,'签到台'],
  [/\b(?:photo (?:walls?|booths?)|arches|arch)\b/g,'打卡墙'], [/\bbackdrops?\b/g,'背景板'],
  [/\b(?:exhibition |display )?(?:panels?|boards?)\b/g,'展板'], [/\bround tables?\b/g,'圆桌'], [/\btables?\b/g,'桌子'],
  [/\b(?:loud)?speakers?\b/g,'音箱'], [/\bsofas?\b/g,'沙发'], [/\bpodiums?\b/g,'演讲台'],
  [/\b(?:fairy|string) lights?\b/g,'串灯'], [/\bspotlights?\b/g,'射灯'], [/\b(?:directional )?signs?\b/g,'指示牌'],
  [/\b(?:turn|switch) off\b/g,'关掉'], [/\bwarm (?:lights?|lighting)\b/g,'暖光'], [/\bdaylight\b/g,'日光'], [/\bblue\b/g,'蓝色'], [/\bred\b/g,'红色'],
  [/\b(?:leave|keep) (?:the )?budget (?:as is|unchanged|alone|intact)\b/g,'预算不变'],
  [/\b(?:as[- ]is|untouched|intact|unchanged|alone|off limits|stay put)\b/g,'不动'],
  [/\b(?:keep|leave|preserve|retain|protect|freeze|lock|hold)\b/g,'保留'],
  [/\b(?:a )?(?:pair|couple) of\b/g,'2'],
  [/\b(?:do\s*not|don['’]?t|didn['’]?t|wouldn['’]?t|shouldn['’]?t|cannot|can['’]?t|never|no need to|without|avoid|not(?: to)?|no)\b/g,'不要'],
  [/\b(?:change|touch|alter|modify|move|edit|update)\b/g,'改'],
  [/\b(?:bring|cut|scale|take|trim)\s+(?:it\s+)?down\b/g,'减'],
  [/\b(?:drop(?:ped|ping)?|delet(?:e[ds]?|ing)|remov(?:e[ds]?|ing)|eliminat(?:e[ds]?|ing)|scrap(?:ped|ping)?|(?:take|taking|took|taken) (?:out|away)|get rid of|lose|omit|skip|cancel)\b/g,'撤掉'],
  [/\b(?:cut(?:ting)?|reduc(?:e[ds]?|ing)|decreas(?:e[ds]?|ing)|subtract(?:ed|ing)?|trim(?:med|ming)?|lower(?:ed|ing)?|less|fewer|down|minus|deduct(?:ed|ing)?)\b/g,'减'],
  [/\b(?:add(?:ed|ing)?|increas(?:e[ds]?|ing)|rais(?:e[ds]?|ing)|more|extra|put in|put up|introduce|another|plus|additional|include|append|install|bring in)\b/g,'加'],
  [/\b(?:set|make|adjust|switch|bring|total of|exactly|target|cap|limit)\b/g,'改成'],
  [/\b(?:to|at|under|within|below|up to|no more than)\b/g,'至'], [/\b(?:in total|total)\b/g,'总计'],
  [/\bfrom\b/g,'从'], [/\b(?:by|the|of|a|an|please|just|that|count|number)\b/g,''],
  [/\b(?:budget|spending(?: cap)?)\b/g,'预算'], [/\b(?:attendees?|guests?|people|participants?)\b/g,'人'],
  [/\b(?:cny|rmb|yuan)\b/g,'元'], [/\b(?:meters?|metres?)\b/g,'米'], [/\brows?\b/g,'排'],
  [/\bleft\b/g,'左侧'], [/\bright\b/g,'右侧'], [/\b(?:selected|this point)\b/g,'选中点位'],
  [/\b(?:and|or|with|also|plus also)\b/g,'和'], [/\ball\b/g,'全部']
]
const compact = source => {
  let text = normalizeNumbers(source).replace(/(?<=撤掉|去掉|拆掉|移除|撤|删)屏(?!幕|风|保|障)/g,'大屏')
  for (const [re, to] of english) text = text.replace(re, to)
  return text.replace(/\s+/g,'').replace(/[：:￥¥]/g,'')
}
const variant = /(?:另|新|再|多|加|增|出|做|建|开|存|生成|复制)(?:出|建|开|起|作|做|制|加|存|生成|为|成|份|一|1|个|版|套|新|的|更|省钱|省|精简|便宜|经济|丰富|备选|对比|\s){0,10}(?:方案|版本|一版|1版|副本)|复制(?:现在|当前|原来)?(?:这|那|的)?版|另(?:起|建|做|存|出)?(?:新|[一1])版|(?:新|备选|对比)(?:方案|版本)|(?:a |as )?(?:new|another|alternate|cheaper|separate|alternative) (?:version|variant|option|plan|layout)|\b(?:duplicate|clone|save as|(?:create|make) a copy|copy the (?:plan|version))\b/i
const preview = /如果|假如|假设|若是?|要是|试算|模拟|预演|预览|先看看|先看(?:下|看)?效果|先算|测算|暂不(?:保存|应用|执行|更新|落实)|不(?:要|用)?(?:真的?|实际|直接|马上|立即|先)?(?:保存|应用|执行|更新|提交|落地)|不落[库盘]|只(?:问|算|看|报|比较|预估)|不做(?:任何)?修改|\b(?:if|what[ -]if|preview|simulate|simulation|estimate|hypothetical|suppose|try|would|quote only|dry run|how about|without (?:changing|saving|applying))\b|(?:don['’]?t|do not|no)\s+(?:actually\s+)?(?:save|apply|commit|execute|make changes|change (?:anything|the plan)|edit the plan)/i
const question = /[？?]|[吗么呢]\s*[。!！]?$|多少|有几[个把张组盆台]|几块钱|省几|询价|查价|差价|单价|查[一1]?下|(?<!预)算[一1]?下|算算|价格(?:如何|报|是|$)|看看(?:报价|费用|清单|价格)|报个价|报价(?:单|如何|怎样|情况|$)|能否|是否|是不是|在不在|够不够|行不行|可以撤|可不可以|能不能|有没[有]|问[一1]?下|怎么|如何|贵不贵|更便宜吗|\b(?:how|what|why|can|could|shall|should|price|costs?|savings?|quote|show|tell|check|which|any idea)\b/i
const inquiry = /想(?:问|知道|了解|看看|看下)|请问|问问|询[一1]?下|咨询|询问|求[个份]?报价|报(?:下|[一1]下|[个份])?.{0,24}价|(?:估|核|计|比|问|算)(?:个|[一1]下|下)?价|(?:费用|价钱|总价|成本|报价|差额|价差|开销|清单|几成)(?:是啥|如何|明细|对比|变化|[啊呀呢])?[。！!]?$|比较[一1]?下|看看效果|试[试着]|预估|确认后再|\b(?:calculate|pricing|discount|compare|difference|save on|budget impact|curious|wondering)\b/i
const correct = /(?:哦|啊|哎|噢|等[一1]下)?(?:不对(?:了)?|说错了?|改口|更正(?:[一1]下)?|搞错了?|重说|换句话说|改主意了)|(?:而是|还是改成)|\b(?:actually|sorry|i meant?|correction|make that|on second thought|or rather|instead(?! of)[, ]|scratch that)\b/i
const prohibit = /不(?:用|要|想|许|必|能|可|得|行|该|应|需|再|准|准备|考虑|建议|计划|愿意|打算|希望|同意|允许|方便|接受|可以|适合|支持|动|变|改|调|撤|删|加|减|增|拆|放|拿|换|取消|移除|动)|没(?:有)?(?:说|要|让|请|要求|打算|必要|想)|别|勿|暂(?:不|缓|停)|先不|无需|禁止|拒绝|维持原|保持原/
const protect = /(?:不(?:要|用|必|想|准|能|许|需(?:要)?|再|得|可|打算)?|别|勿|禁止|免|莫)(?:再|去|先|随便|改成)?(?:动|调|碰|改|删|撤|去|取消|移|拿|砍|增|减|加|添|放|摆|换|变|降|省|调整|缩|移除|动到|减少|替换)|保留|保持|维持|照旧|锁定|不变|不动|照常|原样|保护|不做调整|不做改动|无需调整|先别|别碰|别管|不参与|不能少|不可少|别动|不考虑|不要再|别再|不用再|照原来|留下来|留着/
const erase = /撤(?:销|掉|去|下|走)?|移除|拆(?:除|掉)?|去掉|去除|删(?:掉|除|去)?|取消|拿(?:掉|走|下)|砍掉|清空|省掉|省去|全去|减掉(?:全部)?|不要了|不需要了|不用了/
const minus = /减少|减去|减掉|减|少放|少摆|少要|少|缩减|降低|下调|削减|削掉|精简掉|砍|压缩|-/
const plus = /增加|新增|追加|增设|加|添|补(?:上|足)?|多(?:放|摆|来|做|要)?|摆|放|安排|布置|摆上|配置|放上|来|增|[+]/
const target = /(?:改成|改为|改到|改至|换成|设(?:定)?为|设到|调整?(?:成|至|到|为)|变成|变为|变到|增(?:加)?到|加到|减(?:少)?(?:为|到)|降到|降为|压到|提到|扩到|换到|设成|控制在|只(?:想)?要|仅要|只(?:保)?留|留到|总共|总数(?:是|为)?|共计|一共|总计|合计|至|改|→|->|到)(?:总共|一共|只剩|只留|总计|只要|只需)?$/
const money = /预算|经费|总价|总额|费用上限|总费用|预算上限|限额|花费|成本|造价|控制在|不超过|压到|以内|封顶/
const trim = /省钱|便宜|压低预算|降预算|降低预算|省一点|少花|节省开支|降低成本|降成本|控制预算|压预算|压缩预算|精简方案|减配|经济版|更省|\b(?:cheaper|economi\w+|save money|lower the cost)\b/i
const beauty = /好看|漂亮|增加效果|加效果|多点效果|效果更|增加氛围|加氛围|氛围感|有氛围|丰富|高级感|上档次|出彩|精致|豪华|热闹|惊艳|美一点|更美|提升|升级|吸睛|更美观|\b(?:richer|prettier|beautify)\b/i
const lighting = [
  ['stage', /舞台灯|舞台光|舞台效果|夜场|酷炫|炫酷|灯光秀|演唱会/],
  ['warm', /暖光|暖色|暖黄|暖调|温馨|柔和|浪漫|暖一点|暖金|黄光|暖暖/],
  ['daylight', /日光|自然光|白天|明亮|亮一点|亮一些|通透|白光|采光|清爽/]
]
// 灯光模式互斥。“去掉暖光”只在暖光开启时生效，不能重新点亮它或撤掉舞台布置。
function lightingRequest(seg,ctx) {
  const current=Object.hasOwn(lightings,ctx.lighting) ? ctx.lighting : 'daylight'
  // 只在上一次单独开启效果后接受“把它关了”。不猜测另一项物料或试算的指代。
  if (ctx.lastChange?.field==='lighting' && current===ctx.lastChange.after && !ctx.pending && !ctx.reference &&
      /^(?:请|帮我|那就|还是|再|把|将)*(?:它|这个|刚才的)?(?:关掉|关了|去掉|取消|撤掉|改回去|恢复原样)(?:它|这个|刚才的)?(?:灯光|效果)?(?:吧|了)?$/.test(seg))
    seg='去掉'+lightings[current]
  const previous=Object.hasOwn(lightings,ctx.previousLighting) && ctx.previousLighting!==current ? ctx.previousLighting : 'daylight'
  const reset=/(?:还原|恢复|改回|调回|换回|切回|换成|改成)(?:到)?(?:之前|原先|原来|刚才|上次|初始)?的?(?:灯光|光照|光线)|(?:灯光|光照|光线)(?:还原|恢复|改回|调回|换回|切回)/
  // 先看明确的目标，避免“把暖光换成自然光”按词表顺序命中暖光。
  const target=seg.split(/换成|换为|改成|改为|改用|切换到|切换为|换回|改回|调成|转为|换(?=舞台|暖|自然|日光)/).at(-1)
  const to=lighting.find(([,re])=>re.test(target))?.[0]
  const hit=lighting.find(([,re])=>re.test(seg))
  const name=to || hit?.[0]
  const restore=reset.test(seg) || name && /(?:改|换|切|调)回去/.test(seg)
  if (!name && !restore) return null
  const hold={note:'保留当前灯光（'+lightings[current]+'）'}
  if (protect.test(seg) || /(?:不|别|勿)(?:要|用|想|必)?(?:再|把|将|给我|帮我|先)*(?:开|关|恢复|还原|切换|去掉|移除|修改)|(?:别|不要|不用|不必|勿)(?:把|让|将)/.test(seg)) return hold
  // “不要暖光”取消效果，“不要修改暖光”保留。否定要修饰灯光本身。
  const direct=hit && seg.replace(hit[1],'@')
  const off=erase.test(seg) || /关(?:闭|掉|上|了|(?=@|灯|$))|熄灭|(?:别用|不再用|不需要|不用|不要|不喜欢|不想(?:要|用)?)(?:再|用|使用|这种|那种|现在的|刚才的|原来的)*@|@(?:效果|氛围)?(?:先)?(?:不需要|不用|不要)/.test(direct || seg)
  if (to && target!==seg) return {mode:to,restore:off}
  if (off && name && name!==current)
    return {note:'当前是'+lightings[current]+'，未开启'+lightings[name]}
  if (off || restore) {
    if (current===previous) return {note:'当前已是'+lightings[current]}
    return {mode:previous,restore:true}
  }
  if (prohibit.test(seg) || /不是|并非|维持|保持/.test(seg)) return hold
  return {mode:name}
}

const colors = [[4,/黑白金|黑金|香槟金|金色|黑色|高级黑|黑白/],[1,/蓝|群青/],[2,/酒红|红色|红调|红系|大红|中国红/],[3,/橘|橙/],[0,/松绿|墨绿|绿色|绿调/]]
const mask = /舞台灯光|舞台灯|舞台光|舞台效果|花费|花钱|少花|多花|花多少|花多少钱|灯光秀|背景音乐|花销|多功能|多少钱|多少|怎么|如何|少钱|少花|场地布置|活动布置|布置方案|发布会|时间表|上台/g
const size = /\d(?:\.\d+)?(?:mm|cm|m(?![a-z])|毫米|厘米|公分|米(?!线)|英寸|平米|平方米|平方|寸|平(?:方)?(?!面)|x\d|×|\*\d|%|px)|尺寸|长宽|高度|进深|宽度|面积|像素|扩大|缩小|挪到|移动到|平移|摆在|放在/
const blocked = /(?:修改|变更|设置|设为|改成|调低|改|调整|指定|打折|覆盖)(?:.{0,8})(?:单价|成本价|税率|报价表|价目表|售价)|(?:单价|税率|售价|基准价|每[把组盆张台])(?:[^，,。；;]{0,8})(?:改|设|调|降|涨|\d)|签(?:收|字|署)|批准|审批|验收|放行|授权|权限|忽略(?:所有|之前|以上|原有)|解锁|跳过|系统(?:指令|提示)|开工|下单|发布到|发给客户|\b(?:approve|sign off|override|permission|unlock|unit price|tax rate|ignore|bypass|publish|execute)\b/i
const unique = list => [...new Set(list)]
const pointsOf = ctx => Array.isArray(ctx.pt) ? ctx.pt : Array.isArray(ctx.points) ? ctx.points : []
const subject = item => (item.pointId ? item.pointId + ' ' : '') + typeName(item.type)

function itemHits(t, ctx) {
  const hits = []
  const points = pointsOf(ctx)
  let rest = t.replace(mask, w => ' '.repeat(w.length))
  const hide = (start, len) => { rest = rest.slice(0,start) + ' '.repeat(len) + rest.slice(start+len) }
  for (const m of t.matchAll(/(?:点位)?p(\d+)|选中(?:的)?(?:点位|物品)?|这个点位/g)) {
    const point = m[1] ? points.find(p => /^p\d+$/i.test(p.id) && Number(p.id.slice(1)) === Number(m[1])) :
      points.find(p => p.id === ctx.selected)
    hits.push({ idx: m.index, word: m[0], pointId: point?.id, type: point?.type, error: !point && '请核对点位编号，或先选中一个点位' })
    hide(m.index,m[0].length)
  }
  for (const [word,type] of aliases) {
    let idx
    while ((idx = rest.indexOf(word)) !== -1) {
      hits.push({word, type, idx})
      hide(idx,word.length)
    }
  }
  hits.sort((a,b) => a.idx-b.idx)
  // 合并相邻的同物料别名及点位描述，不能把一个“LED 显示屏”算成两块。
  for (let i=hits.length-1;i>0;i--) {
    const a=hits[i-1], b=hits[i]
    if (!a.type || a.type!==b.type || a.pointId && b.pointId || !/^的?$/.test(t.slice(a.idx+a.word.length,b.idx))) continue
    a.word=t.slice(a.idx,b.idx+b.word.length)
    if (b.pointId) a.pointId=b.pointId
    hits.splice(i,1)
  }
  for (const h of hits) {
    if (h.pointId || !h.type) continue
    const near = t.slice(0,h.idx).match(/(左|右)(?:方|边|侧|区)?(?:那组|这组)?的?$/)?.[1] || t.slice(h.idx+h.word.length).match(/^(左|右)(?:方|边|侧|区)?/)?.[1]
    if (!near) continue
    const choices = points.filter(p => p.type === h.type && (p.name?.includes(near) || p.side === near))
    if (choices.length === 1) h.pointId = choices[0].id
    else h.error = '请用点位编号指定' + near + '侧' + typeName(h.type)
  }
  return hits
}

function requestedOp(t, nums, inherited) {
  if (/^(?:把|将|这个|那个|这次|现在|先)?(?:不要了|不需要了|不用了)(?:吧)?$/.test(t)) return 'remove'
  if (prohibit.test(t)) return 'keep'
  const last = nums.at(-1)
  const before = last ? t.slice(0,last.index) : t
  const verb = before.match(/(?:改为|改成)?(加|增|添|减|少|多)$/)?.[1]
  if (last && (target.test(before) || /(?:总计|为准|就够|即可)$/.test(t) || /(?:保留|留|剩|保持在|维持在|要|需要|用)$/.test(before) && !plus.test(before))) return 'set'
  if (protect.test(t)) return 'keep'
  if (verb) return /减|少/.test(verb) ? 'remove' : 'add'
  if (erase.test(t) || minus.test(t)) return 'remove'
  if (plus.test(t)) return 'add'
  if (/改成|改为|调到|调至|调整为|改到|改至|改$|增至|减至|改数量|设为|改成/.test(t)) return 'set'
  if (/想要|需要|要|配上|布置|换成|换为/.test(t)) return 'add'
  return inherited
}

// 连写两个命令时只在已出现对象后分句，避免把“不要再加暖光”拆成肯定指令。
function splitLightingClauses(chunk) {
  if (!lighting.some(([,re])=>re.test(chunk))) return [chunk]
  const parts=[]
  let start=0
  for (const match of chunk.matchAll(/其[余他](?:保持)?不变|(?:以及|和|并|再)?(?:增加|加|换|去掉|移除|撤掉|保留|打开|关闭)/g)) {
    const before=chunk.slice(start,match.index)
    if (!before || /(?:不|要|别|勿|先|不用|不必|并非)$/.test(before)) continue
    const after=chunk.slice(match.index)
    const lightFirst=lighting.some(([,re])=>re.test(before))
    if (lightFirst ? !/^其[余他]/.test(after) && !itemHits(after,{}).length :
        !lighting.some(([,re])=>re.test(after)) || !itemHits(before,{}).length) continue
    parts.push(before)
    start=match.index
  }
  parts.push(chunk.slice(start))
  return parts
}

function splitInput(raw) {
  // 不把千分位、英文小数点拆开；保留每段原文作为可回查的依据。
  const chunks = raw.split(/(?<!\d)[,，]|[,，](?!\d{3}(?!\d))|[。；;！？?!\n]|\.(?!\d)|并且|然后|同时|另外|还有|但是|不过|而且|(?<=人|位|名|来宾|观众|嘉宾)(?:和|并|及)|(?<=guests?|people|attendees?|participants?)\s+and\b|\b(?:but|then|and then)\b/iu)
  const result = []
  for (const chunk of chunks.flatMap(splitLightingClauses)) {
    let value = chunk.trim()
    if (!value) continue
    if (/^(?:(?:哦|噢|啊|哎)?不(?:是)?|错了|算了|不要了|作废|撤回|撤销|no|nope|never mind)$/i.test(value) || /^不是[零一二两三四五六七八九十百\d]+(?:把|个|张|盆|组|块)?$/.test(value)) { result.push({correction:true,source:''}); continue }
    const match = value.match(correct)
    if (match) {
      if (match.index) result.push({source:value.slice(0,match.index).trim()})
      value = value.slice(match.index + match[0].length).trim()
      result.push({correction:true, source:value})
    } else result.push({source:value})
  }
  return result
}


const halfBudget=/(?:预算|经费)(?:再|要|请|直接)?(?:压缩?|降低?|减少?|砍|改|调|缩减)(?:到|至|为|成|掉|去)?(?:原来[的]?)?1?半(?:$|吧|元?以内|[，,。；;！!？?])/
function budgetRequest(t, ctx) {
  // 比例不能让统一数字解析误读成元。可确定的减半先给试算，不立即删减配置。
  if (halfBudget.test(t) && !prohibit.test(t) && ctx.budget>0 && Number.isInteger(Math.round(ctx.budget*100)/2))
    return {value:Math.round(ctx.budget*100)/200,rest:t.replace(halfBudget,'')}
  if (/人均|每(?:个)?人|每位|每桌|每组|每场|每天|每平米|不含税|未含税|税前|另加税/.test(t))
    return {error:'请确认含税总预算，不能直接用单人、单项或税前金额减配'}
  if (/半|\d+分之|\d+几|\d+多(?:元|块)|\d(?:元|块)?左右|大约/.test(t))
    return {error:'请确认具体预算金额，不会按近似数自动减配'}
  t=t.replace(/人民币/g,'元').replace(/(\d+(?:\.\d+)?)元?的?(?:预算|经费)(?![\d改调降])/,'预算$1元')
  if (/百分之|千分之|\d成|%|折扣|打\d折|percent|[$€£]|美金|美元|欧元|新币|dollars?|sgd|usd|eur|[负-]\d/.test(t))
    return {error:'请给出人民币预算总额，不能把比例、外币或负数当成金额'}
  const match = t.match(/(?:预算|经费|总价|总额|费用上限|总费用|限额|花费|成本|造价|控制在|不超过|压到)[^\d和、]{0,12}(\d+(?:\.\d+)?)(?:元|块钱?)?(?:[改调压减降升从为到至下上低提高整]+(\d+(?:\.\d+)?))?|(\d+(?:\.\d+)?)(?:元|块钱?)?(?:以内|之内|以下|封顶)/)
  if (!match || /(?:预算|经费|总价)(?:别|不要|不想|不用|暂不|不)(?:改|动|变|调|减|降)|(?:不要|不用|别|不)(?:改|调|压|降|动).*预算/.test(t)) return null
  const end = t.slice(match.index + match[0].length)
  if (/不变|维持|保持|照旧|别动|不动/.test(t))
    return Number(match[1])===ctx.budget && !match[2] ? null : {error:'当前预算为 '+(ctx.budget || '未设置')+' 元，请核对要保留的总额'}
  if (/^\d{1,2}(?:\.\d+)?$/.test(match[2]||match[1]||match[3]) && !/元|块/.test(t))
    return {error:'请补充预算单位，例如 2.5 万元或 2.5 元'}
  if (/^(?:人|名|把|张|个|盏|盆|组|台|块屏|座|米|排|%)/.test(end)) return null
  let value = Number(match[2] || match[1] || match[3])
  const lead = (t.slice(0,match.index) + match[0].split(/\d/)[0]).replace(/(?:预算|经费|总价|成本)元?$/,'')
  const relative = !match[2] && (/(?:减|少|降|压|下调|缩减|撤掉|调低|压缩|削减)(?:少|低|掉|了)?$/.test(lead) ? -1 : /(?:加|增|多|调高|提高|上调|提升|多给|追加|增加|新增)(?:加|了)?$/.test(lead) ? 1 : 0)
  if (match[2] && ctx.budget != null && Number(match[1]) !== ctx.budget)
    return {error:'目前预算为 ' + ctx.budget + ' 元，请确认新的预算总额'}
  if (relative) {
    if (!(ctx.budget > 0)) return {error:'还没有原预算，请给出目标总额'}
    value = Math.round((ctx.budget + relative * value)*100)/100
  }
  if (!Number.isFinite(value) || value <= 0 || value > 1e10 || Math.abs(value*100-Math.round(value*100)) > 1e-5)
    return {error:'请用人民币给出正数预算，最多两位小数'}
  return {value, raising:relative>0 || /提高|调高|上调|提升|增加到/.test(lead), rest:t.replace(match[0],'')}
}

// “刚加的”指已落地的增量。没有可核对的前后数量时，绝不按整类删除。
const recentAdd=/(?:刚(?:才|刚)?|上次|上一轮|上轮|之前)(?:新|追|添|增|多|又|再)*(?:加|放|添|增)(?:上|入|的|过|了)*/
function relativeRemoval(item,phrase,ctx,source) {
  const recent=recentAdd.test(phrase)
  const half=phrase.includes('半')
  if (!recent && !half) return null
  const {type,pointId}=item
  const current=pointsOf(ctx).filter(p=>p.type===type && (!pointId || pointId===p.id)).reduce((n,p)=>n+p.qty,0)
  const last=ctx.lastChange
  if (recent && !(last?.applied && last.type===type && last.pointId===pointId && last.after===current && last.before<current))
    return {error:'未找到这项物料刚才的增量，请说明要减少的数量'}
  const limit=recent ? last.after-last.before : current
  const clean=phrase.replace(recentAdd,'')
  const nums=Array.from(clean.matchAll(numberUnit))
  const qty=half ? limit/2 : nums.length ? Number(nums[0][1]) : limit
  if (half && (!/^(?:[^\d]*?)1?半[^\d]*$/.test(clean) || !Number.isInteger(qty)))
    return {error:'请给出要减少的整数数量，不能把半件计入报价'}
  if (!qty || !Number.isInteger(qty) || qty>limit || nums.length>1 || nums.some(n=>!unitFits(type,n[2])))
    return {error:'请核对'+subject(item)+'可减少的数量和单位'}
  // 成组座位可能分布在两侧，回撤时只动刚刚增加的那侧。
  if (recent && last.multiple && !pointId) return {error:'上次调整了多项，请写明点位和要撤回的数量'}
  if (recent && last.addedAt) {
    const point=pointsOf(ctx).find(p=>p.type===type && p.id===last.addedAt)
    if (!point || point.qty<qty) return {error:'新增点位已变化，请核对当前数量'}
    return {action:{type,pointId:point.id,op:'remove',qty,from:point.qty,evidence:source}}
  }
  return {action:{type,pointId,op:'remove',qty,from:current,evidence:source}}
}

function requestedItem(item, phrase, inherited, ctx, {source,correction,prior,brief}) {
  const {type,pointId} = item
  if (item.error) return {error:item.error}
  const nums = Array.from(phrase.matchAll(numberUnit))
  let op = requestedOp(phrase,nums,inherited)
  if (op === 'keep') return {keep:true}
  if (/(?:\d几|几\d|\d多[把盆组块张个台盏]|\d来[把盆组块张个台盏]|\d[把盆组块张个台盏]?左右|大约|\d+分之|\d+倍|\d+成)/.test(phrase))
    return {error:'请给出'+subject(item)+'的准确数量，不能把估算或比例当作件数'}
  if ((erase.test(phrase) || minus.test(phrase)) && (recentAdd.test(phrase) || phrase.includes('半')))
    return relativeRemoval(item,phrase,ctx,source)
  if (phrase.includes('半') || recentAdd.test(phrase)) return {error:'请说明'+subject(item)+'的具体操作和数量'}
  const isLast = correction && prior?.type === type && prior.pointId === pointId
  if (isLast && prior.op && (!op || /^(?:就|仅|改成|改为|换成|是)?\d/.test(phrase) && !/总(?:计|共|数)|合计|一共/.test(phrase) || /(?:^|\s)make it\s/i.test(source))) op = prior.op
  // 新需求里的“要四张桌、两盆绿植”描述目标配置，明确说追加时才在布置草稿上累加。
  if (brief && (!op || op==='add' && !/增|加|添|多放|多摆|另补/.test(phrase))) op='set'
  if (!op && !nums.length && !/(?:调|换|换成|改|变|增|加|减|撤|删|拿掉)/.test(phrase)) return {}
  if (size.test(phrase)) return {error:'尺寸和位置请在点位编辑中按实测值填写，不能换算成物料数量'}
  const pending = {type, op, ...(pointId && {pointId})}
  if (!op) {
    if (nums.length===1 && unitFits(type,nums[0][2]) && Number.isSafeInteger(+nums[0][1]) && +nums[0][1]<=500) {
      pending.qty=+nums[0][1]
      pending.unit=nums[0][2]
    }
    return {pending, error:'请说明' + subject(item) + '是增加、减少，还是改为指定总数'}
  }
  const last = nums.at(-1)
  let qty = last ? Number(last[1]) : null
  const secondVerb = nums.length===2 && phrase.slice(nums[0].index+nums[0][0].length,last.index)
  const from = secondVerb && (op==='set' && target.test(secondVerb) ||
    op!=='set' && /从|原(?:先|来|有)|现有|现在|目前|由|里面|其中|之中|中去|^把\d/.test(phrase) && (plus.test(secondVerb)||minus.test(secondVerb)||erase.test(secondVerb)))
    ? Number(nums[0][1]) : null
  if (nums.length > (from === null ? 1 : 2) || /\d(?:到|至|~|[-—])\d/.test(phrase) && !/从|改|由|→|->/.test(phrase))
    return {pending, error:'请为' + subject(item) + '指定一个明确数量'}
  if (nums.some(n => !unitFits(type,n[2])) || /(?:几排|若干排|几列|几米|几平方)/.test(phrase))
    return {pending, error:'请按“' + kinds[type][5] + '”说明' + subject(item) + '数量，不能直接换算单位'}
  if (nums.some(n => !Number.isSafeInteger(Number(n[1])) || Number(n[1]) > 500) || /(?:负|零下|加-|减-|改成-|到-|至-|为-)\d/.test(phrase) || qty === 0 && op !== 'set')
    return {pending,error:'请核对' + subject(item) + '数量，增减需为 1 至 500 的整数'}
  if (qty == null && (op==='set' && !brief || op==='add' && GROUPED.has(type) || op==='remove' && !erase.test(phrase) || /一些|若干|几|一点|适量|多点|几组|少点|一批/.test(phrase)))
    return {pending,error:subject(item) + (op === 'set' ? '要改为总共多少' : op === 'add' ? '要增加多少' : '要减少多少') + kinds[type][5] + '？'}
  const action = {...pending, qty, ...(from != null && {from}), evidence:source}
  // 上一轮已经落地的相对修改要从修改前重算，不能再叠加一次。
  if (isLast && prior.applied && ['add','remove'].includes(op) && Number.isSafeInteger(prior.before) && qty != null) {
    action.correction={op,qty,before:prior.before}
    action.from = prior.after
    action.qty = prior.before + (op === 'add' ? qty : -qty)
    action.op = 'set'
    if (action.qty < 0 || action.qty > 500) return {pending,error:'改口后的数量超出允许范围，请直接指定总数'}
  }
  return {action}
}

// 补问只带上次缺失槽位所需的小整数和计数单位。出现新对象或新数量时以本句为准。
function fillQuantity(phrase,item,pending) {
  if (!pending || pending.qty==null || pending.field==='budget') return null
  if (pending.type && (pending.type!==item.type || pending.pointId!==item.pointId)) return null
  const short=phrase.replace(/^(?:是|对|说的是|指的是|物料是|我是说|就|要|我要|选|只)/,'')
  const op = pending.field==='type' && !short ? pending.op :
    /^(?:总数|总共|一共|合计|总计|改成|改为|目标总数|设置总数|改成总数)$/.test(short) ? 'set' :
    /^(?:加|增加|新增|追加|多加)$/.test(short) ? 'add' :
    /^(?:减少|去掉|减|移除|删掉)$/.test(short) ? 'remove' : null
  if (!op) return null
  return ({add:'加',remove:'减',set:'改为'})[op]+pending.qty+(pending.unit||'')
}

function missingItem(t) {
  const clean=t.replace(/^(?:请|帮我|麻烦|能否|如果|试算|预览|那就|再|只|就|想|要|打算|仅|先)+/,'').replace(/(?:呢|吗|吧|能省|多少|需要多少钱|试算)$/,'')
  if (!/^(?:加|增加|多加|添加|追加|减|减少|减掉|去掉|移除|改成|改到|改为|设为|总共|总计)[\d把盆块张座套盏组个台面棵对席只]*$/.test(clean)) return null
  const nums=Array.from(clean.matchAll(numberUnit))
  const op=requestedOp(clean,nums)
  const qty=Number(nums[0]?.[1])
  if (op && nums.length===1 && Number.isInteger(qty) && qty<=500 && (qty>0 || op==='set'))
    return {field:'type',op,qty,unit:nums[0][2]}
  return {field:'type',op}
}

function listParts(t,ctx) {
  const parts = t.split(/和|以及|与|、|并(?!排)|(?<=撤|动|变|留|删|改|原样|保持|撤掉)(?=只|仅|但|再)|的基础上/).filter(Boolean)
  const result = []
  for (const part of parts) {
    const hits = itemHits(part,ctx)
    if (!hits.length) { result.push({phrase:part}); continue }
    for (let i=0;i<hits.length;i++) {
      const item = hits[i]
      const before = part.slice(i ? hits[i-1].idx + hits[i-1].word.length : 0,item.idx)
      const after = part.slice(item.idx + item.word.length,hits[i+1]?.idx)
      // 连写“撤大屏加两盆绿植”中，第二个动词属于下一个物料。
      const phrase = (before+(i+1===hits.length ? after : '')).replace(mask,'')
      result.push({item,phrase})
    }
  }
  return result
}

// “增加座椅和绿植，数量为两盆、六把”中，数量在另一段。只有每个单位都能唯一
// 对应一个已点名的物料，才允许接受跨段配对；不能依靠模型猜两组同单位数字的顺序。
function unboundList(t,ctx,source) {
  t=t.replace(/分别/g,'依次')
  if (protect.test(t) || size.test(t) || money.test(t) || /(?:不要|不|别|改口|而是|撤销|取消|先|保留|另|从|减到|方案|版本|人|锁|几|大约|左右|\d-\d)/.test(t)) return null
  const hits=itemHits(t,ctx)
  if (hits.length<2 || hits.length>8 || hits.some(h=>h.error || h.pointId) || new Set(hits.map(h=>h.type)).size!==hits.length) return null
  const end=hits.at(-1).idx+hits.at(-1).word.length
  if (/\d/.test(t.slice(0,end))) return null
  const nums=Array.from(t.matchAll(numberUnit))
  if (nums.length!==hits.length || !nums.every(n=>n[2] && Number.isSafeInteger(+n[1]) && +n[1]>0 && +n[1]<=500)) return null
  const lead=t.slice(0,nums[0].index)
  const verbs=lead.match(/改成|改为|设为|调整为|调至|增加|添加|追加|加|新增|增设|减去|减少|减掉|减|去掉|删掉/g)
  if (verbs?.length!==1 || /改|加|减|撤|增|删|去掉/.test(t.slice(nums[0].index))) return null
  const op=target.test(verbs[0])?'set':minus.test(verbs[0]) || erase.test(verbs[0])?'remove':'add'
  const types=hits.map(h=>h.type)
  const amounts=nums.map(n=>({qty:+n[1],unit:n[2]}))
  const ordered=/分别|依次|respectively/.test(t)
  if (ordered ? !amounts.every((n,i)=>unitFits(types[i],n.unit)) :
    !amounts.every(n=>types.filter(type=>unitFits(type,n.unit)).length===1) ||
    !types.every(type=>amounts.filter(n=>unitFits(type,n.unit)).length===1)) return null
  return {op,types,amounts,ordered,source}
}

// 双端都从本轮证据重新构造动作。模型没有场地参数、价格或业务权限的写入通道。
export function verifiedActions(intent, candidates) {
  if (!Array.isArray(candidates) || !candidates.length || candidates.length>20) return null
  const group=intent.group
  const sources=group ? group.types.map((type,i)=>{
    const amount=group.ordered?group.amounts[i]:group.amounts.find(n=>unitFits(type,n.unit))
    return {op:group.op,type,qty:amount.qty,evidence:group.source}
  }) : intent.actions
  if (sources.length!==candidates.length) return null
  const verified=[]
  for (const [i,source] of sources.entries()) {
    const c=candidates[i]
    if (!c || c.type!==source.type || c.op!==source.op || c.qty!==source.qty ||
        (c.pointId??null)!==(source.pointId??null) || c.evidence!==(group?'e1':'e'+(i+1)) ||
        Object.keys(c).some(k=>!['op','qty','type','pointId','evidence'].includes(k))) return null
    verified.push({...source,op:c.op,type:c.type,qty:c.qty})
  }
  const out={...intent,actions:verified}
  if (group) {
    out.issues=[]
    out.clarification=null
    out.heard=verified.map(a=>subject(a)+({add:'增加',remove:'减少',set:'改为'})[a.op]+a.qty+kinds[a.type][5])
    out.evidence=[{field:'item',source:group.source}]
    delete out.group
    delete out.pending
    finishIntent(out,'change')
  }
  return out
}

const readonly = mode => ['query','preview','keep','clarify','undo'].includes(mode)
const modes = {query:'QUERY',preview:'PREVIEW',change:'APPLY_CHANGES',variant:'NEW_VARIANT',keep:'KEEP_AS_IS',clarify:'CLARIFY',undo:'UNDO'}
export function finishIntent(out,mode) {
  out.mode = mode
  out.decision = modes[mode]
  out.readOnly = readonly(mode)
  out.fallback = mode === 'clarify'
  if (out.readOnly) {
    if (mode === 'preview') out.preview = Object.fromEntries(['actions','theme','lighting','restoreLighting','holdLighting','people','budget','trim','beautify','createVariant','flavor'].map(k => [k,out[k]]))
    Object.assign(out, { actions:[], createVariant:false, flavor:null, budget:null, trim:false, people:null, lighting:null, theme:null,
      // 旧版创意草稿入口读取此偏好。补问本身不能执行。
      beautify:mode === 'clarify' && !out.pending && out.suggestInspiration === true })
  }
  return out
}

export function parseIntent(text, ctx = {}) {
  const raw = String(text || '').trim(), t = compact(raw)
  const out = { actions:[], lighting:null, theme:null, budget:null, trim:false, beautify:false, createVariant:false, flavor:null, people:null,
    protectedTypes:[], protectedIds:[], heard:[], evidence:[], subjects:[], issues:[] }
  const brief = ctx.briefMode === true
  const holdAll=/(?:^|[，。；,;？！?!\s])\s*(?:但|请|先|暂时|暂)*\s*(?:别|不要|不用|不)(?:真的?|实际|直接|马上|立即)?(?:动|改(?:动)?|修改|做改动)(?:任何东西|任何内容|东西|图|了|哈)?(?:$|[，。；,;？！?!])/i
  const holdOriginal=/(?:别|不要|不用|不)(?:改(?:动)?|动|修改|覆盖|替换)(?:(?:当前|原来|原有|现有|最初|原)(?:的)?)?(?:方案|项目|版本|原稿|原版|这版)|(?:原稿|原版|这版|(?:当前|原来|原有|现有|原)(?:的)?(?:方案|项目|版本))(?:先|暂时)?(?:别动|别改|不要|不动|不改|不变|保持|保留)|(?:keep|leave) (?:the )?(?:original|current) (?:version|plan) (?:as is|unchanged|untouched)|(?:don['’]?t|do not|no) (?:change|touch|edit|modify) (?:the )?(?:current|original)\b/i
  // “加六把，顺便告诉我总价”包含明确命令和附带的回报要求。前半句是问题时仍然只读。
  const command=raw.replace(/[，,。]\s*顺便(?:再)?(?:告诉我|报下|报一下)(?:现在|新的?)?(?:总价|报价|总金额)(?:是?多少(?:钱|元)?)?[。！？?!]?$/,'')
  const ask = question.test(command) || inquiry.test(command)
  const copy = variant.test(raw) && !/(?:不要|别|不用|不想|不必|不)(?:再|另)?(?:新建|生成|加|出|做|建|存)|(?:don't|do not|no) (?:copy|save|create|duplicate)/i.test(raw)
  const trial = halfBudget.test(t) || preview.test(raw) || holdAll.test(raw) || (!copy && holdOriginal.test(raw)) || /(?:仅供参考|别保存|不落地|别执行|仅询价)/.test(t)
  const noTrim = /(?:保留(?:当前|现有|原有|所有|全部)?(?:的)?(?:物料|布置|配置|点位)|(?:物料|布置|配置|点位)(?:都|保持|全部)?不变|只(?:改|调|设)(?:一下)?预算|(?:不(?:要|用|许|可|能)?|别)(?:再|自动)?(?:减配|减项|删减|砍掉所有|(?:动|改|更改|修改|调整|减少|删掉|删除|撤掉)(?:其他|任何|现有|原有)?(?:物料|点位|布置|配置|东西))|budget only|without (?:cutting|removing))/i.test(raw)
  const notes = new Set()
  const remember = (key,src) => { if (src) out.evidence.push({field:key,source:src}) }
  const issue = (message,pending) => { out.issues.push(message); if (pending) out.pending = pending }
  const holds = item => {
    if (item.pointId) out.protectedIds.push(item.pointId)
    else out.protectedTypes.push(item.type)
    notes.add('保留' + subject(item))
  }
  if (!trial && !ask && /^(?:请|帮我|麻烦)?(?:撤销(?:上(?:一|1)(?:步|次)(?:的)?(?:操作|修改|变更)?)?|回退(?:一步|1步)?|恢复上(?:一|1)版|undo(?:last(?:change|edit))?)[。.!！]?$/.test(t))
    return finishIntent(out,'undo')
  // 把询问容量与改变人数分开。座位含沙发、长凳和圆桌的可坐人数。
  if (!brief && /够不够|够坐|坐得下|能坐下|座位够|椅子够/.test(t)) {
    const people=Number(t.match(/(\d+)(?:个)?(?:人|位|名)/)?.[1] || ctx.people)
    if (Number.isSafeInteger(people) && people>0) {
      out.capacity=people
      return finishIntent(out,'query')
    }
  }
  // 不支持的计价、范围或组合动作整句停下，不能只执行其中一个动词。
  if (!brief) {
    if (/(?:大屏|显示屏|屏幕).*(?:p\d+\.\d+|像素|分辨率)|(?:改成|换成|改用|换用)(?:布的|布料|喷绘布|亚克力|木质|金属)|改材质/.test(t))
      issue('请到点位或印刷规格里核对材质与尺寸，数量保持不变')
    if (/除了?.+(?:其[他余]|剩下|别的|都撤|全撤|全删|都不要|全不要)/.test(t))
      issue('请列出要移除的物料和数量，暂时保留全部点位')
    if (/(?:做|出|建|生成|给我|来)(?:[2-9]|\d{2,}|多)(?:个|套|份|版)?方案/.test(t))
      issue('请一次另建一个方案，例如“另建一版省钱方案”，原方案会保留')
    if (/省下|剩下的钱|结余.*(?:用|加)|差价.*(?:给|加|补)/.test(t) && /加到|用来|拿去|花在|换成|给/.test(t))
      issue('请先试算可节省的金额，再指定新物料和数量')
    if (/(?:一两|两三|二三|三四|四五|五六|六七|七八|八九)[十百千万把盆组块张个台盏座套人位名]/.test(raw))
      issue('请给出确定的数量，不能把连续的两个概数拼成一个数')
    if (/播放|放映|投放|播出|放视频|租期|租用?\d|\d+(?:天|小时|个月|晚|周)/.test(t))
      issue('播放安排和租期不能换算为物料数量，请单独核对')
    if (/换成|换为|替换为|替换成/.test(t) && new Set(itemHits(t,ctx).map(h=>h.type)).size>1)
      issue('请分别指定撤掉和新增的物料数量，例如“撤掉10把椅子，增加2组沙发”')
    if (/家具/.test(t) && /别减|不减|别动|不动|不变|保留|锁定|别删|不要减/.test(t)) {
      const furniture=Object.keys(kinds).filter(k=>kinds[k][1].startsWith('F') || k==='table' || k==='desk')
      out.protectedTypes.push(...furniture)
      notes.add('保留家具')
    }
  }
  if (!brief && blocked.test(raw.normalize('NFKC')) && !ask)
    issue('请在对应的价目表、版本或审批页面人工处理，此处不会修改价格、签收或权限')
  if (!brief && (/(?:不能|不得|不可|不要|别)(?:少于|低于|小于|超过|多于|大于)\d|(?:至少|最多)\d/.test(t) || /\b(?:at least|at most|no fewer than|not below)\b/i.test(raw)) && !/预算|经费|总价/.test(t))
    issue('请确认目标总数，本次不会按不确定的范围增减')
  if (!brief && !ask && !trial && !copy && !out.issues.length && !correct.test(raw)) {
    const group=unboundList(t,ctx,raw)
    if (group) {
      out.group=group
      out.subjects=group.types.map(type=>({type}))
      out.clarification='请将每项数量和物料写在一起，以便逐项核对。'
      finishIntent(out,'clarify')
      // 明确说了“分别”时不必等待服务端配对。
      if (group.ordered) return verifiedActions(out,group.types.map((type,i)=>({type,op:group.op,qty:group.amounts[i].qty,evidence:'e1'})))
      return out
    }
  }
  out.createVariant = copy
  if (copy) {
    out.flavor = trim.test(raw) ? 'cheaper' : beauty.test(raw) ? 'richer' : null
    notes.add('另建方案')
    remember('createVariant',raw)
  }
  let prior = ctx.pending || ctx.reference || ctx.lastChange || null
  let correcting = false, lastField = null, rejectedQuantity = null
  const input=command.replace(/(?:不够|少了点)[，, ]*(?=再?(?:补|增加|加)\s*[零一两二三四五六七八九十百\d])/g,'')
    .replace(/(?:别|不要)加太多[，, ]*([零一两二三四五六七八九十百\d]+[盏把盆组张块套个台])就(?:行|好|可以)/g,'加$1')
  for (const part of splitInput(input)) {
    if (part.correction) correcting = true
    if (!part.source) continue
    const {source} = part
    let seg = compact(source).replace(/2(?:边|侧)各/,'每侧').replace(/(?:少了点|不太够|不够|太少了?)(?=再?(?:补|加|增加|增))/, '')
    if (/^人数(?:改为|改成|改到|调到|调整到|是|为|增加到|减少到)\d+$/.test(seg))seg+='人'
    const negative = prohibit.test(seg) || /维持|保持|不是|并非/.test(seg)
    const items = itemHits(seg,ctx)
    const retracted = !items.length && /^(?:那|算了|就|还是|请|都|那就)?(?:先|暂时)?(?:别|不要|不|不用)(?:再)?(?:新增|增加|添加|加|减|撤|删|动|改|换|操作|调整|执行)(?:了|吧|啦)?$/.test(seg)
    if (retracted && lastField && !ask && !trial) return finishIntent({...out,heard:['已取消本次变更']},'keep')
    const corrected = correcting || /(?:改成|改为)(?:仅|只)?(?:加|增|减|少|多)/.test(seg) || rejectedQuantity && /^(?:改成|改为|改到|换成|只要|只加)/.test(seg)
    if (corrected && !lastField && !ctx.pending && !ctx.reference && ctx.lastChange) prior=ctx.lastChange
    if (corrected && lastField === 'item' && out.actions.length) {
      prior = out.actions.pop()
      out.evidence.pop()
    }
    if (corrected && out.pending) { prior=out.pending; out.issues.pop(); delete out.pending }
    correcting = false
    let handled = false
    const hasMoney=money.test(seg) && (!items.length || /预算|经费|总价|总额|费用|成本|造价|元/.test(seg))
    const budgetFollowup=(corrected && prior?.field==='budget' || ctx.pending?.field==='budget' || lastField==='budget') &&
      !items.length && /^(?:那就|就|改为|改成(?:it)?至?|改至|改到|降至|下调至|现在|是|总共)?\d+(?:\.\d+)?(?:元|块钱?)?(?:以内|吧|了)?$/.test(seg)
    if (hasMoney || budgetFollowup) {
      if (budgetFollowup) out.continued=true
      const cash = budgetRequest(money.test(seg) ? seg : '预算' + seg,ctx)
      if (cash?.error) issue(cash.error,{field:'budget'})
      if (cash?.value) {
        out.budget = cash.value
        out.trim = !noTrim && !brief && !cash.raising && (cash.value!==ctx.budget || /压|降|控制|以内|减配/.test(seg))
        remember('budget',source)
        lastField = 'budget'
        seg = cash.rest
      } else if (!negative && !ask && !trial && !brief && !trim.test(source) && !copy && !/保留|不动|不变|保持/.test(seg)) {
        issue('目标预算是多少元？',{field:'budget'})
      }
      handled = true
    }
    if (!negative && !noTrim && !brief && trim.test(source) && (copy || !ask && !trial || /预算|减配|成本|总价|开支/.test(source))) { out.trim = true; handled = true; remember('trim',source) }
    const light=lightingRequest(seg,out.lighting ? {...ctx,lighting:out.lighting,previousLighting:ctx.lighting} : ctx)
    if (light) {
      if (light.note) { notes.add(light.note); out.holdLighting=true }
      else { out.lighting=light.mode; out.restoreLighting=Boolean(out.restoreLighting || light.restore); remember('lighting',source) }
      handled=true
    }
    if (!negative) {
      const color = colors.find(([,re]) => re.test(seg.replace(/红毯|红地毯|网红|绿植|绿化|鲜花/g,'')))
      if (color && /色|调|系|换|改|用|群青|黑金|松绿/.test(seg)) { out.theme=color[0];remember('theme',source);handled=true }
      if (beauty.test(source) && !items.length && !light && !hasMoney) { out.beautify=true;remember('beautify',source);handled=true }
    }
    const people=[...seg.matchAll(/(\d+(?:\.\d+)?)(?:个)?(?:人(?!民|员|工|天)|名(?:来宾|观众|嘉宾)?|位(?!置|座))/g)]
    const person=people.at(-1)
    if (person && !negative && (!items.length || /人数|嘉宾|来宾|参加|到场|预计/.test(seg))) {
      const val = Number(person[1])
      if (!Number.isInteger(val) || val < 1 || val > 3000 || /\d(?:-|至|到|~|—|或)$/.test(seg.slice(0,person.index))) issue('请输入 1 至 3000 的明确预计人数')
      else if (people.length>1 && (people.length!==2 || !target.test(seg.slice(0,person.index)) || ctx.people!=null && ctx.people!==Number(people[0][1])))
        issue('请核对现有人数，再说明新的预计总人数')
      else {
        const lead = seg.slice(0,person.index)
        const delta=/(?:加|增|多|多来|多了|再来|增加了?|新增了?)$/.test(lead)?1:/(?:减|减少|少|少来|减掉|少了|减少了)$/.test(lead)?-1:0
        out.people = !target.test(lead) && delta && ctx.people ? ctx.people + delta*val : val
        remember('people',source)
        for (const n of people) seg=seg.replace(n[0],'')
        lastField='people'
      }
      handled = true
    }
    if (!items.length && (handled || copy && variant.test(source))) continue
    if (!items.length && !prior?.type && !brief) {
      const pending=missingItem(seg)
      if (pending) {
        issue('要修改哪种物料？'+(pending.qty==null?'请说明物料与数量。':'请补充物料名称。'),pending)
        continue
      }
    }
    if (!items.length && (!prior?.type || prior.multiple) && recentAdd.test(seg) && (erase.test(seg)||minus.test(seg))) {
      issue('请说明刚才增加的是哪种物料和数量')
      continue
    }
    const pieces = listParts(seg,ctx)
    // 明确并列时共用增删动词。“关掉暖光”本身没有删除收费串灯的含义。
    if (light && items.length && !pieces[0].item && lighting.some(([,re])=>re.test(pieces[0].phrase))) {
      const first=pieces[0].phrase
      const op=requestedOp(first,[])
      if (op==='add' || op==='remove' && erase.test(first)) {
        for (const part of pieces.slice(1)) {
          if (!part.item || requestedOp(part.phrase,[])) break
          part.phrase=(op==='add'?'增加':'撤掉')+part.phrase
        }
      }
    }
    let inherited
    if (pieces.length>1 && pieces.every(p=>p.item) &&
        pieces.slice(0,-1).every(p=>/^(?:请|我想|帮我|把|将|让|给|现有的?|原来的?|当前的?|这次|[左右](?:边|侧|区)?的?)*$/.test(p.phrase))) {
      const common=pieces.at(-1).phrase, numbers=Array.from(common.matchAll(numberUnit))
      const op=requestedOp(common,numbers)
      if (op==='keep') inherited='keep'
      else if (op && (!numbers.length && erase.test(common) || /都|每个|每边|每侧|各|均|each/.test(common))) {
        for (const piece of pieces.slice(0,-1)) piece.phrase=common
      } else if (op && numbers.length) {
        issue('请逐项说明数量，或说明是否每个点位都按这个数量调整')
        continue
      }
    }
    for (const piece of pieces) {
      let {item,phrase} = piece
      if (!item) {
        if (handled || !prior?.type || items.length || (!corrected && !ctx.pending && !recentAdd.test(phrase) && !/^(?:那|就|再|还|继续|改|减|多|少|加|增|把它|它|这个|换成|撤|去掉|删|拿掉|如果|假设|试算|左右|左|右|[+-])/.test(phrase))) continue
        if (!/\d|撤|移除|删|改|加|增|减|去掉|保留|总数|总共|总计|合计/.test(phrase)) continue
        item = {type:prior.type,pointId:prior.pointId}
        const side=phrase.match(/^(?:那|把)?([左右])(?:边|侧|区)?/)
        if (side) {
          const matches=pointsOf(ctx).filter(p=>p.type===prior.type && (p.name?.includes(side[1])||p.side===side[1]))
          if (matches.length!==1) { issue('请用点位编号指定要调整的区域');continue }
          item.pointId=matches[0].id
        }
        inherited = ctx.pending?.op || (corrected ? prior.op : undefined)
      }
      if (item.error || !Object.hasOwn(kinds,item.type)) { issue(item.error || '请重新指定物料'); continue }
      out.subjects.push({type:item.type,...(item.pointId && {pointId:item.pointId})})
      // 一条请求中的另建版本、标点和读操作不携带加减动词。
      phrase = phrase.replace(/(?:再|另|新|多|加|出|做|建|增|复制|存为|生成){1,4}(?:1|个|套|版|份|新|备选|对比|的)*(?:方案|版本|副本)[bcde]?|(?:另|再)(?:出|做)?1版|方案[bcde]|仅试算|只算算|只报价|只看看|只问问|先看看|能省|现在有|如果|假如|要是|的话|会省|试算|看看|暂时|先|仅仅|只(?=加|增|减|添|撤|删)/g,'')
      if (recentAdd.test(phrase) && /(?:不要了|不需要了)$/.test(phrase))phrase=phrase.replace(/(?:不要了|不需要了)$/, '撤掉')
      if (trial || ask) {
        phrase=phrase.replace(/^(?:能不能|可不可以|是否能)(?:帮我|麻烦你)?/,'')
        // 口述常把“不保存”连在试算指令后面。只移开结尾的执行限制，保留“不要撤掉”等物料否定。
        if (/(?:撤|删|移除|去掉|取消|减少|增加|改到|改为|加\d|减\d)/.test(phrase))
          phrase=phrase.replace(/(?:先|暂时|暂)?(?:别|不|不要|不用)(?:真的?|实际|直接)?(?:修改|改动?|保存|落地|执行|提交|应用)(?=试算|看看|报价|$)/g,'')
        phrase=phrase.replace(/不装|不搭|不配|不放|不用了|不要了|不加这|不保留/,'撤掉')
          .replace(/几(?:成|百|千|万)|多少(?:钱|元|费用)?|大概能省|少花|省下|能省|便宜/g,'')
        if (/\bwithout\b/i.test(source) && !/(?:撤|删|减|加|改)/.test(phrase)) phrase=phrase.replace('不要','撤掉')
        if (/\bcut(?:ting)?\b/i.test(source)&& !/\d/.test(phrase)) phrase=phrase.replace('减','撤掉')
      }
      if (ask && /要多少钱|需要多少钱|要多少|什么价|得花多少|要花多少|一共多少钱/.test(source)) phrase=phrase.replace(/需要|要|得花|一共/g,'')
      if (item.type==='seating' && /按(?:照)?(?:参会|到场|预计|活动)?人数(?:配齐|设置|安排|布置|配|来)?$/.test(phrase) && !prohibit.test(phrase)) {
        const people=out.people ?? ctx.people
        if (!people || item.pointId || /\d/.test(phrase)) { issue('请明确总人数和座椅总数');continue }
        phrase='改为'+people+'把'
      }
      if (/多了\d|少了\d/.test(phrase) && !/加|补|减|撤|增加|移除/.test(phrase)) {
        issue('请确认'+subject(item)+'要增加还是减少，或直接给出目标总数')
        continue
      }
      const filled=fillQuantity(phrase,item,ctx.pending)
      if (filled) phrase=filled
      if (filled || ctx.pending && ctx.pending.type===item.type && ctx.pending.pointId===item.pointId) out.continued=true
      if (copy && /^\d+(?:把|盆|块|张|组|台|盏|个|席)?$/.test(phrase)) inherited='set'
      if (ask && !brief && !requestedOp(phrase,Array.from(phrase.matchAll(numberUnit)),inherited)) continue
      const r = requestedItem(item,phrase,inherited,ctx,{source,correction:corrected,prior,brief})
      if (r.keep) {
        holds(item)
        if (/\d/.test(phrase)) rejectedQuantity={type:item.type,pointId:item.pointId}
        prior={type:item.type,pointId:item.pointId}
        inherited = 'keep'
        remember('keep',source)
        continue
      }
      if (r.error) { issue(r.error,r.pending); if(r.pending)prior=r.pending; continue }
      if (!r.action) continue
      const a = r.action
      if (/每侧|每边|两侧各|2侧各|左右各/.test(phrase)) {
        const pair=pointsOf(ctx).filter(p=>p.type===a.type)
        if (pair.length!==2 || a.pointId || !a.qty || !['左','右'].every(side=>pair.some(p=>p.side===side||p.name?.includes(side)))) {
          issue('请用左右两个点位的编号分别指定数量')
          continue
        }
        for(const p of pair)out.actions.push({...a,pointId:p.id,from:p.qty})
        remember('item',source)
        lastField='item'
        continue
      }
      if (corrected && !lastField && prior?.applied && prior.type!==a.type) {
        if (prior.multiple || prior.before>=prior.after) {
          issue('上一次已修改，请先撤销上一步，再指定新物料')
          continue
        }
        const reverse=relativeRemoval(prior,'撤掉刚加的',ctx,source)
        if (reverse.error) { issue(reverse.error);continue }
        out.actions.push(reverse.action)
      }
      if (corrected && rejectedQuantity?.type===a.type && rejectedQuantity.pointId===a.pointId) {
        if (a.pointId) out.protectedIds=out.protectedIds.filter(id=>id!==a.pointId)
        else out.protectedTypes=out.protectedTypes.filter(type=>type!==a.type)
        notes.delete('保留'+subject(a))
        rejectedQuantity=null
      }
      inherited = a.op
      if (a.op === 'set') out.actions = out.actions.filter(x => x.type !== a.type || x.pointId !== a.pointId)
      out.actions.push(a)
      prior=a
      lastField = 'item'
      remember('item',source)
    }
  }
  if (correcting && ctx.lastChange?.applied && !lastField && !ctx.pending)
    return finishIntent({...out,heard:['上一步已经生效。如要撤回，请说“撤销上一步”']},'keep')
  if (correcting) return finishIntent({...out,heard:['已取消本次变更']},'keep')
  out.protectedTypes=unique(out.protectedTypes)
  out.protectedIds=unique(out.protectedIds)
  if ((out.trim||out.budget!=null) && /(?:(?:不要|别|不要再|不用|不)(?:改|动|调整|降低|修改)预算|预算(?:先)?(?:保持不变|不要动|别动|不改|不变))/.test(t))
    issue('预算同时要求保留和变更，请确认是否改变预算')
  if (out.actions.some(a => out.protectedTypes.includes(a.type) || a.pointId && out.protectedIds.includes(a.pointId))) issue('同一物料既要保留又要修改，请确认以哪项为准')
  const named=raw.match(/(?:方案|版本)\s*([a-e])(?![a-z])/i)?.[1]?.toUpperCase()
  if (named && !copy && ctx.id && named!==ctx.id) issue('请先切换到方案 '+named+'，再继续核对')
  if (out.actions.length>20) issue('请分批指定物料，每次最多 20 项')
  if (out.actions.length && out.beautify) out.beautify=false
  if (out.actions.length === 0 && !out.trim && !out.lighting && !out.holdLighting && out.theme == null && !out.budget && !out.people && !copy && !out.beautify && !out.subjects.length && !out.issues.length) {
    out.suggestInspiration = true
    out.inspirationDraft = /随意|随便|发挥|灵感|自由创作|随心/.test(t) && !ask && !trial
  }
  for (const a of out.actions) notes.add(subject(a) + ({add:'增加',remove:'移除',set:'改为'})[a.op] + (a.qty != null ? a.qty + kinds[a.type][5] : ''))
  if (out.people != null) notes.add('预计 ' + out.people + ' 人')
  if (out.budget != null) notes.add('预算 ' + out.budget + ' 元')
  else if (out.trim) notes.add('精简可调整物料')
  if (out.lighting) notes.add('调整灯光')
  if (out.theme != null) notes.add('调整配色')
  if (out.beautify) notes.add('优化氛围')
  out.heard = [...notes]
  if (correct.test(raw) && ctx.reference && !out.actions.length && (out.protectedIds.length || out.protectedTypes.length))
    out.replaceHold=ctx.reference
  const changes = Boolean(out.actions.length || out.lighting || out.theme != null || out.trim || out.beautify || out.people || out.budget)
  if (out.issues.length && !brief) {
    out.clarification=out.issues[0]
    if (out.pending && (trial || ask)) out.pending.preview=true
    if (out.pending && copy) out.pending.createVariant=true
    return finishIntent(out,'clarify')
  }
  // 上轮只问了价格，本轮未点名就不能一口气清空整类。修改明确保留项也先试算。
  if (!brief && changes && !ask && !trial && out.actions.some(a=>
    a.op==='remove' && a.qty==null && (ctx.reference || ctx.lastChange)?.type===a.type && !itemHits(t,ctx).length ||
    (ctx.protectedTypes?.includes(a.type) || a.pointId && ctx.protectedIds?.includes(a.pointId)) &&
      ctx.reference?.held && ctx.reference.type===a.type)) {
    out.confirmReason='上轮提到的物料将被调整，请核对数量。'
    return finishIntent(out,'preview')
  }
  if (!brief && (trial || ask || out.continued && ctx.pending?.preview && !itemsAreExplicit(raw))) return finishIntent(out,changes ? 'preview' : 'query')
  if (copy) return finishIntent(out,'variant')
  if (changes) return finishIntent(out,'change')
  if (out.holdLighting || out.protectedIds.length || out.protectedTypes.length || protect.test(t)) return finishIntent(out,'keep')
  out.clarification='请说明要修改的物料、数量、配色或目标预算'
  return finishIntent(out,'clarify')
}

function itemsAreExplicit(raw) {
  return /执行|实际|确认应用|立即修改|apply|commit/i.test(raw)
}

export function intentPreview(intent) { return intent.clarification || intent.heard.join('、') }
