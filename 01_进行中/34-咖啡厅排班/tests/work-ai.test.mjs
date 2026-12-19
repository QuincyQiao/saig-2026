import test from 'node:test'
import assert from 'node:assert/strict'
import http,{createServer} from 'node:http'
import {Readable,duplexPair} from 'node:stream'
import {once} from 'node:events'
import {createService} from '../service.mjs'
import {handler} from '../server.mjs'

async function callHandler(app,method,url,body) {
  const payload=body==null?'':JSON.stringify(body)
  const req=Object.assign(Readable.from(payload?[Buffer.from(payload)]:[]),{
    method,
    url,
    headers:{host:'127.0.0.1:8834','content-type':'application/json'}
  })
  let status=200,raw=''
  const res={
    set statusCode(v){status=v},
    get statusCode(){return status},
    setHeader(){},
    end(chunk){if(chunk)raw+=chunk.toString()}
  }
  await app(req,res)
  return {status,body:raw?JSON.parse(raw):null}
}

test('SAIG_AI_WORK_URL 实时触发 /work/34 理解自然口语排班指令、执行零冲突替补与合规体检，离线平滑兜底',async t=>{
  const calls=[]
  let mockMode='normal'

  const mockGateway=createServer(async(req,res)=>{
    const chunks=[]
    for await(const c of req)chunks.push(c)
    const body=JSON.parse(Buffer.concat(chunks).toString('utf8'))
    calls.push({url:req.url,method:req.method,body})

    if(mockMode==='fail'){
      res.writeHead(502,{'Content-Type':'application/json'})
      res.end(JSON.stringify({ok:false}))
      return
    }
    if(mockMode==='bad_honorific'){
      res.writeHead(200,{'Content-Type':'application/json'})
      res.end(JSON.stringify({
        ok:true,
        model:'deepseek-flash',
        action:body.action,
        data:{
          op:'audit',
          reply:'\u6b8b\u969c员工排班没有问题。'
        }
      }))
      return
    }

    const txt=String(body.input?.text||'')
    if(txt.includes('合不合规')||txt.includes('合规')){
      res.writeHead(200,{'Content-Type':'application/json'})
      res.end(JSON.stringify({
        ok:true,
        model:'deepseek-flash',
        action:body.action,
        data:{
          op:'audit',
          reply:'已为您核查本周排班：所有在岗残疾人同胞均严格控制在单日 6 小时、单周 20 小时与班间休息 60 分钟护栏内，岗位与培训资质全部匹配。'
        }
      }))
      return
    }

    if(txt.includes('帮我安排替补并执行')){
      const wedPmSlot=(body.context?.slots||[]).find(s=>s.weekday===2&&s.period===1&&s.employeeId!=null)
      res.writeHead(200,{'Content-Type':'application/json'})
      res.end(JSON.stringify({
        ok:true,
        model:'deepseek-flash',
        action:body.action,
        data:{
          op:'substitute',
          weekday:2,
          nextWeek:false,
          period:1,
          employeeId:wedPmSlot?.employeeId??null,
          employeeName:wedPmSlot?.employeeName??'',
          execute:true,
          reply:`已收到 ${wedPmSlot?.employeeName||'该位残疾人同胞'} 周三午班请假需求，已按工时上限与岗位认证为您安排零冲突替补。`
        }
      }))
      return
    }

    res.writeHead(200,{'Content-Type':'application/json'})
    res.end(JSON.stringify({
      ok:true,
      model:'deepseek-flash',
      action:body.action,
      data:{
        op:'substitute',
        weekday:2,
        nextWeek:false,
        period:1,
        employeeName:'小陈',
        execute:false,
        reply:'已理解周三下午请假顶班需求：当前虚拟档案未收录「小陈」，已按工时上限（单周≤20小时）与无障碍岗位认证为残疾人同胞筛选出不超工时的零冲突替补人选。'
      }
    }))
  })

  let workUrl
  try{
    mockGateway.listen(0,'127.0.0.1')
    await once(mockGateway,'listening')
    t.after(()=>new Promise(resolve=>mockGateway.close(resolve)))
    workUrl=`http://127.0.0.1:${mockGateway.address().port}`
  }catch(error){
    if(error.code!=='EPERM')throw error
    // 与 cafe.test.mjs 一致，禁止监听时在进程内验证。请求和响应仍经 Node HTTP 编解码。
    t.diagnostic('沙盒禁止监听，模拟网关通过进程内双向流连接')
    workUrl='http://mock-gateway.invalid'
    const request=http.request
    t.mock.method(http,'request',(options,callback)=>{
      assert.equal(options.hostname,'mock-gateway.invalid')
      return request({...options,createConnection(){
        const [client,server]=duplexPair()
        mockGateway.emit('connection',server)
        return client
      }},callback)
    })
  }

  const now=Date.parse('2026-12-16T09:00:00+08:00') // 周三
  const service=createService({clock:()=>now})
  const app=handler(service,{env:{SAIG_AI_WORK_URL:workUrl}})

  // 1) 口语含「不超工时」也能直达 /work/34，并附带在岗同胞能力边界与排班表上下文
  const r1=await callHandler(app,'POST','/api/command',{text:'周三下午小陈家里有事请假，帮我看看谁能顶一下不超工时'})
  assert.equal(r1.status,200)
  assert.equal(r1.body.source,'model')
  assert.equal(r1.body.model,'deepseek-flash')
  assert.equal(r1.body.op,'substitute')
  assert.match(r1.body.reply,/残疾人同胞/)
  assert.ok(Array.isArray(r1.body.candidates)&&r1.body.candidates.length>0,'应返回本地护栏验证的不超工时候选同胞')
  assert.ok(r1.body.candidates.every(c=>c.withinWeeklyLimit&&c.withinDailyLimit))

  assert.equal(calls.length,1)
  assert.equal(calls[0].url,'/work/34')
  assert.equal(calls[0].body.consent,true)
  assert.equal(calls[0].body.action,'resolve_schedule_command')
  assert.equal(calls[0].body.context.employees.length,20)
  assert.equal(calls[0].body.context.slots.length,63)

  // 2) 口语请求「帮我算一下这周大家排班合不合规」-> 触发 /work/34 并结合本地确定性核查返回精确报告
  const r2=await callHandler(app,'POST','/api/command',{text:'帮我算一下这周大家排班合不合规'})
  assert.equal(r2.status,200)
  assert.equal(r2.body.source,'model')
  assert.equal(r2.body.op,'aiAudit')
  assert.equal(r2.body.auditReport.compliant,true)
  assert.equal(r2.body.auditReport.stats.conflicts,0)
  assert.ok(r2.body.auditReport.maxWeekHours<=20)
  assert.match(r2.body.reply,/残疾人同胞/)

  // 3) 结构化动作真实执行：周三下午真实同胞请假并由本地护栏自动零冲突替补
  const beforeWedPm=service.commandContext('2026-12-16').slots.find(s=>s.weekday===2&&s.period===1&&s.employeeId!=null)
  const r3=await callHandler(app,'POST','/api/command',{text:`周三下午${beforeWedPm.employeeName}临时有事请假，帮我安排替补并执行`,execute:true})
  assert.equal(r3.status,200)
  assert.equal(r3.body.executed,true)
  const afterWedPm=service.commandContext('2026-12-16').slots.find(s=>s.id===beforeWedPm.id)
  assert.notEqual(afterWedPm.employeeId,beforeWedPm.employeeId,'应已替补为新同胞或安全留空')
  assert.equal(service.commandContext('2026-12-16').stats.conflicts,0,'执行后必须零冲突')

  // 4) 红线与尊称守卫：含不尊重称谓或手机号绝不发 /work/34；模型若误吐禁用称谓自动兜底替换
  const callsBeforeRedline=calls.length
  const rRed=await callHandler(app,'POST','/api/command',{text:'把手机号 13812345678 记入周三班表'})
  assert.equal(rRed.status,422)
  assert.equal(calls.length,callsBeforeRedline,'隐私红线绝不发送给 /work/34')

  mockMode='bad_honorific'
  const rGuard=await callHandler(app,'POST','/api/command',{text:'看看本周排班有没有问题'})
  assert.equal(rGuard.status,200)
  assert.match(rGuard.body.reply,/残疾人同胞/)
  assert.doesNotMatch(rGuard.body.reply,/\u6b8b\u969c/)

  // 5) 离线与故障兜底：标准口令走本地正则，未知口语在离线时平滑报错不越权
  mockMode='fail'
  const rLocal=await callHandler(app,'POST','/api/command',{text:'把周六早班空位补齐'})
  assert.equal(rLocal.status,200)
  assert.equal(rLocal.body.source,'local')
  assert.equal(rLocal.body.op,'fill')

  const offApp=handler(service,{env:{SAIG_AI_WORK_URL:workUrl,SAIG_AI_OFFLINE:'1'}})
  const callsBeforeOff=calls.length
  const rOffUnknown=await callHandler(offApp,'POST','/api/command',{text:'帮我算一下这周大家排班合不合规'})
  assert.equal(rOffUnknown.status,422)
  assert.equal(calls.length,callsBeforeOff,'离线模式绝不请求 /work/34')
})
