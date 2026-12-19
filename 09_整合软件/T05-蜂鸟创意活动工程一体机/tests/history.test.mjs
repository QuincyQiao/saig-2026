import test from 'node:test'
import assert from 'node:assert/strict'
import {versionRequest,historicalChange} from '../src/history.js'
import {generate,fresh,clone,setQty,bill,countType,addItem} from '../src/design.js'
import {parseRequest,reconcileChange} from '../src/changes.js'
test('明确说出版本号才取用历史布置和配色，不能夹带删除、未知操作或未来版本',()=>{
 assert.deepEqual(versionRequest('还是用刚才的第二版，不过颜色换回第一版',3),{layout:2,color:1})
 assert.deepEqual(versionRequest('配色用第 1 版，布置用第 2 版。',3),{layout:2,color:1})
 assert.deepEqual(versionRequest('恢复上一版',3),{layout:2})
 assert.deepEqual(versionRequest('配色换回第一版',3),{color:1})
 assert.ok(versionRequest('用第2版，把主背景也删掉',3).error)
 assert.ok(versionRequest('沿用第3版，增加两把椅子',3).error)
 assert.ok(versionRequest('用第3版',2).error)
 assert.equal(versionRequest('如果移除一块屏幕呢？',2),null)
})
test('版本只提取布置，不回退新价表、税率或收款设置。手工点位、跨场地阻断',()=>{
 const s=generate(fresh(2))
 setQty(s,'seating',70);s.theme=1
 const p={active:0,variants:[s]}
 const a=clone(p),b=clone(p)
 a.variants[0].theme=0
 b.variants[0].theme=2
 b.variants[0].taxRate=0
 b.variants[0].prices=[]
 setQty(b.variants[0],'seating',65)
 const versions=[{revision:1,project:a},{revision:2,project:b}]
 const before=clone(p),snapshot=clone(versions)
 const r=historicalChange(p,{layout:2,color:1},versions)
 assert.equal(countType(r.next,'seating'),65);assert.equal(r.next.theme,0)
 assert.deepEqual(p,before);assert.deepEqual(versions,snapshot)
 assert.deepEqual(r.next.prices,s.prices);assert.equal(r.next.taxRate,s.taxRate)
 assert.equal(r.quote.afterCents,bill(r.next).totalCents)
 assert.throws(()=>historicalChange(p,{layout:2},versions,{protectedTypes:['seating']}),/锁定/)
 b.variants[0].w++
 assert.throws(()=>historicalChange(p,{layout:2},versions),/场地/)
})
test('只读试算有可绘制的副本，原点位和返回字段不变',()=>{
 const s=generate(fresh(2))
 addItem(s,'ledscreen')
 const snapshot=clone(s)
 const intent=parseRequest('如果撤掉大屏能省多少？先别改',s)
 let next
 const {result}=reconcileChange(s,intent,null,{paintPreview:n=>{next=n}})
 assert.equal(result.changed,false)
 assert.equal(result.next,undefined)
 assert.equal(countType(next,'ledscreen'),0);assert.deepEqual(s,snapshot)
 assert.equal(result.quote.afterCents,bill(next).totalCents)
})

test('比较已保存版本和两个方案仅展示各自原价。恢复时优先选取同名分支',async()=>{
  assert.equal(versionRequest('再出一版对比方案',3),null)
  const {variantComparison}=await import('../src/history.js')
  const a=generate(fresh(2)),b={...clone(a),id:'B',name:'方案 B',taxRate:0}
  setQty(b,'seating',70)
  const p={active:1,variants:[a,b]}
  const versions=[{revision:1,project:{...clone(p),active:0}},{revision:2,project:clone(p)}]
  const request=versionRequest('对比第1版和第2版',2)
  assert.deepEqual(request,{compare:[1,2]})
  const snapshot=clone(p)
  for(const r of [historicalChange(p,request,versions),variantComparison('把A、B两个方案的报价对比一下',p),variantComparison('A方案和B方案哪个更省钱？',p)]){
    assert.equal(r.changed,false)
    assert.deepEqual([r.quote.beforeCents,r.quote.afterCents],[bill(a).totalCents,bill(b).totalCents])
    assert.match(r.message,/便宜.*仅对比/)
    assert.equal(r.next,undefined)
  }
  assert.deepEqual(p,snapshot)
  assert.ok(variantComparison('对比方案A和方案C',p).error)
  assert.equal(historicalChange(p,{layout:1},versions).changed,false)
  setQty(b,'seating',60)
  assert.equal(countType(historicalChange(p,{layout:1},versions).next,'seating'),70)
})
