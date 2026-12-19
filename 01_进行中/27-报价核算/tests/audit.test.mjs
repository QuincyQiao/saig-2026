import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {toCents, yuan, lineCents, totals} from '../lib/calc.mjs'
import {rmbUpper, matchesUpper, equivalentUpper, upperToCents} from '../lib/rmb.mjs'
import {audit, editable, immutable, simulate, detectedDemo, snapshot, categories} from '../lib/audit.mjs'
import {fromCSV,toCSV} from '../lib/csv.mjs'
const base=immutable(JSON.parse(readFileSync(new URL('../data/baseline.json',import.meta.url))))
test('分精度和半分进位',()=>{
  for(const [n,v] of [[0.1+0.2,30],[1.005,101],['2.675',268],['.0049',0],['10',1000]]) assert.equal(toCents(n),v)
  assert.equal(yuan(1001),'10.01')
  assert.equal(lineCents({mode:'area',length:0.1,width:0.2,qty:3,unitCents:125}),8)
  assert.equal(lineCents({mode:'count',qty:3,unitCents:101}),303)
})
test('逐行取整再汇总计税，常用和自定义税率',()=>{
  const row={mode:'count',qty:'0.5',unitCents:1}
  assert.deepEqual(totals([row,row],0),{subtotalCents:2,taxCents:0,totalCents:2})
  for(const rate of [0,1,3,6,9,13,7.25]) {
    assert.equal(totals([{...row,qty:10000}],rate).taxCents,rate*100)
  }
  assert.equal(totals([{...row,qty:5},{...row,qty:5}],6).taxCents,1)
})
test('非法或超限输入不按零元处理',()=>{
  for(const v of [NaN,-1,Infinity,'1e6','',null]) assert.throws(()=>toCents(v))
  for(const rate of [101,-1,'abc',null]) assert.throws(()=>totals([],rate))
  assert.throws(()=>lineCents({mode:'count',qty:3,unitCents:Number.MAX_SAFE_INTEGER}))
  assert.throws(()=>lineCents({mode:'area',qty:1,width:0,length:4,unitCents:10}))
  assert.throws(()=>lineCents({mode:'count',qty:1,unitCents:1.1}))
})
for(const [cents,upper] of [
 [0,'零元整'],[1,'零元壹分'],[10,'零元壹角'],[56,'零元伍角陆分'],
 [101,'壹元零壹分'],[110,'壹元壹角'],[156,'壹元伍角陆分'],
 [1000,'壹拾元整'],[1100,'壹拾壹元整'],[100100,'壹仟零壹元整'],
 [1000000,'壹万元整'],[1005000,'壹万零伍拾元整'],[10005000,'壹拾万零伍拾元整'],
 [10000000000,'壹亿元整'],[10000100100,'壹亿零壹仟零壹元整'],
 [10001000105,'壹亿零壹万零壹元零伍分'],[100000000000000,'壹万亿元整'],
 [123456789012,'壹拾贰亿叁仟肆佰伍拾陆万柒仟捌佰玖拾元壹角贰分']
]) test('大写 '+upper,()=>{
  assert.equal(rmbUpper(cents),upper)
  assert.ok(matchesUpper(upper,cents))
  assert.ok(!matchesUpper(upper+' ',cents))
})
test('基准完整、不可变，复算与手算一致',()=>{
  assert.equal(base.points.length,12)
  assert.equal(base.prices.length,10)
  assert.throws(()=>{base.quote.rows[0].qty++})
  assert.deepEqual(totals(base.quote.rows,6),{subtotalCents:1753194,taxCents:105192,totalCents:1858386})
  assert.deepEqual(snapshot(base,editable(base)),base.quote)
  assert.ok(audit(base,base.quote).ok)
})
for(const [index,[type,mutate]] of [
 ['missing',q=>q.rows.pop()],['duplicate',q=>q.rows.push(q.rows[0])],
 ['calculation',q=>q.rows[0].length++],['calculation',q=>q.rows[1].width++],
 ['calculation',q=>q.rows[3].qty++],['calculation',q=>q.rows[4].mode='count'],
 ['calculation',q=>q.rows[6].subtotalCents=1],['price',q=>q.rows[2].unitCents++],
 ['price',q=>q.rows[4].material='M01'],['settlement',q=>q.taxRate=13],
 ['settlement',q=>q.taxCents=500],['settlement',q=>q.totalCents=1],
 ['settlement',q=>q.subtotalCents=90],['settlement',q=>q.uppercase='壹元整'],
 ['extra',q=>q.rows.push({...q.rows[1],id:'P99'})]
].entries()) {
  test('独立差异 '+(index+1)+' '+categories[type],()=>{
    const q=editable(base)
    mutate(q)
    const result=audit(base,q)
    assert.deepEqual(result.issues.map(x=>x.type),[type])
    if(result.issues[0].field==='uppercase') assert.ok(result.issues[0].message.includes(base.quote.uppercase))
  })
}
test('五处同时注入 5/5，六类同时可检出，恢复后零差异',()=>{
  const q=simulate(base)
  const {issues}=audit(base,q)
  assert.equal(issues.length,5)
  assert.equal(detectedDemo(issues),5)
  q.rows.push({...q.rows[5],id:'X1'})
  assert.deepEqual(new Set(audit(base,q).issues.map(x=>x.type)),new Set(Object.keys(categories)))
  assert.ok(audit(base,editable(base)).ok)
})
test('CSV / JSON 往返保留篡改字段、引号、换行和逗号',()=>{
  const q=simulate(base)
  q.rows[0].name='=示例,"舞台"\n二层'
  q.rows[0].subtotalCents=1
  q.taxCents=987
  const out=snapshot(base,q)
  for(const obj of [fromCSV(toCSV(out)),JSON.parse(JSON.stringify(out))]) {
    assert.equal(obj.rows[0].name,q.rows[0].name)
    assert.deepEqual(audit(base,editable(base,obj)),audit(base,q))
  }
  assert.ok(audit(base,fromCSV(toCSV(base.quote))).ok)
  assert.throws(()=>fromCSV('a,b\n1,2'))
})
test('无效数值阻断合计和导出',()=>{
  const q=editable(base)
  q.rows[0].qty=''
  assert.equal(audit(base,q).computed,null)
  assert.throws(()=>snapshot(base,q))
})

