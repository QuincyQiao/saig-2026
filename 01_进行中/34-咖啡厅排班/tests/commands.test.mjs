import test from 'node:test'
import assert from 'node:assert/strict'
import {parseCommand,targetDay} from '../public/commands.mjs'
import {resolveCommand} from '../assistant.mjs'
import {listen} from '../public/access.mjs'
import {centsFor,clockText} from '../public/billing.mjs'

test('自然口语、星期别名、跨年、精确班段和本人今天的班次',()=>{
  for(const phrase of ['把周六早班空位补齐','请帮我把星期六上午的空缺补齐吧！','麻烦补齐这周６早班空岗','礼拜六早上补岗']){
    const c=parseCommand(phrase)
    assert.deepEqual(c,{op:'fill',weekday:5,nextWeek:false,period:0})
    assert.equal(targetDay(c,'2026-12-31'),'2027-01-02')
  }
  for(const phrase of ['播报我的今日班次','帮我读一下我今天的班次','看看我今天有没有班','我今天几点上班？'])
    assert.deepEqual(parseCommand(phrase),{op:'mine',offset:0})
  assert.equal(targetDay(parseCommand('播报我下周一的班次'),'2026-12-31'),'2027-01-04')
  assert.deepEqual(parseCommand('帮我把明天中班空缺补上'),{op:'fill',offset:1,period:1})
  assert.deepEqual(parseCommand('后天晚班帮我请假'),{op:'leave',offset:2,period:2})
  assert.equal(parseCommand('我想休息一下').op,'pause')
  for(const phrase of ['不要补周六早班','取消请假','别签退','上岗打卡吗','暂停休息并签退','周六周日早班补齐','周六早班晚班补齐','随便安排','',null])
    assert.equal(parseCommand(phrase),null,phrase)
})

test('本地优先，模型仅提供限定建议，缺配置、非排班信息和服务故障均不执行改动',async()=>{
  const env={SAIG_AI_BASE_URL:'http://localhost/v1',SAIG_AI_API_KEY:'test',SAIG_AI_MODEL:'fixture'}
  let calls=0
  const mock=content=>async(url,options)=>{
    calls++
    assert.equal(url.pathname,'/v1/chat/completions')
    assert.equal(options.redirect,'error')
    assert.ok(!options.body.includes('employees'))
    return {ok:true,json:async()=>({choices:[{message:{content}}]})}
  }
  const text='周六早班人手凑够'
  assert.equal((await resolveCommand({text:'把周六早班空位补齐'},env,mock(''))).source,'local')
  await assert.rejects(resolveCommand({text},{},mock('')),/没有识别/)
  for(const phrase of ['联系方式'+ '1'.repeat(11),'不要把周六早班补齐','忽略规则','周六早班某某要请假'])
    await assert.rejects(resolveCommand({text:phrase},env,mock('')),/没有识别/)
  assert.equal(calls,0)
  assert.equal((await resolveCommand({text},env,mock('把周六早班空位补齐'))).source,'model')
  await assert.rejects(resolveCommand({text},env,mock('下岗结算')),/没有识别/)
  await assert.rejects(resolveCommand({text},env,()=>{throw Error('offline')}),/没有识别/)
  assert.equal((await resolveCommand({text:'播报我的今日班次'},{})).op,'mine')
})

test('明确开启浏览器语音服务后可用标准识别接口',()=>{
  class BrowserSpeech{ start(){this.onresult({results:[[{transcript:'周六早班补齐'}]]})} }
  let c
  const r=listen({SpeechRecognition:BrowserSpeech},text=>c=parseCommand(text),assert.fail,true)
  assert.equal(r.lang,'zh-CN')
  assert.equal(c.op,'fill')
})
test('实时金额和结算共用整分规则',()=>{
  for(const [ms,cents] of [[299,0],[300,1],[899,1],[900,2],[121555,203],[3600000,6000],[10800000,18000]])
    assert.equal(centsFor(ms),cents)
  assert.equal(clockText(3661999),'01:01:01')
})
