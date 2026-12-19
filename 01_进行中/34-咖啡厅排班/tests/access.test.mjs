import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createService} from '../service.mjs'
import {listen,interpret,commands,speak} from '../public/access.mjs'

test('语义页面、跳转、读屏区域、大字高对比和键盘焦点',()=>{
  const html=readFileSync('public/index.html','utf8')
  const css=readFileSync('public/style.css','utf8')
  for(const pattern of [/<html lang="zh-CN">/,/<nav aria-label=/,/<main /,/href="#main"/,/aria-live="polite"/,/role="status"/,/aria-pressed="false"/,/dialog .*aria-labelledby=/,/虚拟演示员工/,/残疾人同胞/])assert.match(html,pattern)
  assert.match(css,/\.large\{\s*font-size:max\(22px/)
  assert.match(css,/:focus-visible/)
  assert.match(css,/\.large .*button.*font-size:1rem/)
})
test('本地语音识别、替代接口、模拟口令逐一映射，不支持时有提示',()=>{
  class Recognition {processLocally=false;start(){this.onresult({results:[[{transcript:'暂停休息。'}]]})}}
  for(const key of ['SpeechRecognition','webkitSpeechRecognition']){
    let command
    const rec=listen({[key]:Recognition},v=>interpret(v,op=>command=op),assert.fail)
    assert.equal(rec.lang,'zh-CN')
    assert.ok(rec.processLocally)
    assert.equal(command,'pause')
  }
  assert.throws(()=>listen({}),/模拟口令/)
  assert.throws(()=>listen({SpeechRecognition:class{}}),/离线/)
  assert.throws(()=>speak({},''),/读屏/)
  for(const [text,op] of Object.entries(commands))assert.equal(interpret(text+'。',v=>v),op)
  assert.throws(()=>interpret('不要上岗打卡',assert.fail),/没有识别/)
})

test('加载前端模块，模拟按钮和语音走同一入口，培训、休息、结算、朗读及大字闭环',async t=>{
  // Minimal event targets exercise the shipped module without replacing its action handlers.
  const nodes=new Map(),events={},classes=new Set(),spoken=[]
  function node(selector){
    if(!nodes.has(selector))nodes.set(selector,{
      attrs:{},open:false,innerHTML:'',focus(){},showModal(){this.open=true},close(){this.open=false},
      querySelector:node,setAttribute(k,v){this.attrs[k]=v},getAttribute(k){return this.attrs[k]}
    })
    return nodes.get(selector)
  }
  const root={classList:{toggle(k,v){if(v)classes.add(k);else classes.delete(k)}}}
  let serverTime=Date.parse('2026-12-18T10:00:00+08:00')
  const call=createService({clock:()=>serverTime})
  const snapshot=()=>call('GET','/api/state')
  const globals={
    document:{querySelector:node,documentElement:root,addEventListener(k,f){events[k]=f}},
    window:{scrollTo(){},speechSynthesis:{cancel(){},speak(u){spoken.push(u.text)}},
      SpeechSynthesisUtterance:class{constructor(text){this.text=text}}},
    localStorage:{getItem(){},setItem(){}},
    setInterval(){},setTimeout(){},
    fetch:async (url,opts)=>{
      try{const data=call(opts.method,url,opts.body?JSON.parse(opts.body):{});return {ok:true,json:async()=>data}}
      catch(error){return {ok:false,json:async()=>({error:error.message})}}
    }
  }
  for(const [k,v] of Object.entries(globals)){
    const prev=globalThis[k]
    globalThis[k]=v
    t.after(()=>{if(prev===undefined)delete globalThis[k];else globalThis[k]=prev})
  }
  await import('../public/app.mjs')
  const main=node('#main'),panel=node('#panel')
  assert.equal(main.innerHTML.match(/data-do="slot:/g).length,63)
  assert.match(main.innerHTML,/scope="row"/)
  assert.match(main.innerHTML,/aria-current="date"/)
  node('#large').onclick()
  assert.ok(classes.has('large'))
  assert.equal(node('#large').attrs['aria-pressed'],'true')
  node('#large').onclick()
  assert.ok(!classes.has('large'))
  async function click(op,textContent=''){
    events.click({target:{closest(){return {dataset:{do:op},textContent}}}})
    await new Promise(resolve=>setImmediate(resolve))
  }
  async function command(text){
    node('#voice').onclick()
    assert.ok(panel.open&&panel.innerHTML.includes(text))
    await click('simulate',text)
  }
  await command('查看今日排班')
  assert.equal(main.innerHTML.match(/data-do="slot:/g).length,9)
  await command('朗读排班')
  assert.ok(spoken[0].includes('迎宾接待号')&&spoken[0].includes('巡场导览号'))
  await command('上岗打卡')
  assert.match(node('#message').textContent,/培训/)
  assert.equal(snapshot().sessions.length,0)
  for(const [i,lesson] of snapshot().lessons.entries()){
    await command('开始培训')
    assert.ok(panel.innerHTML.includes(lesson[0]))
    await click('answer:'+i,lesson[3])
  }
  assert.ok(snapshot().employees[18].training.every(Boolean))
  await command('上岗打卡')
  assert.match(main.innerHTML,/role="timer"/)
  await command('朗读计时')
  assert.match(spoken.at(-1),/计时中/)
  serverTime+=70000
  await command('暂停休息')
  assert.match(main.innerHTML,/休息中/)
  serverTime+=15000
  await command('继续上岗')
  serverTime+=50000
  await command('下岗结算')
  assert.match(main.innerHTML,/试算 2.00/)
  assert.match(main.innerHTML,/正式工时　00:00:00/)
  const record=snapshot().sessions[0]
  assert.equal(record.effectiveMs,120000)
  await click('detail:'+record.id)
  assert.match(panel.innerHTML,/120000 毫秒/)
  await click('close')
  await click('tab:3')
  assert.match(main.innerHTML,/20 位虚拟演示员工/)
  node('#auto').onclick()
  assert.match(spoken.at(-1),/开启自动朗读/)
  await command('播报我的今日班次')
  assert.match(spoken.at(-1),/同胞19.*没有安排班次/)
  await click('close')
  await click('tab:0')
  const saturday=snapshot().slots.find(s=>s.day===snapshot().days[5]&&s.start===540)
  await click('slot:'+saturday.id)
  await click('vacate:'+saturday.id)
  assert.equal(snapshot().stats.vacant,1)
  node('#voice').onclick()
  node('#words').value='请帮我补齐周六早班空位吧'
  events.submit({preventDefault(){},target:{id:'command'}})
  await new Promise(resolve=>setImmediate(resolve))
  assert.match(panel.innerHTML,/确认补齐空位/)
  assert.equal(snapshot().stats.vacant,1)
  await click('confirm')
  assert.equal(snapshot().stats.vacant,0)
  assert.match(main.innerHTML,/已补 1 班.*休息/)
  assert.match(spoken.at(-1),/已补 1 班/)
  await command('把周六早班空位补齐')
  assert.match(node('#message').textContent,/已排满/)
  await click('close')
  await click('tab:2')
  assert.match(main.innerHTML,/href="\.\/api\/settlement\.csv"/)
  assert.match(main.innerHTML,/正式金额 ¥0.00/)
  node('#auto').onclick()
  assert.equal(node('#auto').attrs['aria-pressed'],'false')
})
