import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,readFileSync} from 'node:fs'
import {createServer} from 'node:http'
import {Readable} from 'node:stream'
import {handler,persistent} from '../server.mjs'
import {createService,duration} from '../service.mjs'
import {audit,seed,ensure,fits,localDate,lessons} from '../scheduling.mjs'

const base=Date.parse('2026-12-18T09:00:00+08:00')
const fixture=()=>{
  let ms=base
  const call=createService({clock:()=>ms})
  return {call,set:n=>ms=base+n,state:()=>call('GET','/api/state'),post:(path,b)=>call('POST','/api/'+path,b)}
}
const status=n=>e=>e.status===n
function prove(s){
  assert.equal(s.stats.conflicts,0)
  assert.equal(s.stats.vacant,0)
  for(const a of s.slots){
    const e=s.employees.find(p=>p.id===a.employeeId)
    assert.ok(e.training.every(Number.isInteger))
    assert.ok(e.skills.includes(a.robot))
    assert.ok(e.windows.some(w=>w.days.includes(s.days.indexOf(a.day)) && w.start<=a.start && w.end>=a.end))
    assert.ok(!a.excluded.includes(e.id))
    assert.ok(a.start<a.end && a.end-a.start<=180)
    let daily=0
    for(const b of s.slots.filter(b=>b.day===a.day)){
      if(a.employeeId===b.employeeId)daily+=b.end-b.start
      if(a===b)continue
      if(a.robot===b.robot)assert.ok(a.end<=b.start||b.end<=a.start)
      if(a.employeeId===b.employeeId)assert.ok(a.end+60<=b.start||b.end+60<=a.start)
    }
    assert.ok(daily<=360)
  }
}
test('20 位虚拟演示员工，固定代号、技能、偏好与个性化时窗',()=>{
  const s=fixture().state()
  assert.equal(s.employees.length,20)
  assert.equal(new Set(s.employees.map(e=>e.name)).size,20)
  assert.equal(new Set(s.employees.map(e=>JSON.stringify(e.windows))).size,20)
  for(const e of s.employees){
    assert.match(e.name,/^同胞\d{2}-[\u4e00-\u9fff]{2}$/)
    assert.equal(e.label,'虚拟演示员工')
    assert.deepEqual(Object.keys(e),['id','name','label','windows','skills','preference','note','training'])
    assert.ok(e.skills.length&&e.preference&&e.windows.length)
    assert.doesNotMatch(e.name+e.note+e.preference,/\d{3}|路|街道|小区|身份证|电话/)
  }
})
test('周、日及跨年排班，逐人逐班独立核算覆盖率、技能与间隔',()=>{
  const {call,post}=fixture()
  for(const day of ['2026-12-18','2027-01-01','2028-02-29']){
    for(const scope of ['week','day']){
      assert.deepEqual(post('schedule',{day,scope}),{conflicts:0,vacant:0,total:63})
      const s=call('GET','/api/state?date='+day)
      assert.equal(s.slots.filter(t=>t.day===day).length,9)
      assert.equal(new Set(s.slots.map(t=>[t.day,t.start,t.robot].join())).size,63)
      prove(s)
    }
  }
  assert.throws(()=>call('GET','/api/state?date=2026-02-29'),status(422))
  assert.equal(localDate(Date.parse('2026-12-31T16:00Z')),'2027-01-01')
})
test('63 个班次分别请假均可替补，周重排不撤回请假',()=>{
  for(const a of fixture().state().slots){
    const {state,post}=fixture()
    state()
    const b=post('shifts/'+a.id+'/leave',{day:a.day})
    assert.notEqual(a.employeeId,b.employeeId)
    prove(state())
    post('schedule',{day:a.day,scope:'week'})
    prove(state())
    assert.notEqual(state().slots.find(v=>v.id===a.id).employeeId,a.employeeId)
  }
})
test('无人替补时留空，绝不违反约束',()=>{
  const {state,post}=fixture(),s=state().slots[0]
  let v=s
  for(let k=0;k<20&&v.employeeId;k++)v=post('shifts/'+s.id+'/leave',{day:s.day})
  assert.equal(v.employeeId,null)
  assert.deepEqual(state().stats,{conflicts:0,vacant:1,total:63})
})
test('七天三岗逐个加班、减班，拒绝重叠、逆序、越界或无法匹配的加班',()=>{
  for(const day of fixture().state().days)for(let robot=0;robot<3;robot++){
    const {call,post,state}=fixture()
    const b={day,robot,start:480,end:540}
    const s=post('shifts',b)
    prove(state())
    assert.throws(()=>post('shifts',b),status(409))
    call('DELETE','/api/shifts/'+s.id,{day})
    assert.equal(state().slots.length,63)
    for(const start of [479,540,550,480.5,null])assert.throws(()=>post('shifts',{...b,start}),status(422))
    assert.throws(()=>post('shifts',{...b,end:661}),status(422))
    for(const t of state().slots.filter(t=>t.robot===robot&&t.day===day&&t.start<=780)) call('DELETE','/api/shifts/'+t.id,{day})
    assert.throws(()=>post('shifts',{...b,start:660,end:840}),status(409))
  }
})
test('人为注入同岗冲突、疲劳、越窗均会被检测',()=>{
  const db=seed(base),slots=ensure(db,'2026-12-18'),s=slots[0],e=db.employees[s.employeeId-1]
  assert.ok(audit(db,[...slots,{...s}]).conflicts>0)
  assert.equal(fits(e,s,[{...s,start:s.end+59,end:s.end+90}]),false)
  assert.equal(fits(e,s,[{...s,start:s.end+60,end:s.end+90}]),true)
  assert.equal(fits(e,s,[{...s,start:s.end+60,end:s.end+241}]),false)
  assert.equal(fits(e,{...s,start:300},slots.slice(1)),false)
})
test('三门培训逐课打卡，错题、未培训、伪造上岗、重复签到、已签到调班均被拒绝',()=>{
  const {post,state}=fixture()
  const b={employeeId:19,practice:true}
  for(let i=0;i<3;i++){
    assert.throws(()=>post('sessions',b),status(409))
    const data={employeeId:19,courseId:i}
    assert.throws(()=>post('training',{...data,answer:lessons[i][4]}),status(422))
    post('training',{...data,answer:lessons[i][3]})
  }
  assert.equal(post('sessions',b).startedAt,base)
  assert.throws(()=>post('sessions',b),status(409))
  const s=state().slots.find(t=>t.day===state().today&&t.start===540)
  assert.throws(()=>post('sessions',{employeeId:19,shiftId:s.id}),status(409))
  assert.throws(()=>post('sessions',{employeeId:s.employeeId,shiftId:s.id,startedAt:0}),status(422))
  post('sessions',{employeeId:s.employeeId,shiftId:s.id})
  assert.throws(()=>post('shifts/'+s.id+'/leave',{day:s.day}),status(409))
  post('schedule',{day:s.day,scope:'day'})
  assert.equal(state().slots.find(t=>t.id===s.id).employeeId,s.employeeId)
})
test('正式上岗逐毫秒结算，暂停不计、时钟回退和重复签退被拦截',()=>{
  const {post,state,set}=fixture(),s=state().slots.find(t=>t.day==='2026-12-18'&&t.start===540)
  const b={employeeId:s.employeeId,shiftId:s.id}
  set(-1)
  assert.throws(()=>post('sessions',b),status(409))
  set(0)
  const t=post('sessions',b),act=op=>post('sessions/'+t.id+'/'+op)
  set(-1)
  assert.throws(()=>act('finish'),status(409))
  set(61555)
  act('pause')
  assert.throws(()=>act('pause'),status(409))
  set(78111)
  act('resume')
  assert.throws(()=>act('resume'),status(409))
  set(138111)
  const bill=act('finish')
  assert.equal(bill.effectiveMs,121555)
  assert.equal(bill.points,2.03)
  assert.deepEqual(bill.segments,[[base,base+61555],[base+78111,base+138111]])
  assert.throws(()=>act('finish'),status(409))
  assert.throws(()=>post('sessions',b),status(409))
  assert.equal(state().sessions.length,1)
  assert.throws(()=>duration({...bill,segments:[[base,base-1]]},base),status(409))
  assert.throws(()=>duration(bill,bill.limit+1),status(409))
})
test('迟到按实计时，跨班强制封顶，暂停状态到期仅结算已工作部分',()=>{
  for(const paused of [true,false]){
    const {state,post,set}=fixture(),s=state().slots.find(t=>t.day==='2026-12-18'&&t.start===540)
    set(60000)
    const t=post('sessions',{employeeId:s.employeeId,shiftId:s.id})
    set(80000)
    if(paused)post('sessions/'+t.id+'/pause')
    set(20000000)
    assert.throws(()=>post('sessions/'+t.id+'/finish'),status(409))
    const bill=state().sessions[0]
    assert.equal(bill.effectiveMs,paused?20000:10740000)
    assert.equal(bill.endedAt,base+10800000)
    assert.equal(bill.automatic,true)
  }
})
test('本地存储重启恢复计时与台账',()=>{
  const dir=mkdtempSync('./tests/.state-')
  try{
    const t=persistent(dir,()=>base)('POST','/api/sessions',{employeeId:1,practice:true})
    persistent(dir,()=>base+60000)('POST','/api/sessions/'+t.id+'/finish')
    const record=persistent(dir,()=>base+70000)('GET','/api/state').sessions[0]
    assert.equal(record.points,1)
    assert.equal(record.shiftId,null)
  }finally{rmSync(dir,{recursive:true})}
})

