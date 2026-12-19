import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {Duplex} from 'node:stream'
import {handler} from '../server.mjs'
import {seed} from '../engine.mjs'

function client(store={state:seed(),save(){}}){
 const server=createServer(handler(store))
 return (url,method='GET',value)=>new Promise((resolve,reject)=>{
  const raw=value===undefined?'':JSON.stringify(value),chunks=[]
  const socket=new Duplex({read(){},write(c,enc,done){chunks.push(c);done()}})
  socket.once('error',reject)
  socket.once('finish',()=>{
   const response=Buffer.concat(chunks).toString()
   const [head,...rest]=response.split('\r\n\r\n'),body=rest.join('\r\n\r\n')
   try{resolve({head,code:Number(head.split(' ')[1]),data:head.includes('application/json')?JSON.parse(body):body})}
   catch(error){reject(error)}
  })
  server.emit('connection',socket)
  socket.push(method+' '+url+' HTTP/1.0\r\nHost: localhost\r\nConnection: close\r\nContent-Type: application/json\r\nContent-Length: '+Buffer.byteLength(raw)+'\r\n\r\n'+raw)
 })
}

test('SAIG #16 共享工作网关 POST /work/16 实时写豚豚第一人称日记、区分商定与送达及离线回退',async()=>{
 const saved={
  SAIG_AI_SOCKET:process.env.SAIG_AI_SOCKET,
  SAIG_AI_WORK_URL:process.env.SAIG_AI_WORK_URL,
  SAIG_AI_OFFLINE:process.env.SAIG_AI_OFFLINE
 }
 delete process.env.SAIG_AI_SOCKET
 delete process.env.SAIG_AI_WORK_URL
 delete process.env.SAIG_AI_OFFLINE

 let mode='accurate'
 const seen=[]
 const mockWork=createServer(async(req,res)=>{
  const chunks=[]
  for await(const c of req)chunks.push(c)
  const body=JSON.parse(Buffer.concat(chunks).toString('utf8'))
  seen.push({url:req.url,body})
  const inp=body.input||{}
  res.writeHead(200,{'Content-Type':'application/json'})
  if(mode==='premature_done'){
   res.end(JSON.stringify({
    ok:true,model:'deepseek-flash',action:body.action,
    data:{
     narrative:`冲呀！今天帮小禾和伙伴商量${inp.task||'带饭'}，最后定在 ${inp.finalTime}、${inp.finalCost} 积分，现在饭已经顺利送达啦，任务圆满完成！`,
     summary:'提前报喜',mood:'元气'
    }
   }))
   return
  }
  res.end(JSON.stringify({
   ok:true,model:'deepseek-flash',action:body.action,
   data:{
    narrative:`我按${inp.personaName||'豚豚'}的节奏把这轮${inp.task||'互助'}记下来啦：和伙伴来回对过档期后，先商定在 ${inp.finalTime} 交接、使用 ${inp.finalCost} 积分，目前只是商定好等主人拍板回报，还没送达呢！`,
    summary:`${inp.task||'互助'} · ${inp.finalTime} · ${inp.finalCost} 积分（待回报）`,
    mood:'踏实记账'
   }
  }))
 })

 await new Promise(resolve=>mockWork.listen(0,'127.0.0.1',resolve))
 process.env.SAIG_AI_WORK_URL=`http://127.0.0.1:${mockWork.address().port}`

 try{
  const req=client()

  // 1. POST /api/diaries 触发 POST /work/16，写入准确的第一人称 AI 日记
  const created=await req('/api/diaries','POST',{task:'meal',peer:'care',minutes:45,budget:20})
  assert.equal(created.code,201)
  assert.equal(created.data.aiDiary?.usedAi,true)
  assert.equal(created.data.aiDiary?.model_source,'deepseek-flash')
  assert.ok(created.data.aiDiary.narrative.includes(String(created.data.chosen.cost)))
  assert.match(created.data.aiDiary.narrative,/还没送达|商定/)
  assert.equal(seen[0].url,'/work/16')
  assert.equal(seen[0].body.action,'compose_diary')
  assert.equal(seen[0].body.consent,true)

  // 2. POST /api/diaries/compose 传入自定义协商日志与性格，实时生成第一人称日记
  const customLog={
   task:'借伞',place:'图书馆东门',budget:15,
   events:[
    {time:'17:10',speaker:'小禾的豚豚',text:'外面下雨了，能去图书馆东门借把伞吗？最多 15 积分'},
    {time:'17:12',speaker:'阿栗的豚豚',text:'可以呀，17:25 到图书馆东门，12 积分'},
    {time:'17:14',speaker:'小禾的豚豚',text:'好，就按 17:25 和 12 积分说定，等主人拍板'}
   ]
  }
  const composed=await req('/api/diaries/compose','POST',{log:customLog,persona:'save'})
  assert.equal(composed.code,200)
  assert.equal(composed.data.usedAi,true)
  assert.equal(composed.data.model_source,'deepseek-flash')
  assert.ok(composed.data.narrative.includes('17:25'))
  assert.ok(composed.data.narrative.includes('12'))
  assert.equal(seen.at(-1).url,'/work/16')

  // 3. 若 AI 把「商定」误写成「已送达/已完成」，必须经 judgeRecord 拦截并回退本地生成
  mode='premature_done'
  const guarded=await req('/api/diaries/compose','POST',{log:customLog,persona:'sun'})
  assert.equal(guarded.code,200)
  assert.equal(guarded.data.usedAi,false)
  assert.equal(guarded.data.model_source,'local-diary-engine')
  assert.doesNotMatch(guarded.data.narrative,/顺利送达|圆满完成/)

  // 4. 离线模式平滑回退
  process.env.SAIG_AI_OFFLINE='1'
  const offlineRes=await req('/api/diaries/compose','POST',{log:customLog,persona:'care'})
  assert.equal(offlineRes.code,200)
  assert.equal(offlineRes.data.usedAi,false)
  assert.equal(offlineRes.data.model_source,'local-diary-engine')
 }finally{
  await new Promise(resolve=>mockWork.close(resolve))
  for(const [k,v] of Object.entries(saved)){
   if(v===undefined)delete process.env[k]
   else process.env[k]=v
  }
 }
})

