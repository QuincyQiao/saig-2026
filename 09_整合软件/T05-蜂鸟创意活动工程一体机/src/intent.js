// 一句话改方案：把口语拆成结构化动作（浏览器与服务端共用，纯函数，无外部依赖）
// 输出 { actions:[{op,type,qty}], lighting, theme, budget, trim, beautify, createVariant, flavor, people, heard:[], fallback }

const DIGIT = { 零: 0, 〇: 0, 一: 1, 二: 2, 两: 2, 俩: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 }
const UNIT = { 十: 10, 百: 100, 千: 1000 }

export function cnNumber(str) {
  if (/^\d+(\.\d+)?$/.test(str)) return Number(str)
  let total = 0, section = 0, num = 0
  for (const ch of str) {
    if (ch in DIGIT) num = DIGIT[ch]
    else if (ch in UNIT) { section += (num || 1) * UNIT[ch]; num = 0 }
    else if (ch === '万') { total += (section + num) * 10000; section = 0; num = 0 }
    else return NaN
  }
  return total + section + num
}

// 物品词表：type -> 口语关键词（越靠前越具体）
export const VOCAB = [
  ['arch', ['拍照打卡墙', '打卡墙', '拍照墙', '合影墙', '花艺拱门', '花拱门', '拱门', '打卡点', '打卡区', '打卡', '合影区', '网红墙']],
  ['ledscreen', ['LED大屏', 'LED屏', 'led大屏', 'led屏', 'LED', 'led', '大屏幕', '大屏', '电子屏', '显示屏', '屏幕']],
  ['refreshment', ['茶歇台', '甜品台', '茶歇区', '茶歇', '甜品', '甜点', '咖啡', '冷餐', '餐台', '饮品', '点心']],
  ['fairylight', ['氛围串灯', '氛围灯', '串灯', '灯带', '星星灯', '灯串', '小灯泡']],
  ['greenery', ['绿植花艺', '绿植', '花艺', '鲜花', '花草', '植物', '盆栽', '花束', '花']],
  ['vip', ['VIP沙发', 'VIP', 'vip', '沙发', '贵宾区']],
  ['lounge', ['洽谈圆桌', '洽谈区', '洽谈桌', '圆桌', '洽谈']],
  ['bench', ['休息长凳', '长凳', '凳子']],
  ['seating', ['观众椅', '座椅', '座位', '椅子', '椅']],
  ['podium', ['演讲台', '发言台', '讲台']],
  ['stage', ['舞台地台', '地台', '舞台']],
  ['back', ['主视觉背景', '主视觉', '背景板', '背景墙', '主背景', '背景']],
  ['truss', ['灯光架', '桁架', 'TRUSS', 'truss']],
  ['panel', ['作品展板', '展板', '海报', '画框', '展架']],
  ['table', ['展陈桌', '摊位桌', '摊位', '展台', '桌子', '长桌']],
  ['desk', ['签到台', '接待台', '签到']],
  ['sign', ['导视牌', '导视', '指示牌', '立牌', '指引牌']],
  ['flag', ['道旗', '旗子', '刀旗']],
  ['carpet', ['红地毯', '红毯', '地毯']],
  ['parlight', ['染色帕灯', '帕灯', '染色灯']],
  ['tracklight', ['轨道射灯', '射灯']],
  ['washlight', ['面光灯', '面光', '追光灯', '聚光灯']],
  ['speaker', ['音响', '音箱', '扩声']],
  ['barrier', ['一米线', '围挡', '隔离带']]
]
const ALL_WORDS = VOCAB.flatMap(([type, words]) => words.map(w => [w, type])).sort((a, b) => b[0].length - a[0].length)

const RE_REMOVE = /(不要|不用|不需要|去掉|去除|删掉|删除|删|撤掉|撤|取消|拿掉|砍掉|移除|减少|减掉|少放|少|减|别放|别|省掉|省去|免掉)/
const RE_ADD = /(加|增加|多加|再加|新增|添|添加|补|补上|放|摆|来|上|要|做|搞|配|需要|安排|换成|用)/
const RE_SET = /(改成|改为|调成|调到|调为|减到|降到|增加到|加到|增至|变成|只要|只留|留|保留|共|一共|总共)\s*(\d+)/