async function http(method,url,body,origin){
  const req=Readable.from(body?[JSON.stringify(body)]:[])
  Object.assign(req,{method,url,headers:{'content-type':'application/json',host:'localhost',origin}})
  const res={statusCode:200,setHeader(){},end(v){this.text=String(v)}}
  await endpoint(req,res)
  return res
}
const endpoint=handler(createService({clock:()=>base}))
test('真实 HTTP 处理器返回首页、全部静态资源、健康状态与准入错误，拒绝跨站写入',async()=>{
  for(const url of ['/','/style.css','/app.mjs','/access.mjs','/commands.mjs','/billing.mjs','/demo-autoplay.css','/demo-autoplay.js','/cup.svg','/cafe.svg','/api/health','/api/state']){
    const res=await http('GET',url)
    assert.equal(res.statusCode,200)
    assert.ok(res.text.length)
    if(url==='/')assert.match(res.text,/远程上岗排班/)
  }
  const resolution=await http('POST','/api/command',{text:'把周六早班空位补齐'})
  assert.equal(JSON.parse(resolution.text).op,'fill')
  assert.equal((await http('POST','/api/sessions',{employeeId:19,practice:true})).statusCode,409)
  assert.equal((await http('GET','/data/cafe.json')).statusCode,404)
  assert.equal((await http('PUT','/api/announcement',{text:'请按时休息'},'http://other')).statusCode,403)
})
test('新增和编辑三类文案拦截隐私、贬损、标签或怜悯表达，拒绝新建真实身份',async()=>{
  for(const [path,good] of [['employees/1/note','偏好静默操作'],['announcement','请按时休息'],['lessons/0','请先检查设备']]){
    for(const pass of [1,2]){
      for(const text of ['\u6b8b\u5e9f','\u53ef\u601c','\u65bd\u820d','\u7d2f\u8d58','\u5f31\u8005','\u6b8b。\u200b\u5e9f', '1'.repeat(11),'0'.repeat(18),'某路某号','某某','<script>','\u6b8b疾人']){
        assert.equal((await http('PUT','/api/'+path,{text})).statusCode,422)
      }
      assert.equal((await http('PUT','/api/'+path,{text:good})).statusCode,200)
    }
  }
  for(const url of ['/api/employees','/api/employees/1','/api/employees/1/note'])
    assert.equal((await http('POST',url,{name:'某某',phone:'0'.repeat(11)})).statusCode,422)
})
test('无外部资源、无第三方依赖，界面仅使用咖啡图标与机器人插画',()=>{
  for(const path of ['public/index.html','public/style.css','public/app.mjs','public/access.mjs','public/cafe.svg','public/cup.svg','server.mjs','service.mjs','scheduling.mjs']){
    const source=readFileSync(path,'utf8')
    assert.doesNotMatch(source,/from ['"](?!node:|\.\/)|https?:\/\/(?!www.w3.org|localhost|127.0.0.1)[a-z0-9]|<video|<image\b|\.jpe?g\b/i)
    if(path.startsWith('public/'))assert.doesNotMatch(source,/\u6b8b疾人(?!同胞)|\u6b8b\u5e9f|\u65bd\u820d|\u53ef\u601c|\u7d2f\u8d58/)
  }
})
test('允许绑定回环端口时用真实 TCP 检查主页和健康状态',async t=>{
  const server=createServer(endpoint)
  try{
    await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve))
    for(const path of ['/','/api/health']){
      const r=await fetch('http://127.0.0.1:'+server.address().port+path)
      assert.equal(r.status,200)
      await r.text()
    }
  }catch(error){
    if(error.code!=='EPERM')throw error
    t.diagnostic('沙盒禁止监听，改用进程内 HTTP 处理器验证')
    for(const url of ['/','/api/health'])assert.equal((await http('GET',url)).statusCode,200)
  }finally{server.close()}
})

