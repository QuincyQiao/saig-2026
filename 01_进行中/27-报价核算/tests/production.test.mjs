import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {audit,createReference,editable,immutable,repair,simulate,snapshot} from '../lib/audit.mjs'
import {areaText,lineCents} from '../lib/calc.mjs'
import {toCSV,fromCSV} from '../lib/csv.mjs'
import {explain,mergeMaterials,parseMaterials} from '../lib/assistant.mjs'
const base=immutable(JSON.parse(readFileSync(new URL('../data/baseline.json',import.meta.url))))

test('16 种独立改动，穷举 4368 种五项组合，逐字段检出且修复通过',()=>{
  const changes=[
    ...Object.entries({length:13,width:4,qty:2,unitCents:9900,subtotalCents:7,area:'1',material:'M08',name:'新名称'})
      .map(([key,value])=>[key,q=>{q.rows[0][key]=value},x=>x.index===0&&x.key===key]),
    ...Object.entries({taxRate:7.35,subtotalCents:1,taxCents:2,totalCents:3,uppercase:'叁元整'})
      .map(([key,value])=>[key,q=>{q[key]=value},x=>x.type==='settlement'&&x.key===key]),
    ['漏项',q=>q.rows.splice(4,1),x=>x.type==='missing'&&x.id==='P05'],
    ['重复',q=>q.rows.push({...q.rows[2]}),x=>x.type==='duplicate'&&x.id==='P03'],
    ['计价',q=>{q.rows[1].mode='count'},x=>x.index===1&&x.key==='mode']
  ]
  const initial=editable(base)
  let tested=0
  function visit(start,chosen) {
    if(chosen.length===5) {
      const q=structuredClone(initial)
      for(const [,change] of chosen) change(q)
      const result=audit(base,q)
      for(const [name,,found] of chosen) assert.ok(result.issues.some(found),name)
      assert.equal(audit(base,repair(base,q)).ok,true)
      tested++
      return
    }
    for(let i=start;i<changes.length;i++) visit(i+1,[...chosen,changes[i]])
  }
  visit(0,[])
  assert.equal(tested,4368)
})
test('错误编号、非法数量与无效税率不掩盖同一行或整单的其他差异',()=>{
  const q=editable(base)
  Object.assign(q.rows[0],{id:'P80',qty:'',width:9,length:5,unitCents:null,subtotalCents:9})
  Object.assign(q,{taxRate:110,taxCents:9,totalCents:0,uppercase:'零元整'})
  const result=audit(base,q)
  assert.equal(result.computed,null)
  for(const key of ['id','qty','width','length','unitCents','subtotalCents','taxRate','taxCents','totalCents','uppercase']) {
    const diff=result.issues.find(x=>x.key===key)
    assert.ok(diff&&'actual' in diff&&'expected' in diff,key)
  }
  assert.equal(audit(base,repair(base,q)).ok,true)
})
test('修复保留拖拽顺序、备注与原数据，重复仅保留一行，漏项补齐',()=>{
  const dirty=simulate(base)
  dirty.rows.reverse()
  dirty.rows[0].remark='核验用'
  const before=structuredClone(dirty)
  const result=repair(base,dirty)
  assert.deepEqual(dirty,before)
  assert.equal(result.rows[0].id,'P12')
  assert.equal(result.rows[0].remark,'核验用')
  assert.equal(result.rows.filter(r=>r.id==='P03').length,1)
  assert.equal(result.rows.at(-1).id,'P04')
  assert.deepEqual(repair(base,result),result)
  assert.match(explain(base,dirty),/漏报点位.*重复计费/)
  assert.match(explain(base,result),/18583.86/)
})
test('面积精度、分位进位、税率小数和独立项目基准',()=>{
  const r={id:'A1',name:'灯牌',mode:'area',length:0.0001,width:0.0001,qty:0.0001,unitCents:500,material:'灯布'}
  assert.equal(areaText(r),'0.000000000001')
  assert.equal(areaText({...r,length:3,width:2,qty:20}),'120')
  const q={taxRate:'7.125',rows:[{...r,length:'1.001',width:1,qty:1}]}
  const custom=createReference(q,base.prices)
  assert.equal(custom.quote.subtotalCents,501)
  assert.equal(custom.quote.taxCents,36)
  assert.ok(audit(custom,q).ok)
  q.rows[0].qty=2
  assert.equal(audit(custom,q).issues[0].expected,1)
  assert.ok(audit(custom,repair(custom,q)).ok)
  assert.throws(()=>createReference({rows:[r,r],taxRate:6},[]),/重复/)
  assert.throws(()=>createReference({rows:[r,{...r,id:'A2',unitCents:900}],taxRate:6},[]),/不统一/)
  assert.throws(()=>createReference({rows:[r],taxRate:-1},[]))
  assert.throws(()=>audit(base,{rows:Array(1001).fill(r)}))
})
test('带 BOM 的 Excel 往返，保留手工面积、公式样式文本及异常金额',()=>{
  const q=editable(base)
  Object.assign(q.rows[0],{area:'13.05',name:'  +2,张"贴纸"\n展位'})
  q.taxCents='错误'
  const text=toCSV(snapshot(base,q))
  assert.equal(text.charCodeAt(0),0xfeff)
  assert.ok(text.includes('"\'  +2,'))
  for(const s of [text,text.slice(1)]) {
    const data=fromCSV(s)
    assert.equal(data.rows[0].name,q.rows[0].name)
    assert.equal(data.rows[0].area,'13.05')
    assert.equal(data.taxCents,q.taxCents)
    assert.ok(audit(base,data).issues.some(x=>x.key==='area'&&x.expected==='54'))
  }
  assert.throws(()=>fromCSV(text+'"'),/未闭合/)
})
test('口语中文尺寸、件数、价格、税率；同编号更新与追加模式互不干扰',()=>{
  const parsed=parseMaterials(base,'做两块签到墙，长五米，宽二点八米，每平方米六十五元；导视立牌八个，每个158元；税率百分之六')
  assert.equal(parsed.rows.length,2)
  assert.equal(lineCents(parsed.rows[0]),182000)
  assert.equal(parsed.rows[1].qty,8)
  assert.equal(parsed.taxRate,6)
  const q=editable(base)
  const merged=mergeMaterials(q,parsed)
  assert.equal(merged.rows.length,12)
  assert.equal(merged.rows[1].qty,2)
  assert.equal(q.rows[1].qty,1)
  assert.equal(audit(base,merged).issues.length,1)
  assert.equal(mergeMaterials(q,parsed,'append').rows.length,14)
  assert.equal(mergeMaterials(q,parsed,'replace').rows.length,2)
  const tax=parseMaterials(base,'把税率调到 9% 重算含税总计和大写')
  assert.equal(mergeMaterials(q,tax).taxRate,9)
})
test('口语厘米、半米、计件、清单外项目和制表符分列',()=>{
  const spec=parseMaterials(base,'地贴80厘米×45厘米16张，52元/平；新做海报5张，每张20块；税率按 6%')
  assert.equal(lineCents(spec.rows[0]),29952)
  assert.equal(spec.rows[1].name,'海报')
  assert.equal(spec.rows[1].unitCents,2000)
  const unknown=parseMaterials(base,'折叠椅20把，每把12元；气球两百个，每个三元')
  const q=mergeMaterials({rows:[],taxRate:6},unknown)
  assert.equal(q.rows[0].qty,20)
  assert.notEqual(q.rows[0].id,q.rows[1].id)
  assert.equal(q.rows[1].qty,200)
  assert.equal(parseMaterials(base,'背景板12米乘4米半，2块，38.5元/平').rows[0].width,4.5)
  const tsv=parseMaterials(base,'P01\t主舞台背景板\tM01\t面积\t6\t3\t2\t80')
  assert.equal(lineCents(tsv.rows[0]),288000)
  assert.throws(()=>parseMaterials(base,'气球十个'),/缺少单价/)
  assert.throws(()=>parseMaterials(base,'立牌-3个'))
  assert.throws(()=>parseMaterials(base,'税率101%'))
  assert.throws(()=>parseMaterials(base,'立牌八个；无法辨认的第二项'))
})
test('小写 x 是乘号，口述宽高与中文半米不应误用默认尺寸',()=>{
  for(const text of ['背景板6x3米2块，单价80元','背景板 6米宽、3米高，2块，80元一平','背景板宽6米，高3米，2块，80元一平']) {
    const {rows:[r]}=parseMaterials(base,text)
    assert.deepEqual([r.id,r.length,r.width,r.qty,r.unitCents],['P01',6,3,2,8000])
  }
  assert.equal(parseMaterials(base,'背景板六米乘三米半，两块').rows[0].width,3.5)
})