function normalize(text) {
  let t = String(text || '').replace(/\s+/g, '').replace(/[ＬＥＤ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0))
  t = t.replace(/(\d+(?:\.\d+)?)万/g, (_, n) => String(Math.round(Number(n) * 10000)))
  t = t.replace(/(\d+(?:\.\d+)?)千/g, (_, n) => String(Math.round(Number(n) * 1000)))
  t = t.replace(/(\d+(?:\.\d+)?)[kK](?![a-zA-Z])/g, (_, n) => String(Math.round(Number(n) * 1000)))
  // 中文数字转阿拉伯数字（“好看一点”“一些”“一下”这类不是数量）
  t = t.replace(/[零〇一二两俩三四五六七八九十百千万]+(?![点些下样起直定共切般致同])/g, m => {
    if (m === '万') return m
    const n = cnNumber(m)
    return Number.isFinite(n) ? String(n) : m
  })
  return t
}

const LIGHT_STAGE = /舞台灯|舞台光|舞台效果|舞台灯光|晚宴|夜晚|夜场|晚上|夜间|酷炫|炫酷|追光|光束|演出|派对|压暗|暗一点|灯光秀|发布会灯光|演唱会/
const LIGHT_WARM = /暖光|暖色|暖黄|暖调|温馨|柔和|浪漫|暖一点|暖金|黄光|暖暖/
const LIGHT_DAY = /日光|自然光|白天|明亮|亮一点|亮一些|通透|白光|采光|清爽/

const THEME_WORDS = [
  [4, /黑白金|黑金|香槟金|金色|黑色|高级黑|黑白/],
  [1, /蓝/],
  [2, /酒红|红色|红调|红系|大红|中国红|(?<!网)红(?!毯|地毯)/],
  [3, /橘|橙/],
  [0, /绿/]
]

const BEAUTIFY = /好看|漂亮|增加效果|加效果|多点效果|效果更|增加氛围|加氛围|氛围感|有氛围|丰富|高级感|上档次|出彩|精致|豪华|热闹|惊艳|美一点|更美|提升|升级|吸睛/
const TRIM = /省钱|便宜|压低预算|降预算|降低预算|省一点|少花|节省|降低成本|降成本|太贵|超预算|控制预算|压预算|压缩预算|经济/
function isVariant(t) {
  if (/方案[BbCc]|新方案|对比方案|备选方案|另一版|新版本|出个对比|对比一下|比较一下/.test(t)) return true
  if (/(再|另|新|多|加|出|做|建|开|生成|增)[^，。；]{0,8}(方案|版本)/.test(t) && !/(改|这个|当前|现在的|原)方案/.test(t)) return true
  return /(再|另)(出|做|来|加)?\d?(套|版)(?![^，。]{0,3}(音响|音箱|桌|椅|灯))/.test(t)
}
const MASK = /舞台灯光|舞台灯|舞台光|舞台效果|花费|花钱|少花|灯光秀|背景音乐/g

function findItems(seg) {
  const hits = []
  let rest = seg
  for (const [word, type] of ALL_WORDS) {
    let idx = rest.indexOf(word)
    while (idx >= 0) {
      hits.push({ word, type, idx })
      rest = rest.slice(0, idx) + '\u0000'.repeat(word.length) + rest.slice(idx + word.length)
      idx = rest.indexOf(word)
    }
  }
  return hits.sort((a, b) => a.idx - b.idx)
}

