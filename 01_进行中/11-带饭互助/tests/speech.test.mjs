import {test} from 'node:test'
import assert from 'node:assert/strict'
import {parseTask} from '../campus.mjs'
const order='一食堂的热干面送到桂园3栋，下午三点前，最多八积分'
test('先后更改交接点、截止时间、餐食和预算，未改部分保留',()=>{
 assert.deepEqual(parseTask(order+'，时间改到下午五点，改成五积分，换成豆皮，改到梅园2栋，不要葱'),{
  pickup:'一食堂',destination:'梅园2栋',deadline:'17:00',budget:5,meal:'豆皮',remarks:['不要葱']})
 assert.equal(parseTask(order+'，不，改成六积分，改为三积分').budget,3)
 assert.equal(parseTask(order.replace('三点前','三点前，不，改成五点前')).deadline,'17:00')
})
test('冲突时问清，不能借改口删除隐私、上限、无效数字或支付限制',()=>{
 for(const t of ['或九积分','还是六点前','，加辣，不辣','，两份，三份','，改到十点或八点','，改到桂园33栋','，改成51积分，改回5积分','，改成5.9积分','，微信，改成6积分','，改成5元'])assert.throws(()=>parseTask(order+t),undefined,t)
 assert.throws(()=>parseTask(order.replace('八积分','七十积分改为八积分')),/50/)
})
