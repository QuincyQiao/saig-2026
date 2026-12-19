import test from 'node:test'
import assert from 'node:assert/strict'
import {inspectField} from '../lib/field.mjs'
import {dispatchPlan} from '../lib/dispatch.mjs'
import {startServer,authed,login} from './helpers.mjs'
import {encodePNG} from '../lib/png.mjs'
import {randomUUID} from 'node:crypto'
const point={checklist:[{id:'key',label:'核实清单'}]},ok={key:true}
function pattern({bias=0,patches=[]}={}){
  const width=320,height=240,data=new Uint8Array(width*height*3)
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const i=(y*width+x)*3
    const patch=patches.find(([u,v,w,h])=>x>=u&&x<u+w&&y>=v&&y<v+h)
    const base=145+Math.floor(x/8)%4*3+Math.floor(y/10)%6+bias
    data.set(patch?[20,35,151]:[base,base+10,base+8],i)
  }
  return {width,height,data}
}
test('高全图相似度下仍框出两个局部缺口，轻微曝光偏移不过报',()=>{
  const reference=pattern({patches:[[240,20,40,40],[30,120,60,50]]})
  const current=pattern({bias:3})
  const result=inspectField(point,current,reference,ok)
  assert.equal(result.needsReview,true)
  assert.ok(result.similarity>75)
  assert.deepEqual(result.issues.map(i=>i.bbox),[[30,120,60,50],[240,20,40,40]])
  assert.match(result.issues[1].detail,/右上角/)
  assert.equal(inspectField(point,current,pattern(),ok).verdict,'pass')
  assert.match(inspectField(point,current,current,ok).issues[0].label,/重复/)
  assert.equal(inspectField(point,current,reference,{}).verdict,'missing')
  assert.ok(inspectField(point,null,null,ok).needsReview)
})
test('私人项目仅在项目内读图，局部差异进入打卡、进度和简报，复拍后清除旧告警',async t=>{
  const s=await startServer();t.after(s.close)
  const crewCode=randomUUID(),managerCode=randomUUID()
  const auth=await (await fetch(s.base+'/api/projects',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
    name:'局部差异验证',site:'室内测试场',managerCode,crewCode,requestKey:randomUUID(),
    points:[{name:'背景板',checklist:['检查背景板'],crew:'TB-01'}]
  })})).json()
  const staff=authed(s.base,auth.token)
  const worker=authed(s.base,(await login(s.base,{projectId:auth.pid,role:'crew',crew:'TB-01',accessCode:crewCode})).token)
  const root='/api/projects/'+auth.pid
  const pic=img=>'data:image/png;base64,'+encodePNG(img).toString('base64')
  const post=body=>({method:'POST',body})
  const patches=[[240,20,40,40]]
  const reference=await staff(root+'/points/A01/reference',post({image:pic(pattern({patches}))}))
  assert.ok(reference.status<300)
  const check=async(img)=>worker(root+'/checkins',post({pointId:'A01',image:pic(img),selfCheck:{item0:true}}))
  const c=await check(pattern({bias:3}))
  assert.equal(c.body.status,'mismatch')
  assert.deepEqual(c.body.checkin.result.issues[0].bbox,[240,20,40,40])
  assert.equal(c.body.summary.mismatch,1)
  const dispatch=await staff(root+'/ai-dispatch',post({}))
  assert.equal(dispatch.body.mode,'local')
  assert.match(dispatch.body.brief,/A01.*背景板/)
  assert.match(dispatch.body.brief,/右上角/)
  assert.doesNotMatch(dispatch.body.brief,/data:image|ph_/)
  const fixed=await check(pattern({patches,bias:4}))
  assert.equal(fixed.body.summary.mismatch,0)
  assert.equal(fixed.body.summary.signedOff,0)
  assert.doesNotMatch((await staff(root+'/ai-dispatch',post({}))).body.brief,/右上角/)
})
test('AI 只排序当前问题，忽略幻造点位、班组、复拍状态，安全风险保留最前',()=>{
  const rows=['A01','A02','A03','A04'].map((id,i)=>({id,crew:'TB-03',status:i===3?'done':'mismatch',openRework:i===1?{hazardLevel:'P0'}:null}))
  const {work,ranked}=dispatchPlan(rows,{priority_actions:['A04','B99','A03','A03'].map(pointId=>({pointId,crew:'另一班组',issue:'错误意见'}))})
  assert.equal(ranked,true)
  assert.deepEqual(work.map(a=>a.pointId),['A02','A03','A01'])
  assert.ok(work.every(a=>a.crew==='TB-03'&&!a.issue))
  assert.equal(dispatchPlan(rows,{priority_actions:[{pointId:'A01'}],brief:'已代签'}).ranked,false)
})
