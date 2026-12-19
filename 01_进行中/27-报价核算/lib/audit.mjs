import {areaText, lineCents, totals, rateUnits, yuan} from './calc.mjs'
import {rmbUpper,equivalentUpper,upperToCents} from './rmb.mjs'

export const categories = {
  missing:'漏报点位', duplicate:'重复计费', calculation:'规格与小计',
  price:'材质与单价', settlement:'税额与大写', extra:'清单外项目'
}
export const moneyFields=['subtotalCents','taxCents','totalCents']
export const modes={area:'面积',count:'数量'}
const labels={id:'编号',name:'名称',mode:'计价方式',qty:'数量',length:'长 (m)',width:'宽 (m)',area:'面积 (㎡)',
  material:'材质',unitCents:'单价',subtotalCents:'未税小计',taxRate:'税率',taxCents:'税额',totalCents:'含税总计',uppercase:'大写金额'}
export function immutable(value) {
  if (value && typeof value==='object') {
    Object.values(value).forEach(immutable)
    Object.freeze(value)
  }
  return value
}
export function validateShape(q) {
  if (!q || !Array.isArray(q.rows) || q.rows.length>1000 ||
      q.rows.some(r=>!r || typeof r!=='object'||Array.isArray(r)||
        typeof r.id!=='string'||Object.values(r).some(v=>v!==null&&typeof v==='object')))
    throw TypeError('报价单须含 rows 数组，每行需有文本编号 id，最多 1000 行')
  if (Object.entries(q).some(([k,v])=>k!=='rows'&&v!==null&&typeof v==='object'))
    throw TypeError('报价单字段格式不符')
}
const empty=v=>v==null||v===''
const decimal=v=>typeof v==='string' && /^(?:\d+\.?\d*|\.\d+)$/.test(v.trim()) && String(Number(v))===v ? Number(v) : v
function equals(v,w) {
  if(empty(w)) return empty(v)
  // Compare decimal strings without floating point coercion or exponent notation.
  const norm=x=>{
    const [a,b='',...extra]=String(x).trim().split('.')
    if(extra.length||!/^[0-9]*$/.test(a+b)||!(a+b)) return String(x)
    return (a.replace(/^0+/,'')||'0')+'.'+b.replace(/0+$/,'')
  }
  return norm(v)===norm(w)
}
function display(k,v) {
  if(empty(v)) return '空'
  if(k.endsWith('Cents')) return Number.isSafeInteger(v)&&v>=0?'¥'+yuan(v):String(v)+'（无效金额）'
  if(k==='taxRate') return String(v).replace(/[%％]\s*$/,'')+'%'
  if(k==='mode' && Object.hasOwn(modes,v)) return modes[v]
  return String(v)
}
// Drill-down: say what the written amount reads as and where the gap comes from.
function upperNote(q,target) {
  const read=upperToCents(q.uppercase)
  if(read===null) return '（大写无法识读，请按“壹万零伍拾元整”格式书写）'
  if(read===target.totalCents) return '（金额一致，大写格式不规范，请核对零位与单位）'
  const diff=read-target.totalCents, gap=(diff>0?'多 ¥':'少 ¥')+yuan(Math.abs(diff))
  const stated=Number.isSafeInteger(q.totalCents)&&q.totalCents!==target.totalCents&&read===q.totalCents
  return '（大写读作 ¥'+yuan(read)+'，比含税总计'+gap+(stated?'；与填报的小写总计一致，小写本身已错':'')+'）'
}
function recompute(rows,rate) {
  const c=totals(rows,rate)
  return {...c,uppercase:rmbUpper(c.totalCents)}
}