export function parseIntent(text, ctx = {}) {
  const raw = String(text || '').trim()
  const t = normalize(raw)
  const out = {
    text: raw.slice(0, 200), actions: [], lighting: null, theme: null, budget: null, trim: false,
    beautify: false, createVariant: false, flavor: null, people: null, heard: [], fallback: false
  }
  if (!t) { out.beautify = true; out.fallback = true; out.heard.push('没收到具体要求，先帮你加点氛围'); return out }

  // 1. 新增方案
  if (isVariant(t)) {
    out.createVariant = true
    out.flavor = TRIM.test(t) || /预算/.test(t) ? 'cheaper' : BEAUTIFY.test(t) ? 'richer' : null
    out.heard.push(out.flavor === 'cheaper' ? '再出一版更省钱的方案' : out.flavor === 'richer' ? '再出一版效果更丰富的方案' : '新增一个对比方案')
  }

  // 2. 预算
  const bud = t.match(/(?:预算|总价|价格|报价|花费|费用|控制在|压到|降到|不超过|以内)[^\d]{0,6}(\d{3,7})(?:元|块)?/) || t.match(/(\d{4,7})(?:元|块)?(?:以内|以下|之内)/)
  if (bud) {
    out.budget = Number(bud[1])
    out.trim = true
    out.heard.push('预算控制在 ¥' + out.budget.toLocaleString('zh-CN'))
  } else if (TRIM.test(t) && !out.createVariant) {
    out.trim = true
    out.heard.push('压低预算')
  }

  // 3. 灯光氛围
  if (LIGHT_STAGE.test(t)) out.lighting = 'stage'
  else if (LIGHT_WARM.test(t)) out.lighting = 'warm'
  else if (LIGHT_DAY.test(t)) out.lighting = 'daylight'
  if (out.lighting) out.heard.push({ stage: '换舞台灯光', warm: '换暖光氛围', daylight: '换自然日光' }[out.lighting])

  // 4. 配色
  if (/色|配色|主色|色调|色系|换|改|用/.test(t)) {
    const colorZone = t.replace(/红毯|红地毯|网红/g, '')
    for (const [idx, re] of THEME_WORDS) {
      if (re.test(colorZone)) {
        out.theme = idx
        out.heard.push('换配色')
        break
      }
    }
  }

  // 5. 人数
  const ppl = t.match(/(\d{1,5})(?:个)?(?:人|位|名)(?!民|员|工)/)
  if (ppl && /人数|来|参加|观众|嘉宾|到场|规模|容纳|改成|增加到|变成|共|有/.test(t)) {
    out.people = Number(ppl[1])
    out.heard.push('人数调整为 ' + out.people + ' 人')
  }

  // 6. 物品增减（逐段解析，同一段里“和/、”连接的物品共享动词）
  const segs = t.replace(MASK, m => '\u0001'.repeat(m.length)).split(/[，,。；;！!？?\n]|并且|然后|同时|以及|另外|还有/).filter(Boolean)
  for (const seg of segs) {
    const items = findItems(seg)
    if (!items.length) continue
    const segVerb = RE_REMOVE.test(seg.slice(0, items[0].idx)) ? 'remove' : 'add'
    let prevEnd = 0, lastVerb = segVerb
    items.forEach((it, i) => {
      const before = seg.slice(prevEnd, it.idx)
      const after = seg.slice(it.idx + it.word.length, items[i + 1]?.idx ?? seg.length)
      let op = lastVerb
      if (RE_REMOVE.test(before)) op = 'remove'
      else if (RE_ADD.test(before)) op = 'add'
      if (/^(少|减少|减|去掉|撤)/.test(after)) op = 'remove'
      else if (/^(多|加|增加|再加)/.test(after)) op = 'add'
      lastVerb = op
      let qty = null
      const numBefore = before.match(/(\d+)\D{0,2}$/)
      if (numBefore) qty = Number(numBefore[1])
      const set = after.match(RE_SET) || after.match(/^(?:到|至)(\d+)/)
      if (set) { op = 'set'; qty = Number(set[2] ?? set[1]) }
      else if (!qty) {
        const numAfter = after.match(/^(?:多|少|减|加|再加|减少)?(\d+)(?:个|把|张|盏|组|套|块|面|座|条|台|位|排)/)
        if (numAfter) qty = Number(numAfter[1])
      }
      // “灯光”“效果”类泛词不在词表；“氛围灯”默认带暖光
      if (it.type === 'fairylight' && !out.lighting && (ctx.lighting || 'daylight') === 'daylight' && op !== 'remove') {
        out.lighting = 'warm'
        out.heard.push('换暖光氛围')
      }
      if (qty != null && (qty < 0 || qty > 500)) qty = null
      out.actions.push({ op, type: it.type, qty })
      prevEnd = it.idx + it.word.length
    })
  }
  // 泛指“加灯光/灯光多一点”
  if (/(加|增加|多|再)[^，。]{0,3}灯光|灯光(多|亮|足)/.test(t) && !out.actions.some(a => ['washlight', 'parlight', 'fairylight'].includes(a.type))) {
    out.actions.push({ op: 'add', type: 'washlight', qty: 2 })
    if (!out.lighting && (ctx.lighting || 'daylight') === 'daylight') out.lighting = 'warm'
  }
  for (const a of out.actions) {
    const name = VOCAB.find(([type]) => type === a.type)[1][0]
    out.heard.push((a.op === 'remove' ? '去掉' : a.op === 'set' ? '调整' : '加') + (a.qty ? a.qty + ' ' : '') + name)
  }

  // 7. “更好看/增加效果”
  if (BEAUTIFY.test(t) && !out.actions.length) {
    out.beautify = true
    out.heard.push('让画面更出彩')
  }

  const understood = out.actions.length || out.lighting || out.theme != null || out.trim || out.beautify || out.createVariant || out.people
  if (!understood) {
    // 绝不拒单：听不懂时，按“增加效果”理解，并如实说明
    out.beautify = true
    out.fallback = true
    out.heard.push('没完全听懂，先按“增加效果”处理')
  }
  out.heard = [...new Set(out.heard)]
  return out
}

export function intentPreview(intent) {
  return intent.heard.join('、')
}