test('全员培训后 20 人逐一上岗，63 班完整覆盖，独立复算时段、休息和技能',()=>{
  const {state,post}=fixture()
  for(const employeeId of [19,20])for(const [courseId,lesson] of lessons.entries()){
    const b={employeeId,courseId,answer:lesson[3]}
    assert.equal(post('training',b).training[courseId],base)
  }
  post('schedule',{day:state().today,scope:'week'})
  const s=state()
  prove(s)
  assert.equal(s.slots.length,63)
  for(const e of s.employees)assert.ok(s.slots.some(v=>v.employeeId===e.id),e.name)
})

test('定向补岗只补周六早班，无人可用时解释留空，过时的人选不能被误请假',()=>{
  const {state,post}=fixture(),s=state(),day=s.days[5]
  const [a,b]=s.slots.filter(t=>t.day===day&&t.robot===0)
  for(const t of [a,b])post('shifts/'+t.id+'/leave',{day,employeeId:t.employeeId,autoFill:false})
  const before=state()
  const result=post('fill',{day,period:0})
  assert.equal(result.filled,1)
  assert.equal(result.remaining,0)
  assert.match(result.reasons[0],/培训.*技能.*休息/)
  assert.deepEqual(state().slots.filter(t=>t.id!==a.id),before.slots.filter(t=>t.id!==a.id))
  assert.throws(()=>post('shifts/'+a.id+'/leave',{day,employeeId:a.employeeId}),status(409))
  assert.equal(post('fill',{day,period:0}).filled,0)
  assert.equal(post('fill',{day,period:1}).filled,1)
  prove(state())
  for(let i=0;i<20;i++)if(!post('shifts/'+a.id+'/leave',{day}).employeeId)break
  const empty=post('fill',{day,period:0})
  assert.equal(empty.remaining,1)
  assert.match(empty.reasons[0],/保留空位/)
  assert.equal(state().stats.conflicts,0)
  assert.throws(()=>post('fill',{day,period:-1}),status(422))
})

