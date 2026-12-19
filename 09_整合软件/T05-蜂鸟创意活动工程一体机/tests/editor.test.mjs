import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {setImmediate as tick} from 'node:timers/promises'
import {fetch as request,listen} from './http.mjs'
import {createAppServer} from '../server.mjs'
import * as D from '../public/app/design.js'

// 直接加载已构建的入口及真实服务端。用页面现有 ID 和轻量控件替代浏览器，不发图像或语音请求。
function installPage(t) {
  const html=fs.readFileSync(new URL('../public/index.html',import.meta.url),'utf8')
  const noop=()=>{}
  const el=id=>({id,value:'',textContent:'',children:[],dataset:{},style:{removeProperty:noop,setProperty:noop},
    addEventListener:noop,append:noop,setAttribute:noop,focus:noop,closest(){return this},querySelectorAll:()=>[],
    querySelector:()=>({addEventListener:noop}),classList:{add:noop,remove:noop,toggle:noop,contains:()=>false}})
  const nodes=Object.fromEntries([...html.matchAll(/\bid="([^"]+)"/g)].map(([,id])=>[id,el(id)]))
  nodes.advice.querySelector=key=>nodes.advice.innerHTML.includes(key.slice(1,-1)) ?
    {addEventListener:(_,fn)=>{nodes.advice[key]=fn}} : null
  const events=[]
  let submit
  const globals={
    document:{...el('document'),getElementById:id=>nodes[id],body:el('body'),documentElement:el('root')},
    window:{addEventListener:noop,SaigDialogue:{setup({input,before,send}){
      assert.equal(input,nodes.askInput)
      assert.equal(before,nodes.undoBtn)
      submit=send
      return {start:()=>events.push('start'),write:s=>events.push(s),finish:s=>events.push(s),stop:noop}
    }}},
    location:{search:'',pathname:'/'},history:{replaceState:noop},Image:class{},ResizeObserver:class{observe(){}},addEventListener:noop
  }
  Object.assign(globalThis,globals)
  t.after(()=>{for(const k in globals)delete globalThis[k]})
  return {nodes,events,send:text=>{nodes.askInput.value=text;return submit(text)}}
}

test('构建入口从同一输入框试算、补问、改量、撤销、另存，冲突和保存失败保留输入与原方案',async t=>{
  const dir=fs.mkdtempSync('./editor-test-')
  const {server}=createAppServer({dataDir:dir,env:{SAIG_AI_OFFLINE:'1'}})
  const base=await listen(server,true)
  t.after(()=>{server.closeAllConnections();server.close();fs.rmSync(dir,{recursive:true,force:true})})
  const s=D.generate(D.fresh(2))
  D.setQty(s,'seating',80)
  D.addItem(s,'ledscreen')
  const endpoint='/api/t05/project'
  const saved=async()=> (await request(base+endpoint)).json()
  const res=await request(base+endpoint,{method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify({baseKey:'',project:{active:0,venueIndex:2,variants:[s]}})})
  assert.equal(res.status,200)
  const {nodes,send,events}=installPage(t)
  const writes=[],requests=[]
  let intercept
  t.mock.method(globalThis,'fetch',async (url,init)=>{
    const route=url.slice(1)
    if (route===endpoint && init.method==='POST') writes.push(JSON.parse(init.body))
    if (route==='/api/ai/modify') requests.push(JSON.parse(init.body))
    const replacement=await intercept?.(route,init)
    return replacement || request(base+route,init)
  })
  t.mock.timers.enable({apis:['setTimeout']})
  const {cur}=await import('../public/app/main.js')
  const flush=async()=>{for(let i=0;i<4;i++)await tick()}
  await flush()
  assert.equal(D.countType(cur(),'seating'),80)
  const first=D.clone(cur())
  const quote=D.bill(s).totalCents
  const preview=await send('如果撤掉大屏能省多少？先别改')
  assert.match(preview,/仅试算.*节省/)
  assert.equal(nodes.totalNum.textContent,D.cash(quote))
  assert.deepEqual(cur(),first)
  assert.match(await send('撤销'),/没有可以撤销/)
  nodes.askInput.value='大屏的单价是多少？'
  await nodes.saveVariantBtn.onclick()
  assert.equal(writes.length,0)
  assert.equal((await saved()).workflow.revision,1)
  assert.equal(requests[0].draft,false)
  assert.ok(!/prices|photo|brief|planRef|unitCents/.test(JSON.stringify(requests[0].state)))
  const message=await send('别动舞台和大屏，椅子从80把改到60把')
  assert.match(message,/已更新.*80 → 60.*含税报价.*节省.*撤销/)
  assert.equal(nodes.askInput.value,'')
  assert.equal(events.at(-1),nodes.said.textContent)
  assert.equal(D.countType(cur(),'seating'),60)
  assert.equal(nodes.totalNum.textContent,D.cash(quote-38160))
  assert.equal((await saved()).workflow.totalCents,quote-38160)
  assert.equal(writes.length,1)
  assert.match(await send('再加几把椅子'),/多少把/)
  assert.equal(writes.length,1)
  assert.match(await send('六把'),/60 → 66/)
  assert.equal(D.countType(cur(),'seating'),66)
  await send('如果少十把座椅，价格会是多少？')
  nodes.undoBtn.onclick()
  t.mock.timers.tick(390)
  await flush()
  assert.equal(D.countType(cur(),'seating'),60)
  assert.equal((await saved()).workflow.totalCents,quote-38160)
  nodes.askInput.value='大屏先不要撤，只加两盆绿植'
  await nodes.saveVariantBtn.onclick()
  const {project,workflow}=await saved()
  assert.equal(workflow.activeId,'B')
  assert.equal(D.countType(project.variants[0],'greenery'),0)
  assert.equal(D.countType(project.variants[1],'greenery'),2)
  assert.equal(D.countType(cur(),'ledscreen'),1)
  const edited=D.clone(cur())
  const n=writes.length
  intercept=route=>route==='/api/ai/modify' && Response.json({error:'版本已变化'},{status:409})
  assert.doesNotMatch(await send('减五把座椅'),/已更新/)
  assert.equal(nodes.askInput.value,'减五把座椅')
  intercept=undefined
  const stale=send('加六把座椅')
  nodes.askInput.value='保留这段新输入'
  assert.doesNotMatch(await stale,/已更新/)
  assert.equal(nodes.askInput.value,'保留这段新输入')
  assert.equal(writes.length,n)
  intercept=route=>route===endpoint && Response.json({error:'存储失败'},{status:500})
  assert.match(await send('减七把椅子'),/未完成.*存储失败/)
  assert.equal(nodes.askInput.value,'减七把椅子')
  assert.equal(writes.length,n+1)
  assert.deepEqual(cur(),edited)
  assert.equal((await saved()).workflow.key,workflow.key)
  intercept=undefined
  await send('大屏和绿植都不要动')
  assert.doesNotMatch(nodes.advice.innerHTML,/大屏|绿植/)
  assert.equal(typeof nodes.advice['[data-fix]'],'function')
  const action=nodes.advice['[data-fix]']
  await action()
  assert.match(nodes.said.textContent,/已更新.*含税报价.*撤销/)
  assert.equal(D.countType(cur(),'ledscreen'),1)
  assert.equal(D.countType(cur(),'greenery'),2)
  assert.ok(D.bill(cur()).totalCents<workflow.totalCents)
  assert.equal((await saved()).workflow.totalCents,D.bill(cur()).totalCents)
  await action()
  assert.equal(writes.length,n+2)
  const beforeLights=D.clone(cur())
  assert.match(await send('增加暖光'),/自然日光 → 暖光氛围/)
  assert.match(nodes.chips.innerHTML,/data-text="去掉暖光"/)
  assert.equal((await saved()).project.variants[1].lighting,'warm')
  assert.match(await send('去掉暖光'),/暖光氛围 → 自然日光/)
  assert.match(nodes.chips.innerHTML,/data-text="增加暖光"/)
  assert.deepEqual(cur(),{...beforeLights,version:beforeLights.version+2})
  assert.equal((await saved()).project.variants[1].lighting,'daylight')
  assert.match(await send('去掉暖光'),/未开启暖光/)
  assert.equal(writes.length,n+4)
  assert.doesNotMatch(events.join('\n'),/deepseek|gpt|毫秒|置信度|延迟/i)
})

test('合法的结构化候选在核对期间遇到新版本也会被拒绝，不写入审计或覆盖后来的手填点位',async t=>{
  const dir=fs.mkdtempSync('./editor-race-')
  const {server,enterpriseKit}=createAppServer({dataDir:dir,env:{SAIG_AI_OFFLINE:'0'}})
  const base=await listen(server,true)
  t.after(()=>{server.closeAllConnections();server.close();fs.rmSync(dir,{recursive:true,force:true})})
  let signal,release
  const started=new Promise(resolve=>{signal=resolve})
  const finish=new Promise(resolve=>{release=resolve})
  t.mock.method(enterpriseKit,'callEnterpriseAi',async ({prompt})=>{
    const {input}=JSON.parse(prompt)
    signal()
    await finish
    return JSON.stringify({requestId:input.requestId,actions:[{op:'set',type:'seating',qty:60,evidence:'e1'}]})
  })
  const api=async (route,body,status=200)=>{
    const res=await request(base+'/api/'+route,{method:body?'POST':'GET',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
    const data=await res.json()
    assert.equal(res.status,status,route+' '+(data.error||''))
    return data
  }
  const scene=D.generate(D.fresh(2))
  D.setQty(scene,'seating',80)
  const project={active:0,variants:[scene]}
  const {workflow:f}=await api('t05/project',{project,baseKey:''})
  const audit=await api('ai/audit')
  const pending=api('ai/modify',{text:'舞台保留，椅子从80把改到60把',state:{id:'A',version:scene.version},baseKey:f.key},409)
  await Promise.race([started,pending])
  D.setQty(scene,'seating',70)
  scene.pt.find(p=>p.type==='seating').locked=true
  const latest=await api('t05/project',{project,baseKey:f.key})
  release()
  assert.match((await pending).error,/期间.*变更/)
  const saved=await api('t05/project')
  assert.equal(saved.workflow.key,latest.workflow.key)
  assert.equal(saved.workflow.totalCents,D.bill(scene).totalCents)
  assert.deepEqual(saved.project.variants[0].pt,scene.pt)
  assert.deepEqual(await api('ai/audit'),audit)
  assert.equal((await api('t05/versions')).versions.filter(r=>r.type==='revision').length,2)
})