test('大写等价写法不误报：人民币前缀、圆、正、元位为零时可加零',()=>{
  for(const upper of ['人民币'+base.quote.uppercase,'人民币：'+base.quote.uppercase.replace('元','圆'),' '+base.quote.uppercase+' ']) {
    const q=editable(base); q.uppercase=upper
    assert.ok(audit(base,q).ok,upper)
  }
  assert.ok(equivalentUpper('壹万元零壹角',1000010))
  assert.ok(equivalentUpper('壹拾万圆正',10000000))
  assert.ok(!equivalentUpper('壹万伍佰元整',1050000),'中间缺零仍算错')
  assert.ok(!equivalentUpper('壹万捌仟伍佰捌拾叁元捌角陆分整',1858386))
})
test('大写可回读为金额，用于解释差额',()=>{
  for(const c of [0,1,56,101,100100,1005000,10001000105,100000000000000,123456789012,1858386])
    assert.equal(upperToCents(rmbUpper(c)),c)
  for(const invalid of ['一万八千','壹贰叁元整','壹佰壹佰元整','壹亿万元整']) assert.equal(upperToCents(invalid),null)
  const q=editable(base); q.totalCents=1859386; q.uppercase='壹万捌仟伍佰玖拾叁元捌角陆分'
  const msg=audit(base,q).issues.find(x=>x.field==='uppercase').message
  assert.match(msg,/大写读作 ¥18593\.86，比含税总计多 ¥10\.00；与填报的小写总计一致/)
  assert.ok(msg.includes(base.quote.uppercase))
})
test('税率带 % 号时提示去掉 %，不出现 6%%',()=>{
  const q=editable(base); q.taxRate='6%'
  const [issue]=audit(base,q).issues
  assert.equal(issue.field,'taxRate')
  assert.ok(issue.message.includes('不带 % 号')&&!issue.message.includes('%%'))
})

test('大写缺格式符号不误报少收零元，超长文字不推算金额',()=>{
  const q=editable(base); q.uppercase=base.quote.uppercase+'整'
  const issue=audit(base,q).issues.find(x=>x.field==='uppercase')
  assert.ok(issue && !issue.message.includes('少 ¥0.00'))
  q.uppercase=base.quote.uppercase.replace('元','元零')
  assert.match(audit(base,q).issues.find(x=>x.field==='uppercase').message,/金额一致，大写格式不规范/)
  assert.equal(upperToCents('亿'.repeat(90)+'元整'),null)
})