test('CSV 逐笔核对正式、模拟金额与毫秒，暂停剔除，整笔只舍入一次',async()=>{
  const {call,post,state,set}=fixture()
  const s=state().slots.find(t=>t.day==='2026-12-18'&&t.start===540)
  const real=post('sessions',{employeeId:s.employeeId,shiftId:s.id})
  const practice=post('sessions',{employeeId:19-s.employeeId,practice:true})
  const op=(t,action)=>post('sessions/'+t.id+'/'+action)
  set(299)
  op(real,'pause')
  assert.equal(op(practice,'finish').amountCents,0)
  set(60000)
  op(real,'resume')
  assert.ok(!call('GET','/api/settlement.csv').includes('"正式"'))
  set(120001)
  const bill=op(real,'finish')
  assert.equal(bill.effectiveMs,60300)
  assert.equal(bill.amountCents,101)
  const csv=call('GET','/api/settlement.csv')
  assert.equal(csv.charCodeAt(0),0xfeff)
  const rows=csv.slice(1).trimEnd().split('\r\n')
  assert.equal(rows.length,3)
  assert.match(rows[1],/"60300","00:01:00","60.00","1.01","","主动"/)
  assert.match(rows[2],/"299","00:00:00","60.00","","0.00","主动"/)
  const headers={}
  const req=Object.assign(Readable.from([]),{method:'GET',url:'/api/settlement.csv',headers:{host:'localhost'}})
  await handler(call)(req,{setHeader(k,v){headers[k]=v},end(data){assert.equal(data,csv)}})
  assert.match(headers['Content-Disposition'],/attachment.*csv/)
  assert.match(headers['Content-Type'],/text\/csv/)
})

test('交付文案统一尊称，扫描页面、演示、服务、说明及虚拟档案',async()=>{
  const {readdirSync}=await import('node:fs')
  const banned=/\u6b8b疾人(?!同胞)|\u6b8b障|\u6b8b友|\u6b8b废|\u53ef怜|\u65bd舍|\u7d2f赘|\u5f31者|\u7626弱/
  for(const path of [...readdirSync('public').map(v=>'public/'+v),'一页说明.md','server.mjs','assistant.mjs','service.mjs','scheduling.mjs']){
    const source=readFileSync(path,'utf8')
    assert.doesNotMatch(source,banned,path)
    assert.doesNotMatch(source,/\/Users\x2f|sk-[a-zA-Z0-9_-]{20,}/,path)
  }
  assert.doesNotMatch(JSON.stringify(fixture().state()),banned)
})

test('可填写具体时段、岗位和交接提前量，拦截无效时间与个人信息',async()=>{
  const examples=[
    ['announcement','明天09:30吧台递送号设备维护。午班请提前10分钟检查网络'],
    ['employees/1/note','周五14:00至16:00可替班。周一早班希望调班']
  ]
  for(const [path,text] of examples)assert.equal((await http('PUT','/api/'+path,{text})).statusCode,200)
  for(const text of ['周五16:00至14:00可替班','周五25:00可上岗','周五14:00某某可上岗','周五09:00可上岗。另附私人联系方式','周三晚班可替班'+'1'.repeat(11)])
    assert.equal((await http('PUT','/api/employees/1/note',{text})).statusCode,422)
  for(const text of ['明天09:75开始交接','请提前99分钟登录','午班请提前10分钟检查网络。<script>'])
    assert.equal((await http('PUT','/api/announcement',{text})).statusCode,422)
})
