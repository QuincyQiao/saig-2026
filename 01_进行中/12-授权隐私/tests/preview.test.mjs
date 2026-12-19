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