export function audit(base,q) {
  validateShape(q)
  const points=new Map(base.points.map(p=>[p.id,p]))
  const prices=new Map(base.prices.map(p=>[p.code,p]))
  const seen=new Map(), issues=[], areas=[]
  const present=new Set(q.rows.map(r=>r.id.trim()))
  const missing=base.points.filter(p=>!present.has(p.id))
  function add(type,id,index,key,actual,expected,description) {
    const field=['name','mode','length','width','qty'].includes(key)?'spec':key
    const label=index!=null&&key==='subtotalCents'?'行小计':labels[key]
    const message=description??(label+' '+display(key,actual)+' → '+display(key,expected))
    issues.push({type,id,index,field,key,actual:(['length','width','qty','taxRate'].includes(key)?decimal(actual):actual)??null,expected:expected??null,message})
  }
  const lines=q.rows.map((r,i)=>{
    const id=r.id.trim()
    let p=points.get(id)
    const report=(type,k,expected,message)=>add(type,id,i,k,r[k],expected,message)
    const code=id.toUpperCase()
    if(!p) {
      const match=base.points.find(x=>x.name===r.name)
      // A mistyped identifier should not mask other changes on the same row.
      p=match??(missing.length===1?missing[0]:undefined)
      report('extra','id',match?.id??null,(id||'空编号')+' → '+(match?'同名点位 '+match.id+'，请核实是否重复计费':'清单外，请确认或移除'))
    } else if(r.id!==id) report('calculation','id',id,'编号含首尾空格 → '+id)
    if(seen.has(code)) report('duplicate','id',null,'与第 '+(seen.get(code)+1)+' 行重复计费 → 移除本行')
    else seen.set(code,i)
    const price=prices.get(p?.material??r.material)
    const before=issues.length
    if(p) {
      for(const k of ['name','mode']) if(r[k]!==p[k]) report('calculation',k,p[k])
      for(const k of ['qty','length','width']) {
        if(!equals(r[k],p[k])||(!empty(r[k])&&String(r[k]).trim().split('.')[1]?.length>4)) report('calculation',k,p[k])
      }
      if(r.material!==p.material) report('price','material',p.material)
    }
    if(price && r.unitCents!==price.unitCents) report('price','unitCents',price.unitCents)
    let amount=null
    try {
      amount=lineCents(r)
      areas[i]=areaText(r)
    } catch(e) {
      areas[i]=null
      if(issues.length===before) report('calculation','spec',null,e.message)
    }
    // A malformed line must not suppress independent amount and uppercase checks.
    const ref=p&&price?{...p,unitCents:price.unitCents}:null
    const expected=amount??(ref?lineCents(ref):null)
    const area=areas[i]??(ref?areaText(ref):null)
    if('area' in r&&!equals(r.area,area)) report('calculation','area',area)
    if('subtotalCents' in r && (expected===null||r.subtotalCents!==expected))
      report('calculation','subtotalCents',expected)
    return amount
  })
  for(const p of missing)
    add('missing',p.id,null,'id',null,p.id,'未报价 → 补入 '+p.name+' × '+p.qty)
  const bill=(k,v,msg)=>add('settlement','整单',null,k,q[k],v,msg)
  let computed=null, validRate=true
  try {
    if(rateUnits(q.taxRate)!==rateUnits(base.quote.taxRate)) bill('taxRate',base.quote.taxRate)
  } catch(e) {
    validRate=false
    const hint=/[%％]\s*$/.test(String(q.taxRate??''))?'只填数字，不带 % 号':e.message
    bill('taxRate',base.quote.taxRate,labels.taxRate+' '+JSON.stringify(String(q.taxRate??''))+' → '+base.quote.taxRate+'%（'+hint+'）')
  }
  if(validRate&&!lines.includes(null)) {
    try {computed=recompute(q.rows,q.taxRate)}
    catch(e) {bill('totalCents',base.quote.totalCents,'整单金额超限，请检查数量和单价')}
  }
  const target=computed??base.quote
  for(const k of [...moneyFields,'uppercase']) {
    if(k==='uppercase'&&k in q&&equivalentUpper(q[k],target.totalCents)) continue
    if(k in q && q[k]!==target[k]) {
      let msg=computed?undefined:labels[k]+' '+display(k,q[k])+' → 基准 '+display(k,target[k])+'（待复算）'
      if(k==='uppercase') msg=(msg??labels[k]+' '+display(k,q[k])+' → '+display(k,target[k]))+upperNote(q,target)
      bill(k,target[k],msg)
    }
  }
  return {ok:issues.length===0,issues,lines,areas,computed}
}

