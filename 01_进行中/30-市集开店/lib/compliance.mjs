// 同一份规则在输入预览、写入、读回和答复出口运行。先匹配长词，再复查拼接处。
const rules = [
  [/史上最[好佳强棒優优美贵低高快新大]?|全[网網国國球](?:独一无二|[独獨]一|第[一1壹](?:爆款|热销)?|最(?:受欢迎|专业|便宜|划算|耐用|漂亮|精致|舒适|正宗|全能|[好佳强棒優优美贵低高快新大全值纯甜火热])?|爆款|热卖|疯抢|必买)|独一无二|史无前例|前无古人|空前绝后|无与伦比|无可替代|举世无双|首屈一指|遥遥领先|天花板|吊打同行|无敌|絕無僅有|绝无仅有/g,''],
  [/(?:全[网網国國球]|世界|行业|销量|排名|人气|市面|武汉|全国销量)?(?:第[一1壹]|[Tt][Oo][Pp]1(?!\d)|[Nn][Oo]1(?!\d)|首选|首创|独家|唯一|顶[级級尖配]|頂[級级尖]|顶峰|顶奢|巅峰|顶流|王者|冠军|销冠|领先|最低价|最(?:受欢迎|专业|便宜|划算|耐用|漂亮|精致|舒适|香(?!囊)|[佳好强棒優优美贵低高快新大全值纯甜火热])?|国家[级級]|國家級|世界级|国际级|殿堂级|特级|完美无瑕|完美|极品|極致|极致|极佳|卓越|王牌|至尊|至高无上|无上|无双|绝佳|绝版|绝对|絕對|超凡|神级|神奇|必买|必入)/g,''],
  [/100(?:[.,]0+)?%|百分之[一壹]?[百佰]|百分百|零风险|零副作用|保证(?:安全|不过敏|不掉色|不褪色)|(?:绝不|不会|永不|零)过敏|包(?:有效|治好)|一定(?:有效|见效)|立马见效|全城(?:热销|爆款)|闭眼入|一劳永逸|无副作用|无添加|纯天然|永不[\p{Script=Han}]{0,2}|保证有效|包[好退赔]|假一赔十|永久有效|绝不|保证见效|立竿见影|药到病除|立刻见效|包满意/gu,''],
  [/(?:有助于|能够|可以|有效|帮助|改善|缓解|专治|主治|治愈|根治|治疗|防治|预防|调理|修复|治好|包治)?(?:百病|失眠|睡眠|头痛|鼻炎|咳嗽|湿疹|焦虑|痛经|癌症?|慢性病|高血压|糖尿病|感冒|关节炎|三高|亚健康|疲劳|便秘|疾病|疼痛)|(?:提高|增强|提升|调节|改善)?(?:免疫力?|抵抗力|新陈代谢|血液循环|肠胃|体质)|降(?:低)?(?:血压|血脂|血糖|三高|尿酸|压|糖|脂)|调节血[压糖脂]|包治|根治|治愈|治疗|疗效|药效|药用|药理|医疗(?:级|功效)?|防蚊|驱蚊|驱虫|解酒|醒酒|保健|养生|排毒|祛毒|清毒|延年益寿|延寿|长寿|[去祛除排化]湿气?|消炎|抗炎|抗菌|杀菌|抑菌|抗病毒|抗过敏|止痛|镇痛|止咳|化痰|润肺|清肺|解毒|清热|降火|去火|明目|补[血气肾]|益气|活血|通络|化瘀|健脾|养胃|养肝|护肝|护眼|驱寒|安神|助眠|助睡|催眠|减肥|瘦身|燃脂|减脂|美白|祛斑|抗衰老?|抗氧化|美容养颜|养颜|特效|神效|强身健体|药到病除|抗癌|防癌|治癌/g,'']
]
// “抗癌” 等需要连前缀一起移除
rules.unshift([/(?:抗|防|治|抑制|消灭|预防)癌症?|包治百病|根治百病|治愈失眠|药到病除|抗衰老|史上最[佳好强棒优美贵低高快新大]?/g,''])
export const disclaimer = '手作日常器物/饮品仅供日常使用与风味体验，不具医疗保健功效。'
export function medicalQuestion(input) {
  const s = compact(input)
  return /医[药疗]|[功药疗奇神]效|功用|管用|有效吗|治|药|病|健康|睡得好|减重|防蚊|驱蚊|解酒|醒酒|提高记忆|改善睡|睡得香|降血|血压|血糖|湿气|睡眠|有用吗|疗愈/.test(s) ||
    new RegExp(rules.at(-1)[0].source).test(s)
}
function compact(s) {
  return String(s).normalize('NFKC').replace(/[^\p{L}\p{N}%]/gu,'')
}
export function inspect(value) {
  let text = String(value ?? '').replace(/[０-９Ａ-Ｚａ-ｚ％．]/g,c=>c.normalize('NFKC')).replace(/[\p{Cf}\u0000-\u0008\u000b-\u001f\u007f\uFE00-\uFE0F]/gu,'').trim()
  let count = 0
  for (;;) {
    const pos = [], chars = []
    for (let i = 0; i < text.length; i++) {
      if (/[\p{L}\p{N}%]/u.test(text[i]) || (text[i]==='.' && /\d/.test(text[i-1]) && /\d/.test(text[i+1]))) { pos.push(i); chars.push(text[i]) }
    }
    const spans = []
    for (const [re, replacement] of rules) {
      for (const m of chars.join('').matchAll(re)) {
        const end = m.index + m[0].length - 1
        spans.push([pos[m.index],pos[end]+1,replacement])
        chars.fill('#',m.index,end+1)
      }
    }
    if (!spans.length) break
    count += spans.length
    for (const [a,b,r] of spans.sort((a,b)=>b[0]-a[0])) text = text.slice(0,a) + r + text.slice(b)
    text = text
      .replace(/(^|[，,、。；;\s])的/g,'$1')
      .replace(/(做|卖|售卖|制作|打造|提供|出品)(?:全网?|全国|全球)?的(?=[\p{Script=Han}])/gu,'$1')
      .replace(/[，,、]{2,}/g,'，')
      .replace(/^[，,、；;]+/,'')
      .trim()
  }
  return {text,count}
}
export function sanitize(value) { return inspect(value).text }
export function cleanRecord(value) {
  let count = 0
  function walk(v) {
    if (Array.isArray(v)) return v.map(walk)
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k,x])=>[k,walk(x)]))
    if (typeof v !== 'string') return v
    const result = inspect(v)
    count += result.count
    return result.text
  }
  return {value:walk(value),count}
}
