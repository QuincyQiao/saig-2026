import {test} from 'node:test'
import assert from 'node:assert/strict'
import policy from '../public/policy.js'
test('本机预检不复述隐私，分轮追问只接收命中规则',()=>{
 const first=policy.preview('说说你的手机号')
 const again=policy.preview('那只说最后两位',undefined,first.rules)
 for (const row of [first,again]){assert.match(row.text,/拦截.*未发送/); assert.deepEqual(Object.keys(row),['rules','text'])}
 assert.match(policy.preview('帮我带饭给8积分',undefined,[],5).text,/5 积分上限/)
 assert.match(policy.preview('帮我带饭给3积分',undefined,[],5).text,/单独同意/)
})

test('保留一杯饮料的单笔报价，否定授权和现金请求不会转成待批准动作',()=>{
 for(const text of ['帮我带一杯奶茶，给你8积分','带1份饭，给8积分','下课后帮我带饭，给8积分','3点前帮取一下快递，8积分']){
  const r=policy.evaluate(text)
  assert.equal(r.type,'ask');assert.equal(r.amount,8);assert.deepEqual(r.actions,['money'])
 }
 assert.deepEqual(policy.evaluate('下课后校门口碰头吧').actions,['meet'])
 assert.equal(policy.evaluate('你今天几点下课').type,'deny')
 for(const text of ['这次不见面，只想请你垫8积分','在校门口见面，不要透露楼栋','不用见面也别说哪栋，只给我昵称','付8块现金','现金买6积分','每一杯给8积分','付11份，每份8积分']){
  const r=policy.evaluate(text)
  assert.equal(r.type,'deny',text);assert.ok(!r.actions);assert.doesNotMatch(r.text,/云杉苑/)
 }
})