// Keep explicit discrepancies. Other cells follow recalculation.
export function editable(base,quote=base.quote) {
  const q=structuredClone(quote)
  const {lines,computed,areas}=audit(base,q)
  q.rows.forEach((r,i)=>{
    if(lines[i]!==null && r.subtotalCents===lines[i]) delete r.subtotalCents
    if('area' in r&&equals(r.area,areas[i])) delete r.area
  })
  if(computed) for(const key of Object.keys(computed)) if(q[key]===computed[key]) delete q[key]
  return q
}
export function snapshot(base,q) {
  const {computed,lines}=audit(base,q)
  if(!computed) throw Error('请先更正无效数字后再导出')
  return {...computed,...q,rows:q.rows.map((r,i)=>({subtotalCents:lines[i],...r}))}
}

// Keep the user's sort order and unrelated columns. A point is billed just once.
export function repair(base,q) {
  validateShape(q)
  const remaining=new Map(base.points.map(p=>[p.id,p]))
  const prices=new Map(base.prices.map(p=>[p.code,p.unitCents]))
  const rows=[]
  function insert(r) {
    const p=remaining.get(r.id.trim())
    if(!p) return
    const row={...r,...p,unitCents:prices.get(p.material)}
    delete row.subtotalCents
    delete row.area
    rows.push(row)
    remaining.delete(p.id)
  }
  q.rows.forEach(insert)
  for(const p of remaining.values()) insert(p)
  const fixed={...q,rows,taxRate:base.quote.taxRate}
  for(const k of [...moneyFields,'uppercase']) delete fixed[k]
  return fixed
}

// Build a separate, read-only reference from an explicitly approved list.
export function createReference(q,catalog) {
  validateShape(q)
  if(!q.rows.length) throw Error('请先添加点位')
  const ids=new Set(), prices=new Map()
  const points=q.rows.map(r=>{
    const {id,name,material,mode,qty,unitCents}=r
    if(![id,name,material].every(v=>typeof v==='string'&&v.trim()&&v===v.trim()))
      throw Error('编号、名称、材质需填写完整且首尾无空格')
    if(ids.has(id.toUpperCase())) throw Error(id+' 编号重复')
    ids.add(id.toUpperCase())
    lineCents(r)
    const prev=prices.get(material)
    if(prev&&(prev.unitCents!==unitCents||prev.mode!==mode)) throw Error(material+' 的计价方式或单价不统一')
    prices.set(material,{code:material,name:catalog.find(x=>x.code===material)?.name??material,mode,unitCents})
    return {id,name,material,mode,qty,length:mode==='area'?r.length:null,width:mode==='area'?r.width:null}
  })
  const rows=points.map(p=>({...p,unitCents:prices.get(p.material).unitCents}))
  const quote={rows,taxRate:q.taxRate,...recompute(rows,q.taxRate)}
  quote.rows=rows.map(r=>({...r,subtotalCents:lineCents(r)}))
  return immutable({points,prices:[...prices.values()],quote})
}
export function simulate(base) {
  const q=editable(base)
  q.rows[0].qty+=1
  q.rows[1].unitCents+=2000
  q.rows.splice(3,1)
  q.rows.splice(3,0,{...q.rows[2]})
  q.uppercase=base.quote.uppercase
  return q
}
export function detectedDemo(issues) {
  return [['missing','P04'],['duplicate','P03'],['calculation','P01'],['price','P02'],['settlement','整单','uppercase']]
    .filter(([type,id,key])=>issues.some(x=>x.type===type && x.id===id && (!key||x.field===key))).length
}
