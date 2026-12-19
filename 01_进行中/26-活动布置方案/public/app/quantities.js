// 数量只按用户给出的计数单位解析。这里不做面积、排数、货币之间的推算。
const DIGIT = { 零: 0, 〇: 0, 一: 1, 二: 2, 两: 2, 俩: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 }
const SCALE = { 十: 10, 百: 100, 千: 1000, 万: 10000, w: 10000, k: 1000 }
const digits = s => s.replace(/[零〇一二两俩三四五六七八九]/g, c => DIGIT[c]).replace('点', '.')

export function cnNumber(value) {
  const str = digits(String(value).normalize('NFKC').toLowerCase())
  if (!/^(?:\d+(?:\.\d+)?|十)[\d十百千万kw]*$/.test(str)) return NaN
  if (!/[十百千万kw]/.test(str)) return Number(str)
  let total = 0, part = 0, scale = Infinity, start = 0
  for (let i = 0; i < str.length; i++) {
    const n = SCALE[str[i]]
    if (!n) continue
    const prefix = str.slice(start, i)
    if ((!prefix && n !== 10 && !(part && n === 10000)) || (n >= scale && n !== 10000)) return NaN
    const num = prefix ? Number(prefix) : n === 10 ? 1 : 0
    if (n === 10000) {
      if (total) return NaN
      total = (part + num) * n
      part = 0
    } else part += num * n
    start = i + 1
    scale = n
  }
  const tail = str.slice(start)
  // 口语“一万五”“三千二”省略末位单位，有零占位或多位尾数时按个位读。
  return total + part + Number(tail) * (tail.length === 1 && scale >= 100 ? scale / 10 : 1)
}

const EN = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ')
const tens = 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ')
const words = Object.fromEntries([...EN.map((k,i) => [k,i]), ...tens.map((k,i) => [k,(i+2)*10])])
const word = '(?:' + Object.keys(words).join('|') + '|hundred|thousand)'
const englishNumber = new RegExp('\\b' + word + '(?:[- ]+' + word + ')*\\b', 'gi')

export function normalizeNumbers(value) {
  return String(value).normalize('NFKC').toLowerCase().replace(/(?<=\d),(?=\d{3}(?!\d))/g, '')
    .replace(/\b(hundred|thousand)\s+and\s+/g, '$1 ')
    .replace(englishNumber, text => {
      let high = 0, low = 0
      for (const token of text.split(/[- ]+/)) {
        if (token === 'thousand') { high += (low || 1) * 1000; low = 0 }
        else if (token === 'hundred') low = (low || 1) * 100
        else low += words[token]
      }
      return String(high + low)
    })
    .replace(/(\d)\s+(?=[wk万千](?![a-z]))/g, '$1')
    .replace(/[零〇一二两俩三四五六七八九十百千万\d]+(?:[点.][零〇一二两三四五六七八九\d]+[万千]?)?(?:[kw](?![a-z])\d*)?/g, (token, index, text) => {
      if (token === '一' && /^(点|些|下|样|起|直|定|共|切|般|致|同|米线|下子|并|律|概|边|种)/.test(text.slice(index + 1))) return token
      if (token === '千万' || token === '万') return token
      const number = cnNumber(token)
      return Number.isFinite(number) ? String(number) : token
    })
}

const units = {
  seating: '把张席座位', greenery: '盆组束株棵丛', stage: '座套台', back: '面块幅套',
  ledscreen: '块面台套屏', arch: '座面套组处', truss: '组套座', carpet: '张片块条卷',
  refreshment: '桌张套处台组', fairylight: '组串套条', desk: '张台组处', sign: '块面张座处',
  panel: '面块幅张组', flag: '面杆组套', table: '张组台桌', lounge: '张套组桌', vip: '组套张座',
  podium: '座台套', bench: '条张组', washlight: '盏台只套', parlight: '盏台只套',
  tracklight: '组套盏只', speaker: '套台只组对', avdesk: '台套', power: '台套只', barrier: '套组条'
}
export const numberUnit = /(\d+(?:\.\d+)?)(平方米|平方|厘米|毫米|公分|米|平|m2|cm|mm|m(?![a-z])|排|列|行|元|块钱|人|名|份|个|件|把|张|席|座|位|盆|组|束|株|棵|丛|套|台|面|块|幅|屏|处|片|条|卷|桌|串|杆|盏|只|对)?/g
export const unitFits = (type, unit) => !unit || unit === '个' || unit === '件' || Boolean(units[type]?.includes(unit))