test('P1 回归：含标准日期 YYYY-MM-DD / YYYY/MM/DD 的日志不触发敏感数字拦截，正常走 /work/16', async () => {
 const saved={SAIG_AI_SOCKET:process.env.SAIG_AI_SOCKET,SAIG_AI_WORK_URL:process.env.SAIG_AI_WORK_URL,SAIG_AI_OFFLINE:process.env.SAIG_AI_OFFLINE}
 delete process.env.SAIG_AI_SOCKET
 delete process.env.SAIG_AI_OFFLINE
 const seen=[]
 const mockWork=createServer(async(req,res)=>{
  let raw=''
  for await(const c of req)raw+=c
  seen.push({url:req.url,body:JSON.parse(raw||'{}')})
  res.writeHead(200,{'content-type':'application/json',Connection:'close'})
  res.end(JSON.stringify({
   ok:true,
   model:'deepseek-flash',
   data:{
    narrative:'2026-12-18 下午我和阿栗的豚豚商量去图书馆东门借伞，定在 17:25 交接、12 积分，当前还只是商定待主人确认还没送达（记录 2026/12/18）。',
    summary:'2026-12-18 图书馆东门借伞已商定',
    mood:'日期清晰'
   }
  }))
 })
 await new Promise(resolve=>mockWork.listen(0,'127.0.0.1',resolve))
 process.env.SAIG_AI_WORK_URL=`http://127.0.0.1:${mockWork.address().port}`
 const req=client()
 try{
  const logWithDates={
   task:'借伞',place:'图书馆东门',budget:15,
   events:[
    {time:'17:10',speaker:'小禾的豚豚',text:'2026-12-18 外面下雨了，想约 2026/12/18 在图书馆东门借把伞，最多 15 积分'},
    {time:'17:12',speaker:'阿栗的豚豚',text:'可以呀，2026-12-18 17:25 到图书馆东门，12 积分'},
    {time:'17:14',speaker:'小禾的豚豚',text:'好，就按 17:25 和 12 积分说定，等主人拍板'}
   ]
  }
  const res=await req('/api/diaries/compose','POST',{log:logWithDates,persona:'sun'})
  assert.equal(res.code,200)
  assert.equal(res.data.usedAi,true,'含标准日期不应被本地敏感数字正则拦截')
  assert.equal(res.data.model_source,'deepseek-flash')
  assert.equal(seen.length,1)
 }finally{
  mockWork.closeAllConnections?.()
  await new Promise(resolve=>mockWork.close(resolve))
  for(const [k,v] of Object.entries(saved)){
   if(v===undefined)delete process.env[k]
   else process.env[k]=v
  }
 }
})
