import { SqlState } from '../sqlite-store.mjs';
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,readFileSync,writeFileSync,existsSync,readdirSync} from 'node:fs'
import {join} from 'node:path'
import {Duplex} from 'node:stream'
import {once} from 'node:events'
import {createHash,createECDH,randomBytes,hkdfSync,createDecipheriv} from 'node:crypto'
import {createApp,route} from '../server.mjs'
import {parseTask,students,comments,meals,notes} from '../campus.mjs'
import {fresh,transition,closeOut,stats} from '../order.mjs'
import {validate,digest,report,auditChain,schema} from '../protocol.mjs'

const text='帮我从北苑一食堂带份黑椒牛柳饭到桂园4栋，12:15前，愿付8积分互助感谢'

// 把真实 HTTP/1.1 字节送进 Node 的解析器，不占用端口；可并发调用。
async function request(app,path,{method,body,headers={}}={}){
  const raw=body===undefined?'':JSON.stringify(body)
  const chunks=[]
  const socket=new Duplex({read(){},write(chunk,enc,cb){chunks.push(chunk);cb()}})
  app.emit('connection',socket)
  const finished=once(socket,'finish')
  const head={'Host':'127.0.0.1:8811','Connection':'close','Content-Type':'application/json','Content-Length':Buffer.byteLength(raw),...headers}
  socket.push(Buffer.from([(method||(body===undefined?'GET':'POST'))+' '+path+' HTTP/1.1',...Object.entries(head).map(([k,v])=>k+': '+v),'',raw].join('\r\n')))
  await finished
  const response=Buffer.concat(chunks).toString()
  socket.destroy()
  const [top,...parts]=response.split('\r\n\r\n')
  let content=parts.join('\r\n\r\n')
  if(/transfer-encoding: chunked/i.test(top))content=content.slice(content.indexOf('\r\n')+2,-7)
  const hdr=Object.fromEntries(top.split('\r\n').slice(1).map(l=>[l.slice(0,l.indexOf(':')).toLowerCase(),l.slice(l.indexOf(':')+1).trim()]))
  return {status:Number(top.split(' ')[1]),headers:hdr,data:/application\/json/.test(hdr['content-type']||'')&&content?JSON.parse(content):content}
}
function sandbox(t){
  const dir=mkdtempSync(join(process.cwd(),'.test-prod-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  return dir
}
// 有状态 HTTP 客户端：自动携带最新 revision 与发单方私钥。
function client(app){
  let s,key
  const c={
    call:(path,opts)=>request(app,path,opts),
    async state(){return s=(await request(app,'/api/state',{headers:{'X-Requester-Key':key||''}})).data},
    async post(path,body,expect=200){
      const r=await request(app,path,{body:{revision:s.revision,...body},headers:{'X-Requester-Key':key||''}})
      assert.equal(r.status,expect,path+' '+JSON.stringify(body)+' → '+JSON.stringify(r.data))
      if(r.status===200){s=r.data;if(s.requesterKey)key=s.requesterKey}
      return r.data
    },
    act:(body,expect)=>c.post('/api/action',body,expect),
    both:async step=>{await c.act({action:'confirm',step,role:'requester'});return c.act({action:'confirm',step,role:'helper'})},
    get s(){return s}
  }
  return c
}
async function complete(c,{t=text,helper='p01',units=8,arrival='12:10'}={}){
  await c.state()
  await c.post('/api/parse-task',{text:t})
  await c.act({action:'dispatch'})
  await c.act({action:'accept',id:helper})
  await c.act({action:'offer',units,arrival})
  await c.both('share');await c.both('freeze')
  await c.act({action:'picked',role:'helper'});await c.act({action:'delivered',role:'helper'})
  await c.act({action:'confirm',step:'settle',role:'requester'})
  await c.act({action:'review',role:'requester',stars:5,comment:comments[0]})
  return c.act({action:'review',role:'helper',stars:4,comment:comments[1]})
}
function machine(){
  let state=fresh()
  const send=(path,body)=>state=transition(state,path,{revision:state.revision,...body})
  const act=body=>send('/api/action',body)
  const both=step=>{act({action:'confirm',step,role:'requester'});return act({action:'confirm',step,role:'helper'})}
  return {send,act,both,read:()=>state,set:v=>state=v}
}
// 把订单推进到指定阶段（取餐前各阶段）。
function reach(stage,helper='p01'){
  const d=machine()
  d.send('/api/parse-task',{text})
  if(stage==='draft')return d
  d.act({action:'dispatch'})
  if(stage==='matching')return d
  d.act({action:'accept',id:helper})
  if(stage==='negotiating')return d
  d.act({action:'offer',units:8,arrival:'12:10'})
  if(stage==='share')return d
  d.both('share')
  if(stage==='freeze')return d
  d.both('freeze')
  if(stage==='pickup')return d
  d.act({action:'picked',role:'helper'})
  if(stage==='delivery')return d
  d.act({action:'delivered',role:'helper'})
  return d
}
const allValid=s=>{for(const m of s.messages){assert.ok(validate(m));assert.equal(m.trace_id,s.trace)}}

test('带查询串、子路径反代、HEAD 访问均正常，CSP 兼容独立运行与同源展示框架',async t=>{
  const app=createApp(sandbox(t))
  for(const path of ['/?autodemo=1','/index.html?from=site','/#top','/saig26/run/11/~room/','/saig26/run/11/~room/?autodemo=1']){
    const r=await request(app,path)
    assert.equal(r.status,200,path)
    assert.match(r.data,/豚豚互助/)
    assert.match(r.headers['content-type'],/text\/html/)
  }
  for(const [path,type] of [['/style.css?v=1','text/css'],['/app.js?v=2&t=3','text/javascript'],['/saig26/run/11/~room/style.css?v=9','text/css'],['/saig26/run/11/~room/app.js','text/javascript']]){
    const r=await request(app,path)
    assert.equal(r.status,200,path)
    assert.match(r.headers['content-type'],new RegExp(type))
  }
  for(const path of ['/api/health?x=1','/saig26/run/11/~room/api/health','/api/state?cache=0','/api/campus?lang=zh','/api/schema?download=1']){
    assert.equal((await request(app,path)).status,200,path)
  }
  assert.equal((await request(app,'/saig26/run/11/~room/api/preview?x=1',{body:{text}})).data.budget,8)
  for(const path of ['/data/order.json','/data/order.json?x=1','/data/history.json','/server.mjs','/../campus.mjs','/api/unknown'])
    assert.equal((await request(app,path)).status,404,path)
  const head=await request(app,'/?ping=1',{method:'HEAD'})
  assert.equal(head.status,200)
  assert.equal(head.data,'')
  const csp=(await request(app,'/')).headers['content-security-policy']
  assert.match(csp,/frame-ancestors 'self'/)
  assert.match(csp,/style-src 'self' 'unsafe-inline'/)
  assert.doesNotMatch(csp,/frame-ancestors 'none'/)
  const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8')
  assert.doesNotMatch(html,/(?:href|src)="\/(?!\/)/,'静态资源须用相对路径以兼容子路径反代')
  assert.doesNotMatch(readFileSync(new URL('../public/app.js',import.meta.url),'utf8'),/fetch\('\/api/)
  assert.equal(route('/saig26/run/11/~room/api/state?x=1'),'/api/state')
  assert.equal(route('/x/y/','/x/y'),'/')
  assert.equal(route('/x/y','/x/y'),'/')
  assert.equal(route('/style.css?v=1#a'),'/style.css')
  assert.equal(route('/nope'),'/nope')
})

test('跨站防护兼容反向代理：同源/转发主机放行，外站 Origin 拒绝',async t=>{
  const app=createApp(sandbox(t))
  const post=headers=>request(app,'/api/preview',{body:{text},headers})
  assert.equal((await post({Origin:'https://evil.example'})).status,400)
  assert.equal((await post({Origin:'null'})).status,400)
  assert.equal((await post({Origin:'http://127.0.0.1:8811'})).status,200)
  assert.equal((await post({Origin:'https://contest.example','X-Forwarded-Host':'contest.example'})).status,200)
  assert.equal((await post({Origin:'https://contest.example','Sec-Fetch-Site':'same-origin'})).status,200)
  assert.equal((await post({Origin:'https://evil.example','X-Forwarded-Host':'contest.example'})).status,400)
  assert.equal((await request(app,'/api/preview',{body:{text},headers:{'Content-Type':'text/plain'}})).status,400)
})

test('口语解析：24 条真实校园说法（餐食、中文时刻、一刻、标点、填充词）',()=>{
  const cases=[
    [text,{meal:'黑椒牛柳饭',pickup:'北苑一食堂',destination:'桂园4栋',deadline:'12:15',budget:8,remarks:[]}],
    ['谁能从一食堂帮我带碗热干面到竹园五栋，十二点半前，6积分，不要葱花',{meal:'热干面',pickup:'一食堂',destination:'竹园5栋',deadline:'12:30',budget:6,remarks:['不要葱花']}],
    ['有没有同学从南苑食堂带一笼小笼包到桂园2栋楼下，一点一刻前，积分10个',{meal:'小笼包',pickup:'南苑食堂',destination:'桂园2栋',deadline:'13:15',budget:10,remarks:[]}],
    ['麻烦快一点，东苑食堂猪脚饭送桂园4栋，12点15，15积分',{meal:'猪脚饭',pickup:'东苑食堂',destination:'桂园4栋',deadline:'12:15',budget:15,remarks:[]}],
    ['晚上从西苑食堂带份煲仔饭到兰园7号楼，7点前，愿意给二十个虚拟积分，不加辣',{meal:'煲仔饭',pickup:'西苑食堂',destination:'兰园7栋',deadline:'19:00',budget:20,remarks:['不加辣']}],
    ['从三食堂带份三鲜豆皮到松园1栋，早上8点半前，5积分',{meal:'三鲜豆皮',pickup:'三食堂',destination:'松园1栋',deadline:'08:30',budget:5,remarks:[]}],
    ['求求了！北苑食堂的过桥米线 → 樱园12栋，12：40之前，12积分～',{meal:'过桥米线',pickup:'北苑食堂',destination:'樱园12栋',deadline:'12:40',budget:12,remarks:[]}],
    ['拜托帮忙捎一份酸辣粉，二食堂取，送枫园3幢，十二点三刻前，9积分，微辣',{meal:'酸辣粉',pickup:'二食堂',destination:'枫园3栋',deadline:'12:45',budget:9,remarks:['微辣']}],
    ['东苑二食堂轻食，到梅园11栋，中午一点前，7积分，不用餐具',{meal:'轻食',pickup:'东苑二食堂',destination:'梅园11栋',deadline:'13:00',budget:7,remarks:['不用餐具']}],
    ['好饿呀 有人顺路从南苑一食堂带份米线到桃园六栋吗？12点前，8积分',{meal:'米线',pickup:'南苑一食堂',destination:'桃园6栋',deadline:'12:00',budget:8,remarks:[]}],
    ['从北苑一食堂带份轻食沙拉到兰园2栋，11点50分前，愿付十五积分，少油',{meal:'轻食沙拉',pickup:'北苑一食堂',destination:'兰园2栋',deadline:'11:50',budget:15,remarks:['少油']}],
    ['今天中午帮我从一食堂带份鸭血粉丝汤到竹园8栋，12点钟前，10积分，汤分开装',{meal:'鸭血粉丝汤',pickup:'一食堂',destination:'竹园8栋',deadline:'12:00',budget:10,remarks:['汤分开装']}],
    ['下午五点半前，西苑食堂的腊味煲仔饭送到松园9栋，三十积分，大份，加蛋',{meal:'腊味煲仔饭',pickup:'西苑食堂',destination:'松园9栋',deadline:'17:30',budget:30,remarks:['加蛋','大份']}],
    ['帮我带个饭，要热干面，三食堂，桂园10栋，12:05前，4积分',{meal:'热干面',pickup:'三食堂',destination:'桂园10栋',deadline:'12:05',budget:4,remarks:[]}],
    ['帮带份饭，二食堂到梅园1栋，12点前，3积分',{meal:'饭',pickup:'二食堂',destination:'梅园1栋',deadline:'12:00',budget:3,remarks:[]}],
    ['东苑食堂两份小笼汤包，送樱园5栋，12点10分前，20积分',{meal:'小笼汤包',pickup:'东苑食堂',destination:'樱园5栋',deadline:'12:10',budget:20,remarks:['两份']}],
    ['傍晚6点前从南苑食堂带份煎饺到枫园4栋，6积分，不要香菜，带餐具',{meal:'煎饺',pickup:'南苑食堂',destination:'枫园4栋',deadline:'18:00',budget:6,remarks:['不要香菜','带餐具']}],
    ['北苑一食堂的卤肉饭，桃园2栋，12.5前不行就12:30前，五积分',null],
    ['一食堂带份面窝和蛋酒到桂园4栋，8点前，5积分',null],
    ['从一食堂带份皮蛋瘦肉粥到梅园4栋，两点前，6积分，少盐',{meal:'皮蛋瘦肉粥',pickup:'一食堂',destination:'梅园4栋',deadline:'14:00',budget:6,remarks:['少盐']}],
    ['从二食堂带份肉夹馍到竹园2栋，12点15分，五十积分',{meal:'肉夹馍',pickup:'二食堂',destination:'竹园2栋',deadline:'12:15',budget:50,remarks:[]}],
    ['从东苑二食堂带份麻辣烫到松园3栋，晚上八点前，8积分，不加辣，不要香菜，多加米饭',{meal:'麻辣烫',pickup:'东苑二食堂',destination:'松园3栋',deadline:'20:00',budget:8,remarks:['不要香菜','不加辣','多加米饭'].sort((a,b)=>notes.indexOf(a)-notes.indexOf(b))}],
    ['ｗ',null],
    ['南苑食堂猪脚饭到桂园4栋十二点半前８积分',{meal:'猪脚饭',pickup:'南苑食堂',destination:'桂园4栋',deadline:'12:30',budget:8,remarks:[]}]
  ]
  assert.ok(cases.length>=20)
  for(const [input,expected] of cases){
    if(expected) assert.deepEqual(parseTask(input),expected,input)
    else assert.throws(()=>parseTask(input),undefined,input)
  }
  for(const meal of ['热干面','豆皮','小笼包','米线','猪脚饭','煲仔饭','酸辣粉','轻食']){
    assert.ok(meals.includes(meal),meal)
    assert.equal(parseTask(`从一食堂带份${meal}到桂园4栋，12:15前，8积分`).meal,meal)
  }
})

test('缺失项精确引导，HTTP 预览返回 missing 字段',async t=>{
  const missingOf=input=>{try{parseTask(input)}catch(e){return [e.missing??[],e.message]}assert.fail('应当报错 '+input)}
  assert.deepEqual(missingOf('帮我带个饭')[0],['pickup','destination','deadline','budget'])
  assert.deepEqual(missingOf('从一食堂带份热干面到桂园4栋，12点前')[0],['budget'])
  assert.deepEqual(missingOf('从一食堂带份热干面，8积分，12点前')[0],['destination'])
  assert.deepEqual(missingOf('一食堂到桂园4栋，8积分，12点前')[0],['meal'])
  const [keys,message]=missingOf('一食堂带份热干面到桂园4栋，8积分')
  assert.deepEqual(keys,['deadline'])
  assert.match(message,/还差 1 项：送达时间/)
  assert.match(missingOf('从一食堂带份热干面和豆皮到桂园4栋，12点前，8积分')[1],/一次只带一种餐食/)
  assert.match(missingOf('从一食堂带份热干面到桂园4栋，明天12点前，8积分')[1],/当天/)
  const app=createApp(sandbox(t))
  const r=await request(app,'/api/preview',{body:{text:'从一食堂带份豆皮到桂园4栋'}})
  assert.equal(r.status,400)
  assert.deepEqual(r.data.missing,['deadline','budget'])
  assert.match(r.data.error,/送达时间.*互助积分/)
})

test('红线边界：身份/联系方式/房号/真实支付/积分越界全部拦截，前置于缺失提示',()=>{
  const bad=['学号','姓名','我叫','手机','电话','联系我','宿舍号','寝室','房间','房号','门牌','室友','身份证','班级','辅导员','303室','5号房','12345','一三八零零零零','A座','QQ','@','<b>',
    '微信','支付宝','现金','转账','扫码','银行卡','付款码','支付','红包','人民币','8元','5块','￥8','$8','跑腿钱','PayPal','alipay']
  for(const extra of bad){
    assert.throws(()=>parseTask(text+extra),undefined,extra)
    assert.throws(()=>parseTask('帮我带个饭'+extra),e=>!e.missing,'红线优先于缺失提示 '+extra)
  }
  for(const v of ['0','零','51','五十一','100','９９','-1','1.5']) assert.throws(()=>parseTask(text.replace('8积分',v+'积分')),undefined,v)
  for(const v of ['1','一','50','五十','２０']) assert.ok(parseTask(text.replace('8积分',v+'积分')).budget>=1)
  for(const time of ['25:00','12:60','24点','晚上12点']) assert.throws(()=>parseTask(text.replace('12:15',time)),undefined,time)
  assert.throws(()=>parseTask(text.replace('4栋','13栋')))
  assert.throws(()=>parseTask('x'.repeat(141)))
  assert.throws(()=>parseTask('   '))
  assert.throws(()=>parseTask(text+'，不辣，少油，加蛋，带餐具'),/最多三项备注/)
})

test('接单方取餐前放弃：退回冻结、撤销位置、重派其余通过者，协议合规且可继续完成',()=>{
  const d=reach('pickup')
  let s=d.read()
  assert.deepEqual(s.wallet,{available:92,frozen:8,received:0})
  assert.ok(s.route)
  assert.throws(()=>d.act({action:'withdraw',role:'requester'}))
  assert.throws(()=>d.act({action:'withdraw',role:'helper',extra:1}))
  const before=s.messages.length
  s=d.act({action:'withdraw',role:'helper'})
  assert.equal(s.stage,'matching')
  assert.deepEqual(s.wallet,{available:100,frozen:0,received:0})
  assert.equal(s.route,null);assert.equal(s.offer,null);assert.equal(s.helper,null)
  const added=s.messages.slice(before)
  assert.deepEqual(added.slice(0,2).map(m=>[m.msg_type,m.from_agent,m.payload.decision??m.payload.status]),[['OwnerConsentRequest','p01','withdraw'],['StatusSync','home','unfrozen']])
  const asked=added.filter(m=>m.payload.decision==='ask').map(m=>m.to_agent)
  assert.deepEqual(asked,s.matches.filter(m=>m.pass&&!m.declined).map(m=>m.id))
  assert.ok(!asked.includes('p01'))
  assert.ok(s.matches.find(m=>m.id==='p01').withdrawn)
  assert.throws(()=>d.act({action:'accept',id:'p01'}),/尚未回复/)
  allValid(s)
  d.act({action:'accept',id:'p02'})
  d.act({action:'offer',units:7,arrival:'12:12'})
  d.both('share');d.both('freeze')
  d.act({action:'picked',role:'helper'});d.act({action:'delivered',role:'helper'})
  s=d.act({action:'confirm',step:'settle',role:'requester'})
  assert.deepEqual(s.wallet,{available:93,frozen:0,received:7})
  assert.equal(s.route.destination,'桂园4栋')
  allValid(s)
})

test('发单方换人重派与撤单：每个取餐前阶段都有出口，绝不卡在中间态',()=>{
  for(const stage of ['negotiating','share','freeze','pickup']){
    const d=reach(stage)
    assert.throws(()=>d.act({action:'rematch',role:'helper'}))
    const s=d.act({action:'rematch',role:'requester'})
    assert.equal(s.stage,'matching',stage)
    assert.equal(s.wallet.available,100)
    assert.equal(s.wallet.frozen,0)
    assert.ok(s.messages.some(m=>m.payload.decision==='release'&&m.to_agent==='p01'))
    allValid(s)
  }
  for(const stage of ['matching','negotiating','share','freeze','pickup']){
    const d=reach(stage)
    assert.throws(()=>d.act({action:'cancel',role:'helper'}))
    const s=d.act({action:'cancel',role:'requester'})
    assert.equal(s.stage,'cancelled',stage)
    assert.deepEqual(s.wallet,{available:100,frozen:0,received:0})
    assert.deepEqual(s.cancel,{by:'requester',from:stage})
    const cancelled=s.messages.filter(m=>m.payload.status==='cancelled')
    assert.ok(cancelled.length>=1)
    if(stage==='matching') assert.equal(cancelled.length,s.matches.filter(m=>m.pass).length)
    allValid(s)
    for(const action of ['accept','offer','confirm','picked','withdraw','rematch','cancel'])assert.throws(()=>d.act({action,role:'requester'}))
    assert.equal(d.send('/api/reset',{}).stage,'idle')
  }
  for(const stage of ['draft','delivery','settle']){
    const d=reach(stage)
    for(const [action,role] of [['cancel','requester'],['withdraw','helper'],['rematch','requester']])
      assert.throws(()=>d.act({action,role}),undefined,stage+action)
  }
  // 所有候选都婉拒后仍可撤单或修改需求。
  const d=reach('matching')
  for(const m of d.read().matches.filter(x=>x.pass)) d.act({action:'decline',id:m.id})
  assert.equal(d.read().matches.filter(m=>m.pass&&!m.declined).length,0)
  assert.equal(d.act({action:'cancel',role:'requester'}).stage,'cancelled')
  // 重派后若无人可接，仍停在可操作的 matching。
  const lone=reach('matching')
  for(const m of lone.read().matches.filter(x=>x.pass&&x.id!=='p01')) lone.act({action:'decline',id:m.id})
  lone.act({action:'accept',id:'p01'})
  const s=lone.act({action:'withdraw',role:'helper'})
  assert.equal(s.stage,'matching')
  assert.equal(s.matches.filter(m=>m.pass&&!m.declined).length,0)
  assert.equal(lone.act({action:'cancel',role:'requester'}).stage,'cancelled')
})

test('重置收尾：进行中撤单归档并退回积分，已结算未互评按完成归档',()=>{
  for(const stage of ['matching','pickup','delivery','settle']){
    const r=closeOut(reach(stage).read(),'重置演示时撤销')
    assert.equal(r.status,'cancelled',stage)
    assert.equal(r.reason,'重置演示时撤销')
    assert.equal(r.cancelledFrom,stage)
    for(const m of r.messages) assert.ok(validate(m))
    if(['pickup','delivery','settle'].includes(stage)) assert.ok(r.messages.some(m=>m.payload.status==='unfrozen'))
  }
  const d=reach('settle');d.act({action:'confirm',step:'settle',role:'requester'})
  assert.equal(closeOut(d.read()).status,'completed')
  assert.equal(closeOut(fresh()),null)
  assert.equal(closeOut(reach('draft').read()),null)
})

test('主人规则在线调整：实时重算初筛，补问新通过者、关闭不再符合者，非法值拒绝',()=>{
  const d=reach('matching')
  let s=d.read()
  assert.deepEqual(s.matches.find(m=>m.id==='p05').reasons,['低于积分预设'])
  assert.deepEqual(s.matches.find(m=>m.id==='p04').reasons,['超出顺路距离'])
  assert.throws(()=>d.act({action:'accept',id:'p05'}))
  let before=s.messages.length
  s=d.send('/api/student-rule',{id:'p05',maxMeters:700,min:8,heavy:false})
  let added=s.messages.slice(before)
  assert.deepEqual(added.map(m=>[m.msg_type,m.from_agent,m.to_agent]),[['RuleFilterResult','p05','home'],['OwnerConsentRequest','home','p05']])
  assert.equal(added[1].payload.decision,'ask')
  assert.ok(s.matches.find(m=>m.id==='p05').pass)
  before=s.messages.length
  s=d.send('/api/student-rule',{id:'p02',maxMeters:800,min:10,heavy:false})
  added=s.messages.slice(before)
  assert.deepEqual(added.map(m=>m.payload.decision??m.payload.reasons),[['低于积分预设'],'closed'])
  assert.throws(()=>d.act({action:'accept',id:'p02'}))
  s=d.send('/api/student-rule',{id:'p04',maxMeters:1000,min:8,heavy:false})
  assert.ok(s.matches.find(m=>m.id==='p04').pass)
  // 未变化的结果不重复发消息
  before=s.messages.length
  s=d.send('/api/student-rule',{id:'p04',maxMeters:1200,min:8,heavy:false})
  assert.equal(s.messages.length,before)
  for(const bad of [{id:'p99',maxMeters:500,min:1,heavy:false},{id:'p01',maxMeters:50,min:1,heavy:false},{id:'p01',maxMeters:500,min:0,heavy:false},
    {id:'p01',maxMeters:500,min:51,heavy:false},{id:'p01',maxMeters:500.5,min:1,heavy:false},{id:'p01',maxMeters:500,min:1,heavy:'yes'},{id:'p01',maxMeters:500,min:1},{id:'p01',maxMeters:500,min:1,heavy:false,phone:'0'}])
    assert.throws(()=>d.send('/api/student-rule',bad),undefined,JSON.stringify(bad))
  // 新通过者可接单，并以最新规则作为协商下限
  s=d.act({action:'accept',id:'p05'})
  assert.throws(()=>d.act({action:'offer',units:7,arrival:'12:10'}))
  d.act({action:'offer',units:8,arrival:'12:10'})
  // 进行中改规则：已接单者不受影响，其余同学静默重算
  s=d.send('/api/student-rule',{id:'p05',maxMeters:100,min:30,heavy:false})
  assert.equal(s.helper,'p05');assert.equal(s.stage,'share')
  assert.ok(s.matches.find(m=>m.id==='p05').pass)
  allValid(s)
  // 规则跨单保留
  const next=d.send('/api/reset',{})
  assert.deepEqual(next.rules.p05,{maxMeters:100,min:30,heavy:false})
  assert.deepEqual(next.rules.p01,students[0].rules)
})

test('HTTP 规则接口 + 历史归档、统计、过滤、重启恢复与显式清空（含备份）',async t=>{
  const dir=sandbox(t)
  let app=createApp(dir)
  let c=client(app)
  await c.state()
  assert.deepEqual((await c.call('/api/history')).data,{stats:{total:0,completed:0,cancelled:0,fulfillmentRate:0,totalUnits:0,averageStars:null},records:[]})
  await c.post('/api/student-rule',{id:'p05',maxMeters:700,min:8,heavy:false})
  const done=await complete(c,{helper:'p05'})
  assert.equal(done.stage,'done')
  // 第二单：撤单
  await c.post('/api/reset',{})
  await c.post('/api/parse-task',{text:'从一食堂带份热干面到竹园5栋，12点半前，6积分'})
  await c.act({action:'dispatch'})
  await c.act({action:'cancel',role:'requester'})
  // 第三单：进行中直接重置，不静默丢失
  await c.post('/api/reset',{})
  await c.post('/api/parse-task',{text})
  await c.act({action:'dispatch'})
  await c.act({action:'accept',id:'p01'})
  await c.act({action:'offer',units:8,arrival:'12:10'})
  await c.both('share');await c.both('freeze')
  await c.post('/api/reset',{})
  // 草稿重置不入档
  await c.post('/api/parse-task',{text})
  await c.post('/api/reset',{})
  let h=(await c.call('/api/history?ts=1')).data
  assert.deepEqual(h.stats,{total:3,completed:1,cancelled:2,fulfillmentRate:33.3,totalUnits:8,averageStars:4.5})
  assert.deepEqual(h.records.map(r=>[r.status,r.reason]),[['cancelled','重置演示时撤销'],['cancelled','发单方撤单'],['completed',null]])
  assert.equal(h.records[2].helper,'p05')
  assert.deepEqual(h.records[2].stars,{requester:5,helper:4})
  assert.equal(h.records[0].cancelledFrom,'pickup')
  for(const r of h.records){assert.equal(r.messages,undefined);assert.match(r.chainHead,/^sha256:[0-9a-f]{64}$/)}
  assert.doesNotMatch(JSON.stringify(h),/桂园|北苑|竹园|一食堂|长椅|雨棚/)
  assert.deepEqual((await c.call('/api/history?status=completed')).data.records.map(r=>r.status),['completed'])
  assert.equal((await c.call('/api/history?status=paid')).status,400)
  // 重启恢复：历史与规则都在
  app=createApp(dir);c=client(app)
  await c.state()
  assert.equal(c.s.rules.p05.min,8)
  assert.deepEqual((await c.call('/api/history')).data.stats,h.stats)
  assert.equal((await c.call('/api/health')).data.archived,3)
  // 显式清空历史：需 clearHistory:true，服务端留备份
  await c.post('/api/reset',{clearHistory:'yes'},400)
  await c.post('/api/reset',{clearHistory:true})
  assert.equal((await c.call('/api/history')).data.stats.total,0)
  assert.equal(new SqlState(join(dir,'history.bak.json')).read().records.length,3)
})

test('损坏的落盘文件自动隔离留档，服务照常启动；终态未归档时启动补记',async t=>{
  const dir=sandbox(t)
  writeFileSync(join(dir,'order.json'),'{broken')
  writeFileSync(join(dir,'history.json'),'[]oops')
  const app=createApp(dir)
  const health=(await request(app,'/api/health')).data
  assert.equal(health.ok,true)
  assert.equal(health.recovered.length,2)
  assert.equal((await request(app,'/api/state')).data.stage,'idle')
  assert.equal(readdirSync(dir).filter(f=>f.includes('.corrupt-')).length,2)
  // 篡改消息签名也视为损坏
  const d=reach('matching');const s=d.read()
  s.messages[0].payload.budget=9
  writeFileSync(join(dir,'order.json'),JSON.stringify(s))
  assert.equal((await request(createApp(dir),'/api/state')).data.stage,'idle')
  // 终态落盘但历史缺失（写盘间崩溃）→ 启动时补记
  const dir2=sandbox(t)
  const c=reach('matching');c.act({action:'cancel',role:'requester'})
  writeFileSync(join(dir2,'order.json'),JSON.stringify(c.read()))
  const r=(await request(createApp(dir2),'/api/history')).data
  assert.equal(r.stats.cancelled,1)
  // v1.0 旧状态文件（无 rules/cancel 字段）可直接迁移
  const dir3=sandbox(t)
  const legacy=reach('matching').read()
  delete legacy.rules;delete legacy.cancel;delete legacy.opened
  for(const m of legacy.matches)delete m.withdrawn
  writeFileSync(join(dir3,'order.json'),JSON.stringify(legacy))
  const st=(await request(createApp(dir3),'/api/state')).data
  assert.equal(st.stage,'matching')
  assert.equal(Object.keys(st.rules).length,72)
})

test('A2A 协议日志导出：完整消息流、逐条校验报告、审计链，可按追踪号导出历史单',async t=>{
  const dir=sandbox(t)
  const app=createApp(dir)
  const c=client(app)
  const done=await complete(c)
  const r=await c.call('/api/protocol-log.json?download=1')
  assert.equal(r.status,200)
  assert.match(r.headers['content-disposition'],/^attachment; filename="a2a-protocol-log-[0-9a-f]{8}\.json"$/)
  const log=r.data
  assert.equal(log.format,'campus-mutual-aid.protocol-log')
  assert.equal(log.trace_id,done.trace)
  assert.equal(log.source,'current')
  assert.deepEqual(log.messages,done.messages)
  assert.equal(log.report.total,done.messages.length)
  assert.equal(log.report.valid,log.report.total)
  assert.deepEqual(log.report.invalid,[])
  for(const k of ['trace_consistent','unique_message_ids','unique_nonces','chronological'])assert.equal(log.report[k],true,k)
  assert.equal(Object.keys(log.report.by_type).length,schema.oneOf.length)
  assert.equal(log.audit.length,done.messages.length)
  let head=createHash('sha256').update(done.trace).digest('hex')
  for(const m of done.messages) head=createHash('sha256').update(head+m.signature).digest('hex')
  assert.equal(log.report.chain_head,'sha256:'+head)
  assert.equal(log.audit.at(-1).chain,log.report.chain_head)
  // 历史单导出与历史链头一致
  await c.post('/api/reset',{})
  const [rec]=(await c.call('/api/history')).data.records
  const old=(await c.call('/api/protocol-log.json?trace='+rec.trace)).data
  assert.equal(old.source,'history')
  assert.equal(old.report.chain_head,rec.chainHead)
  assert.equal((await c.call('/api/protocol-log.json?trace=00000000-0000-0000-0000-000000000000')).status,400)
  // 篡改、删除、重排都会被报告或改变链头
  const tampered=structuredClone(done.messages)
  tampered[3].payload.budget=50
  const rep=report(tampered,done.trace)
  assert.equal(rep.invalid.length,1)
  assert.equal(rep.invalid[0].seq,4)
  const swapped=[done.messages[1],done.messages[0],...done.messages.slice(2)]
  assert.notEqual(auditChain(swapped,done.trace).at(-1).chain,log.report.chain_head)
  assert.notEqual(report(done.messages.slice(1),done.trace).chain_head,log.report.chain_head)
})

test('并发防重放：同一 revision 的并发请求只成功一次，旧 revision 重放与伪造均拒绝',async t=>{
  const dir=sandbox(t)
  const app=createApp(dir)
  const c=client(app)
  await c.state()
  await c.post('/api/parse-task',{text})
  const rev=c.s.revision
  const send=body=>request(app,'/api/action',{body:{revision:rev,...body}})
  const results=await Promise.all(Array.from({length:12},()=>send({action:'dispatch'})))
  assert.equal(results.filter(r=>r.status===200).length,1)
  assert.ok(results.filter(r=>r.status!==200).every(r=>r.status===400&&/页面状态已变化/.test(r.data.error)))
  const state=(await request(app,'/api/state')).data
  assert.equal(state.messages.filter(m=>m.msg_type==='TaskProposal').length,72)
  // 两位候选同时抢单，只有一位成为带饭方
  const race=await Promise.all(['p01','p02','p06'].map(id=>request(app,'/api/action',{body:{revision:state.revision,action:'accept',id}})))
  assert.equal(race.filter(r=>r.status===200).length,1)
  const after=(await request(app,'/api/state')).data
  assert.equal(after.messages.filter(m=>m.payload.decision==='accept').length,1)
  // 并发改规则同样串行化
  const rules=await Promise.all([3,4,5].map(min=>request(app,'/api/student-rule',{body:{revision:after.revision,id:'p05',maxMeters:700,min,heavy:false}})))
  assert.equal(rules.filter(r=>r.status===200).length,1)
  // 旧 revision 重放、缺 revision、重复双确认
  assert.equal((await send({action:'dispatch'})).status,400)
  assert.equal((await request(app,'/api/action',{body:{action:'cancel',role:'requester'}})).status,400)
  const cur=(await request(app,'/api/state')).data
  await request(app,'/api/action',{body:{revision:cur.revision,action:'offer',units:8,arrival:'12:10'}})
  const s2=(await request(app,'/api/state')).data
  const dup=await Promise.all([1,2].map(()=>request(app,'/api/action',{body:{revision:s2.revision,action:'confirm',step:'share',role:'requester'}})))
  assert.equal(dup.filter(r=>r.status===200).length,1)
  const final=(await request(app,'/api/state')).data
  assert.equal(final.messages.filter(m=>m.msg_type==='MutualConfirm').length,1)
  // 伪造消息（复用 nonce 但篡改载荷）无法通过校验
  const forged={...final.messages[0],payload:{...final.messages[0].payload,budget:50}}
  assert.equal((await request(app,'/api/validate',{body:forged})).status,400)
  forged.signature=digest(forged)
  assert.equal((await request(app,'/api/validate',{body:{...forged,msg_type:'Payment'}})).status,400)
  // 超长请求体
  assert.equal((await request(app,'/api/preview',{body:{text:'饭'.repeat(5000)}})).status,400)
  for(const m of final.messages)assert.ok(validate(m))
})

test('交付 Schema 与服务一致，新增枚举向后兼容且方向受约束',()=>{
  assert.deepEqual(JSON.parse(readFileSync(new URL('../A2A.schema.json',import.meta.url),'utf8')),schema)
  const d=reach('pickup')
  const s=d.act({action:'withdraw',role:'helper'})
  const w=s.messages.find(m=>m.payload.decision==='withdraw')
  const flipped={...w,from_agent:'home',to_agent:w.from_agent}
  flipped.signature=digest(flipped)
  assert.throws(()=>validate(flipped),/方向/)
  const u=s.messages.find(m=>m.payload.status==='unfrozen')
  const back={...u,from_agent:u.to_agent,to_agent:'home'}
  back.signature=digest(back)
  assert.throws(()=>validate(back),/方向/)
  assert.ok(existsSync(new URL('../A2A互助消息协议.md',import.meta.url)))
  assert.deepEqual(stats([]),{total:0,completed:0,cancelled:0,fulfillmentRate:0,totalUnits:0,averageStars:null})
})

test('发单时约定公共交接，点一次接单直接取餐，不能代发、篡改、重复冻结或提前结算',async t=>{
 const app=createApp(sandbox(t)),c=client(app)
 await c.state()
 await c.post('/api/parse-task',{text})
 const issue={action:'dispatch',handoff:'fixed'}
 const spoof=await request(app,'/api/action',{body:{revision:c.s.revision,...issue}})
 assert.equal(spoof.status,400)
 await c.act(issue)
 const rev=c.s.revision
 const take={action:'accept',id:'p01',units:8,arrival:'12:10'}
 for(const delta of [{units:7},{units:9},{arrival:'12:16'},{arrival:'08:30'},{id:'p03'},{point:'房间'}]){
   await c.act({...take,...delta},400)
   const before=await c.state()
   assert.equal(before.revision,rev)
   assert.equal(before.stage,'matching')
   assert.equal(before.wallet.frozen,0)
   assert.equal(before.route,null)
   assert.doesNotMatch(JSON.stringify(before.messages),/桂园|北苑|长椅|雨棚/)
 }
 const s=await c.act(take)
 assert.equal(s.stage,'pickup')
 assert.deepEqual(s.wallet,{available:92,frozen:8,received:0})
 assert.equal(s.route.destination,'桂园4栋')
 assert.deepEqual(s.messages.filter(m=>m.msg_type==='MutualConfirm').map(m=>[m.payload.step,m.payload.role]),[['start','requester'],['start','helper']])
 assert.deepEqual(s.messages.filter(m=>m.msg_type==='RouteShare').map(m=>m.to_agent),['p01'])
 assert.equal((await request(app,'/api/action',{body:{revision:rev,...take}})).status,400)
 await c.act(take,400)
 await c.act({action:'confirm',step:'settle',role:'helper'},400)
 await c.act({action:'offer',units:7,arrival:'12:11'},400)
 const receipt={action:'confirm',step:'settle',role:'requester'}
 const delivered={action:'delivered',role:'helper'}
 await c.act({action:'picked',role:'helper'})
 await c.act(receipt,400)
 await c.act(delivered)
 const deliveryRevision=c.s.revision
 assert.equal(c.s.stage,'settle')
 assert.deepEqual(c.s.wallet,{available:92,frozen:8,received:0})
 assert.equal((await request(app,'/api/state')).data.canReceive,false)
 assert.equal((await c.state()).canReceive,true)
 await c.act(delivered,400)
 await c.act({...receipt,role:'helper'},400)
 assert.equal((await request(app,'/api/action',{body:{revision:deliveryRevision,...receipt}})).status,400)
 await c.act(receipt)
 assert.equal(c.s.stage,'review')
 assert.deepEqual(c.s.wallet,{available:92,frozen:0,received:8})
 await c.act({...receipt,revision:deliveryRevision},400)
 await c.act(receipt,400)
 await c.state()
 assert.deepEqual(c.s.messages.slice(-3).map(m=>[m.from_agent,m.payload.status||m.payload.step]),[['p01','delivered'],['home','settle'],['home','settled']])
 assert.equal(c.s.messages.filter(m=>m.payload.status==='settled').length,1)
 allValid(c.s)
})
test('预算内按方案冻结，放弃可退回并一键换人，重启保留发单条件',async t=>{
 const dir=sandbox(t)
 let c=client(createApp(dir))
 await c.state()
 await c.post('/api/parse-task',{text})
 await c.act({action:'dispatch',handoff:'budget'})
 c=client(createApp(dir));await c.state()
 assert.equal(c.s.task.destination,undefined)
 await c.act({action:'accept',id:'p02',units:4,arrival:'12:12'},400)
 await c.act({action:'accept',id:'p02',units:5,arrival:'12:12'})
 assert.equal(c.s.wallet.frozen,5)
 await c.act({action:'withdraw',role:'helper'})
 assert.equal(c.s.route,null)
 assert.equal(c.s.wallet.available,100)
 await c.act({action:'accept',id:'p01',units:1,arrival:'12:05'})
 assert.equal(c.s.stage,'pickup')
 assert.equal(c.s.wallet.frozen,1)
 await c.act({action:'cancel',role:'requester'})
 assert.equal(c.s.wallet.available,100)
 allValid(c.s)
})

test('双手机与旁观屏分别授权，邀请一次有效，服务重启后双方只能执行本人的动作',async t=>{
 const dir=sandbox(t)
 let app=createApp(dir)
 const post=async(path,body,key='',status=200)=>{
   const r=await request(app,'/api/'+path,{body,headers:{'X-Device-Key':key}})
   assert.equal(r.status,status,path+' '+(body.action||''))
   return r.data
 }
 const read=async(key='',path='state')=>(await request(app,'/api/'+path,{headers:{'X-Device-Key':key}})).data
 const d=await post('pair',{revision:(await read()).revision})
 const k=d.deviceKey
 assert.equal(d.role,'board')
 const a=(await post('join',{ticket:d.tickets.requester})).deviceKey
 const b=(await post('join',{ticket:d.tickets.helper})).deviceKey
 await post('join',{ticket:d.tickets.helper},'',400)
 assert.equal((await read()).stage,'locked')
 assert.equal((await read(k)).joined.helper,true)
 const opts={revision:d.revision,text,handoff:'fixed',mode:'self',cloud:true,plans:[{id:'p01',units:8,arrival:'12:10'}]}
 await post('send',opts,b,400)
 await post('send',opts,k,400)
 const order=await post('send',opts,a)
 assert.equal(order.task.destination,'桂园4栋')
 const other=await read(b)
 assert.doesNotMatch(JSON.stringify(other),/北苑一食堂|桂园4栋|正门长椅|privateKey|tickets|deviceKey/)
 assert.equal(other.suggestion.id,'p01')
 const take={revision:order.revision,action:'accept',id:'p01',units:8,arrival:'12:10'}
 for(const actor of [a,k,''])await post('action',take,actor,400)
 await post('action',{...take,arrival:'12:11'},b,400)
 await post('reset',{revision:order.revision},b,400)
 await post('reset',{revision:order.revision},k,400)
 await post('action',take,b)
 app=createApp(dir)
 assert.equal((await read(b)).route.destination,'桂园4栋')
 assert.equal((await read(k)).stage,'pickup')
 assert.equal((await request(app,'/api/protocol-log.json',{headers:{'X-Device-Key':b}})).status,400)
 assert.equal((await request(app,'/api/history')).status,400)
 assert.equal((await read(a)).wallet.frozen,8)
 for(const action of ['picked','delivered']){
   const body={action,role:'helper',revision:(await read(b)).revision}
   await post('action',body,a,400)
   await post('action',body,k,400)
   await post('action',body,b)
 }
 const receipt={action:'confirm',role:'requester',step:'settle',revision:(await read(a)).revision}
 await post('action',receipt,b,400)
 await post('action',receipt,k,400)
 assert.equal((await read(a)).wallet.received,0)
 await post('action',receipt,a)
 await post('action',receipt,a,400)
 assert.equal((await read(b)).wallet.received,8)
 const revision=(await read(a)).revision
 for(const [actor,role,bad] of [[a,'requester',b],[b,'helper',a]]){
   const body={revision,action:'review',role,stars:5,comment:comments[0]}
   await post('action',body,bad,400)
   await post('action',{...body,revision:receipt.revision},actor,400)
   await post('action',body,actor)
   await post('action',body,actor,400)
 }
 assert.equal((await read(k)).stage,'done')
 assert.equal((await read(k,'protocol-log.json')).report.valid,(await read(k)).messages.length)
})
test('评委扫码演示改派后旧接单设备及旧邀请失效，新人接单不能沿用旧路线',async t=>{
 const app=createApp(sandbox(t))
 const call=(path,key,body)=>request(app,'/api/'+path,{headers:{'X-Device-Key':key},body})
 const state=async key=>(await call('state',key)).data
 const board=(await call('pair','',{revision:(await state('')).revision})).data
 const a=(await call('join','',{ticket:board.tickets.requester})).data.deviceKey
 const create=await call('send',a,{text,mode:'self',handoff:'budget',cloud:true,plans:[{id:'p01',units:51,arrival:'12:10'},{id:'p01',units:8,arrival:'12:10'}],revision:board.revision})
 assert.equal(create.data.tickets,undefined)
 const ticket=board.tickets.helper
 const b=(await call('join','',{ticket})).data.deviceKey
 const acted=await call('action',b,{revision:create.data.revision,action:'accept',id:'p01',units:8,arrival:'12:10'})
 assert.equal(acted.data.stage,'pickup')
 const rematch=(await call('action',a,{action:'rematch',role:'requester',revision:acted.data.revision})).data
 assert.equal(rematch.wallet.frozen,0)
 assert.equal((await state(b)).stage,'locked')
 assert.equal((await call('join','',{ticket})).status,400)
 const next=(await call('join','',{ticket:(await state(board.deviceKey)).tickets.helper})).data
 assert.notEqual(next.suggestion.id,'p01')
 assert.doesNotMatch(JSON.stringify(next),/北苑一食堂|桂园4栋|正门长椅/)
 const roleAttempt=await call('action',b,{action:'decline',revision:next.revision,id:next.suggestion.id})
 assert.equal(roleAttempt.status,400)
})

function campusCase(t,transport){
 const dir=sandbox(t)
 let time=Date.now()
 const boot=()=>createApp(dir,()=>time,transport)
 let app=boot()
 t.after(()=>app.emit('close'))
 async function send(path,key,body,status=200){
  const result=await request(app,'/api/live-'+path,{headers:{'X-Live-Key':key||''},body})
  assert.equal(result.status,status,path+' '+(body?.action||'')+' '+(result.data?.error||''))
  return result.data
 }
 const get=key=>send('state',key)
 const join=async role=>(await send('session','',{role})).liveKey
 const dispatch=async (key,plans=[])=>send('send',key,{text,handoff:'fixed',mode:'self',cloud:true,plans,revision:(await get(key)).revision})
 const act=async(key,body,status)=>send('action',key,{revision:(await get(key)).revision,...body},status)
 const accept=async key=>{
  const {id,units,arrival}=(await get(key)).suggestion
  return act(key,{action:'accept',id,units,arrival})
 }
 return {send,get,join,dispatch,act,accept,advance:ms=>time+=ms,restart:()=>{app.emit('close');app=boot()}}
}
test('独立手机无扫码自动派单，模型顺序有效，只有被选中者可以接单',async t=>{
 const {join,dispatch,get,act,accept,send,restart}=campusCase(t)
 const a=await join('requester'),b=await join('helper'),c=await join('helper')
 const id=(await get(c)).profile
 const o=await dispatch(a,[{id,units:8,arrival:'12:10'}])
 assert.equal(o.suggestion.id,id)
 assert.equal(o.suggestion.source,'DeepSeek')
 assert.equal(o.tickets,undefined)
 const inbox=await get(c)
 assert.equal(inbox.stage,'matching')
 assert.equal((await get(b)).stage,'idle')
 assert.doesNotMatch(JSON.stringify(inbox),/桂园4栋|北苑一食堂|正门长椅|tickets|liveKey/)
 assert.ok(!JSON.stringify(o).includes(c))
 await send('state','',undefined,400)
 const take={action:'accept',id,units:8,arrival:'12:10',revision:o.revision}
 for(const key of [a,b])await send('action',key,take,400)
 await send('session',c,{role:'requester'},400)
 assert.equal((await accept(c)).stage,'pickup')
 restart()
 assert.equal((await get(c)).route.destination,'桂园4栋')
 await act(c,{action:'picked',role:'helper'})
 await act(c,{action:'delivered',role:'helper'})
 const receipt={revision:(await get(a)).revision,action:'confirm',role:'requester',step:'settle'}
 await send('action',c,receipt,400)
 const paid=await send('action',a,receipt)
 await send('action',a,receipt,400)
 assert.equal(paid.wallet.received,8)
 for(const [role,key] of [['helper',c],['requester',a]])await send('action',key,{action:'review',role,revision:paid.revision,stars:5,comment:comments[0]})
 assert.equal((await get(c)).stage,'done')
 assert.equal((await send('history',a)).records.length,1)
 await send('history',c,undefined,400)
 const outsider=await join('requester')
 assert.equal((await send('history',outsider)).records.length,0)
 await send('protocol-log.json?trace='+o.trace,outsider,undefined,400)
})
test('先发单后上线自动补推，婉拒和取餐前换人都会重派，已冻结的积分退回',async t=>{
 const {join,dispatch,get,act,accept,send}=campusCase(t)
 const a=await join('requester')
 const order=await dispatch(a)
 assert.equal(order.suggestion,undefined)
 const b=await join('helper'),c=await join('helper')
 const first=await get(b)
 assert.equal(first.stage,'matching')
 await act(b,{action:'decline',id:first.profile})
 assert.equal((await get(b)).stage,'idle')
 assert.equal((await get(c)).stage,'matching')
 await accept(c)
 assert.equal((await get(a)).wallet.frozen,8)
 const unavailable=[await join('helper'),await join('helper'),await join('helper')]
 const d=await join('helper')
 await act(a,{action:'rematch',role:'requester'})
 assert.equal((await get(a)).wallet.frozen,0)
 assert.equal((await get(c)).stage,'idle')
 for(const key of unavailable)assert.equal((await get(key)).stage,'idle')
 assert.equal((await get(d)).stage,'matching')
 await send('action',b,{revision:first.revision,action:'accept',id:first.profile,units:8,arrival:'12:15'},400)
 await accept(d)
 await act(d,{action:'withdraw',role:'helper'})
 assert.equal((await get(a)).wallet.frozen,0)
 assert.equal((await get(a)).suggestion,undefined)
})
test('接单端离线、超时和排队过期，不冒充接单或扣分',async t=>{
 const {join,dispatch,get,advance}=campusCase(t)
 const a=await join('requester'),b=await join('helper'),c=await join('helper')
 await dispatch(a)
 assert.equal((await get(b)).stage,'matching')
 advance(25000);await get(c);advance(12000)
 assert.equal((await get(c)).stage,'matching')
 assert.equal((await get(b)).stage,'idle')
 advance(61000)
 assert.equal((await get(c)).stage,'idle')
 advance(900000)
 assert.equal((await get(a)).stage,'cancelled')
 assert.equal((await get(a)).wallet.available,100)
})
test('同一位接单人不接两份单，筛选时只向模型提供空闲候选，演示数据不混入',async t=>{
 const {join,dispatch,get,send,act}=campusCase(t)
 const a=await join('requester'),b=await join('helper'),a2=await join('requester')
 const screened=await send('screen',a,{revision:(await get(a)).revision,text,handoff:'fixed'})
 assert.equal(screened.matches.length,1)
 const order=await dispatch(a)
 const queued=await dispatch(a2)
 assert.equal((await get(b)).trace,order.trace)
 assert.equal(queued.suggestion,undefined)
 await act(a,{action:'cancel',role:'requester'})
 // 无需接单人手动重置。拒绝旧页面迟到的重置操作。
 await send('reset',b,{revision:order.revision},400)
 assert.equal((await get(b)).trace,queued.trace)
})
// 用独立的接收端密钥解开实际发送的载荷，不与浏览器推送供应商通信。
function handset(){
 const dh=createECDH('prime256v1'),ua=dh.generateKeys(),auth=randomBytes(16)
 const sub={endpoint:'https://web.push.apple.com/example-device',p256dh:ua.toString('base64url'),auth:auth.toString('base64url')}
 function decode(body){
  assert.equal(body.readUInt32BE(16),4096)
  assert.equal(body[20],65)
  const salt=body.subarray(0,16),key=body.subarray(21,86)
  const info=Buffer.concat([Buffer.from('WebPush: info\0'),ua,key])
  const ikm=hkdfSync('sha256',dh.computeSecret(key),auth,info,32)
  const cek=hkdfSync('sha256',ikm,salt,'Content-Encoding: aes128gcm\0',16)
  const iv=hkdfSync('sha256',ikm,salt,'Content-Encoding: nonce\0',12)
  const dec=createDecipheriv('aes-128-gcm',cek,iv)
  dec.setAuthTag(body.subarray(-16))
  const bytes=Buffer.concat([dec.update(body.subarray(86,-16)),dec.final()])
  assert.equal(bytes.at(-1),2)
  return JSON.parse(bytes.subarray(0,-1))
 }
 return {sub,decode}
}
test('系统通知仅限主动订阅，拒绝任意地址，签名推送不发送订单或私钥',async t=>{
 const {notifier,endpointOf}=await import('../notify.mjs')
 const {join,send,get}=campusCase(t)
 const a=await join('requester'),b=await join('helper')
 const {sub,decode}=handset(),{endpoint}=sub
 const file=sandbox(t)+'/keys'
 await send('notify',a,{subscription:sub},400)
 for(const url of ['https://example.com/something','https://web.push.apple.com.example.com/a','http://web.push.apple.com/missing']){
  assert.throws(()=>endpointOf(url))
  await send('notify',b,{subscription:{...sub,endpoint:url}},400)
 }
 const {publicKey}=await send('key',b)
 assert.equal(Buffer.from(publicKey,'base64url').length,65)
 await send('notify',b,{subscription:{...sub,auth:''}},400)
 await send('notify',b,{subscription:sub})
 assert.equal((await get(b)).notifications,true)
 assert.ok(!JSON.stringify(await get(b)).includes(endpoint))
 await send('notify',b,{subscription:null})
 assert.equal((await get(b)).notifications,false)
 const svc=notifier(file,async(url,opts)=>{
  assert.equal(url.href,endpoint)
  assert.equal(opts.headers['Content-Encoding'],'aes128gcm')
  assert.equal(opts.body.includes('invitation'),false)
  assert.deepEqual(decode(opts.body),{kind:'invitation',receipt:'opaque'})
  assert.equal(opts.redirect,'error')
  assert.match(opts.headers.Authorization,/^vapid t=.+, k=.+/)
  const [head,payload,sig]=opts.headers.Authorization.split('t=')[1].split(',')[0].split('.')
  const {createPublicKey,verify}=await import('node:crypto')
  const raw=Buffer.from(svc.publicKey(),'base64url')
  const key=createPublicKey({key:{kty:'EC',crv:'P-256',x:raw.subarray(1,33).toString('base64url'),y:raw.subarray(33).toString('base64url')},format:'jwk'})
  assert.ok(verify('sha256',Buffer.from(head+'.'+payload),{key,dsaEncoding:'ieee-p1363'},Buffer.from(sig,'base64url')))
  return {ok:true}
 })
 assert.equal(await svc.push(sub,{kind:'invitation',receipt:'opaque'}),'accepted')
 assert.equal(svc.publicKey(),notifier(file).publicKey())
})

test('模拟接收端离开网页三小时，重启后仍能解密新邀请，显示与点击回执分开',async t=>{
 const {sub,decode}=handset(),received=[]
 const {join,send,dispatch,get,advance,restart}=campusCase(t,async(url,opts)=>{
  received.push(decode(opts.body));return {ok:true}
 })
 const b=await join('helper')
 await send('test',b,{},400)
 await send('notify',b,{subscription:sub})
 assert.equal((await send('test',b,{})).testStatus,'scheduled')
 await send('test',b,{},400)
 await send('away',b,{})
 advance(14900);await get(b)
 assert.equal(received.length,0)
 advance(101);await get(b)
 assert.equal((await get(b)).testStatus,'accepted')
 const [{kind,receipt}]=received
 assert.equal(kind,'test')
 for(const event of ['shown','opened']){
  await send('receipt','',{receipt,event})
  assert.equal((await get(b)).testStatus,event)
 }
 await send('receipt','',{receipt,event:'shown'})
 assert.equal((await get(b)).testStatus,'opened')
 advance(3*3600*1000);restart()
 const a=await join('requester')
 const order=await dispatch(a)
 assert.equal(order.suggestion.id,(await get(b)).profile)
 assert.equal(received.length,2)
 assert.deepEqual(Object.keys(received[1]).sort(),['kind','receipt'])
 assert.equal(received[1].kind,'invitation')
 assert.notEqual(received[1].receipt,receipt)
 assert.equal((await get(b)).pushStatus,'accepted')
})
test('过期订阅不占用邀请，自动换人，关闭通知后后台不派单',async t=>{
 const {sub}=handset()
 const {join,send,dispatch,get,act}=campusCase(t,async()=>({ok:false,status:410}))
 const b=await join('helper'),a=await join('requester')
 await send('notify',b,{subscription:sub})
 await send('away',b,{})
 const c=await join('helper')
 await dispatch(a,[{id:(await get(b)).profile,units:8,arrival:'12:10'}])
 assert.equal((await get(b)).notifications,false)
 assert.equal((await get(b)).pushStatus,'expired')
 assert.equal((await get(c)).stage,'matching')
 await act(a,{action:'cancel',role:'requester'})
 await send('notify',c,{subscription:sub})
 await send('notify',c,{subscription:null})
 await send('away',c,{})
 assert.equal((await dispatch(await join('requester'))).suggestion,undefined)
})
test('无人接单时可主动改为模拟，模拟单不占手机、不计入实际统计，确认收餐才结算',async t=>{
 const {join,send,dispatch,get,act,advance}=campusCase(t)
 const a=await join('requester'),o=await dispatch(a,[{id:'p17',units:8,arrival:'12:10'}])
 assert.equal(o.preview.source,'DeepSeek')
 assert.equal(o.preview.id,'p17')
 assert.equal(o.ranking,undefined)
 assert.equal(o.suggestion,undefined)
 const start=await send('practice',a,{revision:o.revision})
 assert.equal(start.simulation,true)
 assert.equal(start.helper,o.preview.id)
 assert.equal(start.stage,'pickup')
 assert.equal(start.wallet.frozen,8)
 const b=await join('helper')
 assert.equal((await get(b)).stage,'idle')
 await act(a,{action:'rematch',role:'requester'},400)
 advance(5000)
 assert.equal((await get(a)).stage,'delivery')
 advance(5000)
 const ready=await get(a)
 assert.equal(ready.stage,'settle')
 assert.equal(ready.wallet.received,0)
 const done=await act(a,{action:'confirm',role:'requester',step:'settle'})
 assert.equal(done.wallet.received,8)
 assert.equal(done.wallet.frozen,0)
 const end=await act(a,{action:'review',role:'requester',stars:5,comment:comments[0]})
 assert.equal(end.stage,'done')
 const h=await send('history',a)
 assert.equal(h.stats.total,0)
 assert.equal(h.records[0].simulation,true)
 assert.equal((await get(b)).stage,'idle')
})
test('手机已收到邀请时不能切成模拟单',async t=>{
 const {join,send,dispatch,get}=campusCase(t)
 const a=await join('requester'),o=await dispatch(a),b=await join('helper')
 await send('practice',a,{revision:o.revision},400)
 await send('practice',b,{revision:(await get(b)).revision},400)
 assert.equal((await get(b)).stage,'matching')
})

test('72 份独立档案覆盖十个食堂与八个园区的早、午、晚及夜宵路线',async()=>{
 const {halls,buildings,estimate,filter}=await import('../campus.mjs')
 assert.equal(new Set(students.map(p=>p.name)).size,72)
 for(const pickup of halls)for(const destination of buildings.filter((_,i)=>i%12===0)){
  for(const deadline of ['07:00','12:15','18:00','22:30']){
   const task={pickup,destination,deadline,budget:1,heavy:true}
   const pass=students.filter(p=>!filter(p,{...task,...estimate(task,p)}).length)
   assert.ok(pass.length>=1)
  }
 }
})
test('校园接单订阅与签名密钥跨展示房版本保留，其他演示房不能读取',async t=>{
 const {sub}=handset(),root=sandbox(t)
 function room(version,name='Campus11Live2026'){
  return createApp(join(root,'rooms','11-'+version+'-'+name,'data'))
 }
 const first=room('a'.repeat(12))
 const {data:{liveKey}}=await request(first,'/api/live-session',{body:{role:'helper'}})
 const headers={'X-Live-Key':liveKey}
 const key=await request(first,'/api/live-key',{headers})
 assert.equal((await request(first,'/api/live-notify',{headers,body:{subscription:sub}})).status,200)
 const next=room('b'.repeat(12))
 assert.equal((await request(next,'/api/live-state',{headers})).data.notifications,true)
 assert.deepEqual((await request(next,'/api/live-key',{headers})).data,key.data)
 assert.equal((await request(room('b'.repeat(12),'differentPrivate'),'/api/live-state',{headers})).status,400)
})

test('清晨待派单优先分配吻合的空闲虚拟路线，保留已有接单人原来的条件',async t=>{
 const {join,get,send}=campusCase(t)
 const a=await join('requester'),b=await join('helper')
 const before=await get(b)
 const order=await send('send',a,{revision:(await get(a)).revision,text:text.replace('12:15','07:10'),handoff:'fixed',cloud:false,mode:'self',plans:[]})
 assert.ok(!order.suggestion&&order.preview)
 const c=await join('helper')
 assert.equal((await get(c)).profile,order.preview.id)
 assert.equal((await get(c)).stage,'matching')
 assert.equal((await get(b)).profile,before.profile)
 assert.equal((await get(b)).stage,'idle')
})
test('托管发送端仅凭独立凭据取加密通知，结果回写且不重复领取',async t=>{
 const {delivery}=await import('../delivery.mjs')
 const {notifier}=await import('../notify.mjs')
 const {EventEmitter}=await import('node:events')
 const dir=sandbox(t),file=join(dir,'delivery.key')
 assert.equal(delivery(file),null)
 const key=randomBytes(32).toString('hex')
 writeFileSync(file,key)
 const gateway=delivery(file)
 assert.throws(()=>gateway.poll('0'.repeat(64),{},new EventEmitter(),()=>{}))
 const take=report=>new Promise(resolve=>{
  const res=new EventEmitter()
  gateway.poll(key,report,res,(code,data)=>resolve(data))
 })
 const next=take({})
 const {sub,decode}=handset()
 sub.endpoint='https://fcm.googleapis.com/fcm/send/test'
 const svc=notifier(join(dir,'sign'),gateway.transport)
 const payload={kind:'test',receipt:'example'}
 const request=svc.push(sub,payload)
 const entry=await next
 assert.deepEqual(Object.keys(entry).sort(),['authorization','body','endpoint','id'])
 assert.deepEqual(decode(Buffer.from(entry.body,'base64')),payload)
 assert.equal(entry.endpoint,sub.endpoint)
 assert.match(entry.authorization,/^vapid t=/)
 const ack=new EventEmitter()
 let unexpected=false
 gateway.poll(key,{id:entry.id,status:201},ack,()=>unexpected=true)
 assert.equal(await request,'accepted')
 assert.equal(unexpected,false)
 ack.emit('close')
})
