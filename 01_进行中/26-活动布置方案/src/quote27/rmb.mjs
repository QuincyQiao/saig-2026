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
