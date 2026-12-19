import {fen} from './calc.mjs'
const digits='零壹贰叁肆伍陆柒捌玖'
function group(n) {
  let result='', gap=false
  for (let i=3;i>=0;i--) {
    const digit=Math.floor(n/10**i)%10
    if (digit) {
      result+=(gap?'零':'')+digits[digit]+['','拾','佰','仟'][i]
      gap=false
    } else if (result) gap=true
  }
  return result
}
export function rmbUpper(cents) {
  let whole=BigInt(fen(cents))/100n
  const jiao=Math.floor(cents%100/10), cent=cents%10
  const parts=[]
  while(whole) {
    parts.push(Number(whole%10000n))
    whole/=10000n
  }
  let text='', gap=false
  for(let i=parts.length-1;i>=0;i--) {
    if(!parts[i]) {gap=true;continue}
    if(text && (gap || parts[i]<1000)) text+='零'
    text+=group(parts[i])+['','万','亿','万亿'][i]
    gap=false
  }
  const fraction=(jiao?digits[jiao]+'角':cent&&text?'零':'')+(cent?digits[cent]+'分':'')
  return (text||'零')+'元'+(fraction||'整')
}
export function matchesUpper(text,cents) {
  return text===rmbUpper(cents)
}

// 《支付结算办法》写法：可冠“人民币”，“元”可作“圆”，“整”可作“正”；
// 元位为 0 而角位非 0 时，“零”可写可不写。仅接受这些等价写法，不放宽中间缺“零”。
function normalizeUpper(text) {
  return String(text??'').replace(/\s+/g,'').replace(/^人民币[:：]?/,'').replaceAll('圆','元').replace(/正$/,'整')
}
export function equivalentUpper(text,cents) {
  const s=normalizeUpper(text), canonical=rmbUpper(cents)
  if(s===canonical) return true
  const whole=Math.floor(cents/100)
  return whole>0 && whole%10===0 && cents%100>=10 && s===canonical.replace(/元(?=[壹贰叁肆伍陆柒捌玖]角)/,'元零')
}
// Read a written amount back to fen for explanations only; null when unreadable.
export function upperToCents(text) {
  const s=normalizeUpper(text), m=/^([零壹贰叁肆伍陆柒捌玖拾佰仟万亿]+)元(?:整|零?(?:([壹贰叁肆伍陆柒捌玖])角)?零?(?:([壹贰叁肆伍陆柒捌玖])分)?)$/.exec(s)
  if(!m || s.length>80) return null
  let yi=0n, wan=0n, sec=0n, d=null
  for(const ch of m[1]) {
    const v=digits.indexOf(ch), u={拾:10n,佰:100n,仟:1000n}[ch]
    if(v>=0) d=BigInt(v)
    else if(u) {sec+=(d??1n)*u; d=null}
    else if(ch==='万') {wan=(wan+sec+(d??0n))*10000n; sec=0n; d=null}
    else {yi=(yi+wan+sec+(d??0n))*100000000n; wan=sec=0n; d=null}
  }
  const n=(yi+wan+sec+(d??0n))*100n+BigInt(digits.indexOf(m[2]??'零'))*10n+BigInt(digits.indexOf(m[3]??'零'))
  if (n>BigInt(Number.MAX_SAFE_INTEGER)) return null
  // Only explain an amount if its digits and units round-trip in order.
  const cents=Number(n)
  return s.replaceAll('零','')===rmbUpper(cents).replaceAll('零','') ? cents : null
}
