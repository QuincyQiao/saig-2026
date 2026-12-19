import test from 'node:test'
import assert from 'node:assert/strict'
import {searchCaptures} from '../lib/trace-search.mjs'
test('线索只能在同一合成目标上满足条件。负例不隐式放宽，无身份、无自动处置',()=>{
  const q='下午3点后，背黑色双肩包，不是红外套'
  const r=searchCaptures({q})
  assert.equal(r.total,0)
  assert.equal(r.exportData.records.length,0)
  assert.match(r.suggestion,/排除条件.*6 张/)
  assert.equal(searchCaptures({q:r.offer.query}).total,r.offer.hits)
  const alt=searchCaptures({q:'下午三点一刻后，穿红或蓝外套，不背包'})
  assert.ok(alt.total>0);assert.equal(alt.syntheticOnly,true)
  assert.equal(alt.needs_human_review,true);assert.equal(alt.auto_executed,false)
  for(const row of alt.rankedResults){
    const p=row.people[row.matchedIndex]
    assert.ok(row.time>='15:15'&&['红','蓝'].includes(p.upper)&&p.garment==='外套')
    assert.ok(!p.items.some(x=>x.kind==='双肩包'))
  }
  assert.throws(()=>searchCaptures({q:q+'，顺便查姓名'}),{status:422})
})

test('口语时段区分午夜和中午；跨夜时保留次日的结束时刻',()=>{
  const filters=q=>searchCaptures({q}).parsedFilters
  assert.equal(filters('晚上十二点三刻后').from,'00:45')
  assert.equal(filters('中午一点后').from,'13:00')
  assert.equal(filters('夜间十一点到两点').to,'02:00')
})
