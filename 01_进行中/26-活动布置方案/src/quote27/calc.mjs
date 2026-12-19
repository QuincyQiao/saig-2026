// All public monetary values are safe integer fen. Decimal dimensions are scaled
// before multiplication. Round once per line, and once on the whole tax base.
export function fen(n) {
  if (!Number.isSafeInteger(n) || n < 0) throw RangeError('金额须为非负安全整数分')
  return n
}
function rounded(n, d) {
  return fen(Number((n + d / 2n) / d))
}
function scaled(value, digits, label) {
  const s = String(value).trim()
  if (!/^(?:\d+\.?\d*|\.\d+)$/.test(s) || s.length > 24) throw RangeError(label+'格式错误')
  const [a,b=''] = s.split('.')
  if (b.length > digits) throw RangeError(label+'最多 '+digits+' 位小数')
  return BigInt(a + b.padEnd(digits,'0'))
}
export function toCents(yuan) {
  // Decimal equivalent of Math.round(yuan * 100), including 1.005.
  if(typeof yuan==='number' && Number.isFinite(yuan) && yuan>=0 && yuan<1e14) {
    // Numeric callers may supply e.g. 0.1 + 0.2. Keep decimal text exact for UI input.
    const [mantissa,exponent='0']=String(yuan).split('e')
    const [a,b='']=mantissa.split('.')
    const shift=Number(exponent)+2-b.length
    const n=BigInt(a+b)
    return shift>=0?fen(Number(n*10n**BigInt(shift))):rounded(n,10n**BigInt(-shift))
  }
  return rounded(scaled(yuan, 10, '金额'), 100000000n)
}
export function yuan(n) {
  return (BigInt(fen(n))/100n)+'.'+String(n%100).padStart(2,'0')
}
export function rateUnits(rate) {
  const n = scaled(rate, 4, '税率')
  if(n > 1000000n) throw RangeError('税率应在 0% 到 100% 之间')
  return n
}
export function lineCents(row) {
  const {mode,qty,length,width,unitCents} = row
  if (!['area','count'].includes(mode)) throw RangeError('计价方式无效')
  const factors = [[qty,'数量']]
  if(mode==='area') factors.push([length,'长'],[width,'宽'])
  let amount = BigInt(fen(unitCents)), divisor = 1n
  for(const [x,label] of factors) {
    const v = scaled(x, 4, label)
    if(v === 0n) throw RangeError(label+'须大于零')
    amount *= v
    divisor *= 10000n
  }
  return rounded(amount, divisor)
}
export function totals(rows,taxRate) {
  const subtotalCents = rows.reduce((sum,r)=>fen(sum+lineCents(r)),0)
  const taxCents = rounded(BigInt(subtotalCents)*rateUnits(taxRate),1000000n)
  return {subtotalCents,taxCents,totalCents:fen(subtotalCents+taxCents)}
}

// Total billable area, in square metres. Do not round it before pricing.
export function areaText(row) {
  if(row.mode!=='area') return null
  const n=['length','width','qty'].reduce((a,k)=>a*scaled(row[k],4,'规格'),1n)
  if(!n) throw RangeError('尺寸与数量须大于零')
  const s=String(n).padStart(13,'0')
  return (s.slice(0,-12)+'.'+s.slice(-12)).replace(/\.?0+$/,'')
}
