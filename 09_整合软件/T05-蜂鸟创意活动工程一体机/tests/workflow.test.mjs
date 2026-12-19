import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import http from 'node:http'
import {fetch,listen,listenStub} from './http.mjs'
import {createAppServer} from '../server.mjs'
import {generate,fresh,bill,materialList,printItems,makeVariant,addItem} from '../src/design.js'
import {parseBrief,thinkAndJudge,readVenue} from '../lib/ai-advisor.mjs'
import {encodePNG} from '../lib/t05/png.mjs'
const image='data:image/png;base64,'+encodePNG({width:160,height:120,data:new Uint8Array(160*120*3)}).toString('base64')
const env={SAIG_AI_OFFLINE:'1'}
async function fixture(t){
  const dataDir=fs.mkdtempSync(path.join(os.tmpdir(),'workbench-'))
  let server,url
  const shutdown=async()=>{if(!server)return;server.closeAllConnections();await new Promise(ok=>server.close(ok))}
  async function restart(){
    await shutdown()
    server=createAppServer({dataDir,env}).server
    url=`${await listen(server)}/saig26/suite/T05/~test/api/`
  }
  await restart()
  t.after(async()=>{await shutdown();fs.rmSync(dataDir,{recursive:true,force:true})})
  async function api(route,body,status=200,headers={}){
    const res=await fetch(url+route,{method:body?'POST':'GET',headers:{...headers,'content-type':'application/json'},body:body?JSON.stringify(body):undefined})
    const type=res.headers.get('content-type')
    const data=type.includes('application/json')?await res.json():Buffer.from(await res.arrayBuffer())
    assert.equal(res.status,status,route+' '+res.status+' '+(data.error||''))
    return data
  }
  return {restart,api}
}

test('未复尺不生成，不用背景板、舞台、屏幕或标牌规格推测场地',async()=>{
  for(const text of ['发布会预计 36 人，背景板6×3米','展览，现场舞台 12×6米，90人','户外大屏3200x1800mm，20人','签到灯箱 12×10 米，80 位','场地12×10米，另一个场地14×9米，100人','会议室，暂定50人']){
    const r=await parseBrief({text,env})
    assert.equal(r.brief.w,null)
    assert.equal(r.brief.d,null)
    assert.equal(r.scene,null)
    assert.ok(r.missing.length)
  }
  const r=await parseBrief({text:'场地宽14.2米，进深9.1米，100人，舞台6×3米',env})
  assert.deepEqual([r.brief.w,r.brief.d,r.brief.people],[14.2,9.1,100])
  const missing=await parseBrief({text:'场地 18×10米，筹办路演',env})
  assert.equal(missing.scene,null)
  assert.equal(missing.brief.people,null)
})

test('不同输入可复算，离线绝不外送，在线接口总时限不受持续心跳延长',async t=>{
  const folder=fs.mkdtempSync(path.join(os.tmpdir(),'brief-'))
  const socket=path.join(folder,'test.sock'), hits=[]
  const stub=http.createServer(async(req,res)=>{
    const chunks=[]
    for await(const c of req)chunks.push(c)
    hits.push([req.url,JSON.parse(Buffer.concat(chunks))])
    if(req.url==='/26')return res.end(JSON.stringify({concept:'核验玻璃门净宽',note:'核验玻璃门净宽',steps:[{action:'推测场地20米'}]}))
    const timer=setInterval(()=>res.write(' '),25)
    res.on('close',()=>clearInterval(timer))
  })
  await listenStub(t,stub,socket)
  t.after(async()=>{stub.closeAllConnections();await new Promise(ok=>stub.close(ok));fs.rmSync(folder,{recursive:true,force:true})})
  const online={SAIG_AI_SOCKET:socket,SAIG_AI_TIMEOUT_MS:'12000'}
  const a=generate(fresh(0)),b=generate(fresh(2))
  const local=s=>thinkAndJudge({input:{scene:s},env:{...online,...env}})
  assert.notEqual((await local(a)).verdict_label,(await local(b)).verdict_label)
  assert.equal(hits.length,0)
  const ref={jpg:'/9j/2Q==',consent:true,w:15,d:10,people:40}
  await assert.rejects(readVenue({...ref,consent:false},online))
  assert.deepEqual((await readVenue(ref,online)).lines,['核验玻璃门净宽'])
  const start=performance.now()
  const out=await thinkAndJudge({input:{scene:{...a,photo:'private'},customer:'private'},env:online,callEnterpriseAi:()=>new Promise(()=>{})})
  assert.ok(performance.now()-start<1500)
  assert.deepEqual(hits.map(x=>x[0]),['/26','/judge/26'])
  assert.ok(!JSON.stringify(hits).includes('private'))
  assert.equal(out.verdict_label,(await local(a)).verdict_label)
})

test('正式项目按版本核算，双端隔离、备选签收、整改、人工验收、印前放行、重启与改版失效',async t=>{
  const {api,restart}=await fixture(t)
  const {project:{id}}=await api('projects',{name:'测试展览'})
  const a=generate(fresh(1)),b=makeVariant(a,'B','cheaper').variant
  const p='t05/project',wf='t05/workflow',press='t05/prepress/',checkins='t05/checkins'
  const save={project:{active:0,variants:[a,b]},baseKey:'',idempotencyKey:'only-once'}
  await api(p,{project:{variants:[{...a,w:null}]}},422)
  const f=(await api(p,save)).workflow
  assert.equal(f.totalCents,bill(a).totalCents)
  assert.equal(f.revision,1)
  assert.equal(f.preflight.length,printItems(a).length)
  assert.ok(f.preflight.every(r=>r.ok&&r.min>=72))
  assert.ok((await api(p,save)).duplicate)
  await api(p,{...save,project:{active:1,variants:[a,b]}},409)
  const {proposalId}=await api(p)
  const pub={id:proposalId,totalCents:f.totalCents,revisionKey:f.key,variants:[a,b].map(v=>({id:v.id,name:v.name,totalCents:bill(v).totalCents})),idempotencyKey:'publication'}
  await api('proposals',{...pub,totalCents:f.totalCents-1},409)
  await api(wf,{action:'strict',required:true})
  await api(wf,{action:'strict',required:false},409)
  await api('proposals',pub,409)
  const manual={operator:'复核员',note:'核对本次测试证据',key:f.key,confirmed:true}
  await api(wf,{...manual,action:'approval',confirmed:false},422)
  await api(wf,{...manual,action:'approval'})
  const sent=await api('proposals',pub)
  assert.equal((await api('proposals',pub)).duplicate,true)
  const root='projects/'+id+'/'
  const keys=await api(root+'share-tokens',{})
  const crew={'x-crew-token':keys.crewToken},client={'x-client-token':keys.clientToken}
  const sign={company:'示例单位',signerName:'甲方测试',proposalId:sent.id,proposalVersion:sent.version,variantId:'B',totalCents:bill(b).totalCents,confirmed:true}
  await api(root+'client-signoff',sign,401,crew)
  await api(root+'client-signoff',sign,401)
  await api(root+'client-signoff',{...sign,confirmed:false},422,client)
  await api(checkins,null,401,client)
  await api(wf,manual,401,crew)
  await api(wf,{...manual,action:'safety'},409)
  const signed=await api(root+'client-signoff',sign,200,client)
  assert.equal((await api(root+'client-signoff',sign,200,client)).duplicate,true)
  assert.equal(signed.signoff.totalCents,bill(b).totalCents)
  assert.equal((await api(p)).project.active,1)
  // 查询和试算必须以刚签收的 B 版计价，不能撤销签收、改变审批或留下新版本。
  const request={state:{id:'B',version:b.version},baseKey:f.key,receiptId:signed.signoff.id}
  const snapshot=async()=>({project:(await api(p)).project,flow:await api(wf),history:await api('t05/versions'),audit:await api('ai/audit')})
  const before=await snapshot()
  const ask={...request,text:'如果移除签到台，能节省多少？先别动方案'}
  await api('ai/modify',ask,401,client)
  await api('ai/modify',ask,401,crew)
  await api('ai/modify',{...ask,baseKey:'obsolete'},409)
  await api('ai/modify',{...ask,receiptId:''},409)
  await api('ai/modify',{...ask,state:{id:'A'}},409)
  await api(p,{...save,baseKey:f.key,receiptId:'',idempotencyKey:'before-signing'},409)
  const trial=await api('ai/modify',ask)
  assert.equal(trial.mode,'preview')
  assert.deepEqual(trial.actions,[])
  assert.equal(trial.quote.variantId,'B')
  assert.equal(trial.quote.beforeCents,signed.signoff.totalCents)
  assert.equal(trial.quote.afterCents,bill({...b,pt:b.pt.filter(x=>x.type!=='desk')}).totalCents)
  assert.ok(trial.quote.deltaCents<0)
  assert.equal((await api('ai/modify',{...request,text:'当前含税报价是多少？'})).quote.beforeCents,bill(b).totalCents)
  assert.deepEqual(await snapshot(),before)
  const suggestion=await api('ai/modify',{...request,text:'保留展板，加两盆绿植'})
  assert.equal(suggestion.mode,'change')
  assert.equal(suggestion.auto_executed,false)
  const after=await snapshot()
  assert.equal(after.audit.records[0].status,'proposed')
  assert.deepEqual({...after,audit:before.audit},before)
  const tasks='t05/crew/tasks?project='+id
  assert.equal((await api(tasks,null,200,crew)).variantId,'B')
  const row=printItems(b)[0], ctx={title:b.title,kind:b.kind,theme:b.theme}
  const body={row,ctx}
  await api(press+'check',body,403,{'x-forwarded-host':'relay.invalid'})
  await api(press+'pdf',body,409)
  const checked=(await api(press+'check',body)).result
  assert.ok(checked.ok&&checked.needsReview)
  await api(press+'release',{...body,...manual,proofKey:checked.proofKey},401,crew)
  await api(press+'release',{...body,...manual,proofKey:checked.proofKey})
  await api(press+'pdf',body,409)
  const submit=(point,i)=>({pointId:point.id,realPhoto:true,manualStatus:i?'done':'missing',photo:image,operatorName:'测试施工员',variant:'B',revisionKey:f.key,idempotencyKey:point.id})
  const route=checkins+'?project='+id
  await api(route,{...submit(b.pt[0],0),realPhoto:false,photo160:image,ref160:image},422,crew)
  for (const [i,point] of b.pt.entries())await api(route,submit(point,i),200,crew)
  const first=await api(route,submit(b.pt[0],0),200,crew)
  assert.ok(first.duplicate)
  const progress=(await api(wf)).progress
  assert.equal(progress.summary.missing,1)
  await api(wf,{...manual,action:'safety',progressKey:progress.key},409)
  const override=checkins+'/'+first.record.id+'/override'
  await api(override,{status:'done'},422)
  await api(override,{...manual,status:'done',remark:'测试补装支架，现场已核对'})
  await api(wf,{...manual,action:'safety',progressKey:progress.key},409)
  const ready=await api(wf)
  assert.equal(ready.progress.summary.done,b.pt.length)
  const checkedSite=await api(wf,{...manual,action:'safety',progressKey:ready.progress.key})
  assert.ok(checkedSite.safety)
  await restart()
  assert.equal((await api(wf)).signed.sha256,signed.signoff.sha256)
  assert.equal((await api(p)).workflow.safety.operator,'复核员')
  const pdf=await api(press+'pdf',body)
  assert.equal(pdf.subarray(0,5).toString(),'%PDF-')
  await api(press+'pdf',{row:{...row,w:row.w+10},ctx},409)
  await api(override,{status:'missing',remark:'二次复查发现缺项'})
  assert.equal((await api(wf)).safety,null)
  await api(press+'pdf',body,409)
  const newer=structuredClone(b)
  addItem(newer,'greenery')
  const second=(await api(p,{project:{active:1,variants:[a,newer]},baseKey:f.key})).workflow
  assert.equal(second.revision,2)
  assert.ok(second.strict&&!second.approved&&!second.signed&&!second.safety)
  assert.equal(second.progress.summary.done,0)
  await api(root+'client-signoff',sign,409,client)
  await api(route,submit(b.pt[0],0),409,crew)
  const versions=(await api('t05/versions')).versions
  assert.equal(versions.filter(r=>r.type==='receipt').length,1)
  assert.ok(versions.find(r=>r.type==='receipt').verified)
  assert.equal((await api('t05/versions/1')).version.quote.totalCents,f.totalCents)
  await api(root+'share-tokens',{rotate:true})
  await api(tasks,null,401,crew)
})

test('场地单位按明确标签换算，整体尺寸与物料尺寸分离，含糊或缺单位不代填',async()=>{
  for(const text of ['展厅长10米、宽14米，24人','场地实测14000×10000毫米，24人','会场净宽1400cm×10米，24人']){
    const {brief}=await parseBrief({text,env})
    assert.deepEqual([brief.w,brief.d],[14,10])
  }
  for(const text of ['背景布，14×10米，24人','场地14×10，24人','场地约14×10米，24人','场地宽14米、深10米，展厅宽16米，进深12米，24人','会议室，14×10米的背景板，24人']){
    const out=await parseBrief({text,env})
    assert.equal(out.scene,null,text)
    assert.equal(out.brief.w,null,text)
  }
})

test('印刷面逐一联动，同规格合量，异规格分件，灯光架不冒充门头',()=>{
  const scene=generate(fresh(0))
  const back=scene.pt.find(p=>p.type==='back')
  const frame=scene.pt.find(p=>p.type==='truss')||{...back,type:'truss'}
  scene.pt=[{...back,id:'P01',length:4,width:2,qty:1},{...back,id:'P02',length:4,width:2,qty:2},
    {...back,id:'P03',length:3.6,width:2.8,qty:2},{...frame,id:'P04'}]
  const rows=printItems(scene).filter(r=>r.linked)
  assert.deepEqual(rows.map(r=>[r.w,r.h,r.qty]),[[4000,2000,3],[3600,2800,2]])
  assert.equal(new Set(rows.map(r=>r.id)).size,2)
})

test('外部表缺失长宽和数量不代填。转发连接不能读取印前或上传报价表',async t=>{
  const {importQuote}=await import('../src/quote27/evaluation.mjs')
  const {draft,warnings}=importQuote('编号,名称,单价,计价,长,宽,数量\nP01,背景画面,38.5,面积,,,',{prices:[],taxRate:6})
  const row=draft.rows[0]
  assert.deepEqual([row.length,row.width,row.qty],[null,null,null])
  assert.equal(row.subtotalCents,undefined)
  assert.ok(warnings.some(w=>w.includes('未提供数量')))
  const {api}=await fixture(t)
  const proxy={'x-forwarded-prefix':'/saig26/suite/T05/~test/'}
  await api('t05/prepress/state',null,403,proxy)
  await api('t05/quote-import',{text:'test'},403,proxy)
  await api('t05/project',null,403,{'x-client-token':'a','x-crew-token':'b'})
})

test('实物尺寸、计费面和数量单位按各自口径导出，清单不改动核算数据',()=>{
  for(let i=0;i<3;i++){
    const scene=generate(fresh(i))
    const quote=bill(scene),snapshot=JSON.stringify(quote)
    const rows=materialList(scene,quote)
    assert.equal(rows.length,quote.rows.length)
    for(const point of scene.pt){
      const line=rows.find(r=>r.id===point.id)
      assert.deepEqual([line.length,line.width,line.depth,line.unit,line.qty],[point.length,point.width,point.depth,point.unit,point.qty])
    }
    assert.equal(JSON.stringify(quote),snapshot)
  }
})

test('明示通道按连续净宽计算，移入家具后不能改报旁边空地',async()=>{
  const {errors,inspectProduction}=await import('../src/design.js')
  const {adviseScene}=await import('../src/advisor.js')
  const {buildConstructionDXF}=await import('../src/cad_dxf.js')
  const s=generate(fresh(2)),carpet=s.pt.find(p=>p.type==='carpet'),sofa=s.pt.find(p=>p.type==='vip')
  assert.deepEqual(errors(s),[])
  assert.equal(inspectProduction(s).aisle,carpet.length)
  sofa.x=carpet.x
  assert.equal(inspectProduction(s).aisle,0)
  assert.ok(errors(s).some(m=>m.includes(sofa.id)&&m.includes('占用')))
  assert.equal(adviseScene(s).decision,'AISLE_NARROW')
  assert.match(adviseScene(s).verdict_label,/占用/)
  const dxf=buildConstructionDXF(s,7)
  assert.ok(dxf.includes('第 7 版')&&dxf.includes('净宽估算 0 m'))
  assert.doesNotMatch(dxf,/undefined|NaN|MAIN AISLE >=/)
  sofa.x=carpet.x+1
  assert.equal(inspectProduction(s).aisle,.9)
  s.pt=s.pt.filter(p=>p.type!=='power'&&p.type!=='carpet')
  assert.match(buildConstructionDXF(s),/未设置配电点/)
  assert.match(buildConstructionDXF(s),/出入口与通道待现场确认/)
})
test('底图边界按校准时的实测尺寸匹配，比例或范围错误即停用',async()=>{
  const {planWindow}=await import('../src/ui/reference.js')
  const b={left:.125,top:.125,right:.875,bottom:.875,w:18,d:12}
  const img={width:1200,height:800}
  assert.deepEqual(planWindow(b,b,img),[150,100,900,600])
  assert.equal(planWindow(b,{w:19,d:12},img),null)
  assert.equal(planWindow({...b,right:1.1},b,img),null)
  assert.equal(planWindow({...b,left:.9},b,img),null)
})

test('长项目名与文字中的符号保留到印刷稿，模板不强加年份',async()=>{
  const {designSvg}=await import('../src/prepress-design.js')
  const {themes}=await import('../src/design.js')
  const {checkRow,makePdf}=await import('../lib/prepress/index.mjs')
  const {svg}=await import('../lib/prepress/svg.mjs')
  const title='城市文创与服饰艺术交流展春季专场 · 甲&乙 <概念发布>'
  const s=generate(fresh(2)),rows=printItems(s)
  for(const r of rows){
    const art=designSvg(r,themes[0],title,'发布会')
    const content=[...art.matchAll(/<text [^>]*>(.*?)<\/text>/g)].map(m=>m[1]).join('')
    assert.ok(content.startsWith(title.replace('&','&amp;').replace('<','&lt;').replace('>','&gt;')))
    assert.doesNotMatch(content,/LAUNCH|2026/)
    const check=checkRow(r,{title,kind:'发布会'})
    assert.ok(check.ok)
    assert.deepEqual(check.fallbackChars,[])
    assert.ok(makePdf(r,{title,kind:'发布会'}).pdf.length>1000)
  }
  for(const invalid of ['<text>&unlisted;</text>','<text fill="&lt;">名</text>','<!DOCTYPE a><text>名</text>']){
    assert.throws(()=>svg(Buffer.from('<svg viewBox="0 0 80 40">'+invalid+'</svg>')))
  }
})

test('活动类型用表单和读需求生成同一组点位，建议取当前物料与用途',async()=>{
  const {venuePreset}=await import('../src/design.js')
  const {adviseScene}=await import('../src/advisor.js')
  const suggestions=new Set()
  for(const kind of ['市集','展览','发布会','快闪','沙龙','年会','论坛','婚礼','庆典','路演','会议','开幕式','展会']){
    const a=generate({...fresh(venuePreset(kind)),kind,w:18,d:12,people:80,budget:40000})
    const text=`在江城会展中心举办${kind}，场地18×12米，80人，预算40000元`
    const b=await parseBrief({text,env})
    assert.equal(b.brief.kind,kind)
    assert.deepEqual(b.scene.pt,a.pt)
    assert.equal(bill(a).totalCents,bill(b.scene).totalCents)
    assert.ok(a.pt.length>10)
    assert.ok(b.suggestion)
    suggestions.add(b.suggestion)
    const advice=adviseScene(a)
    assert.equal(new Set(advice.evidence).size,advice.evidence.length)
  }
  assert.equal(suggestions.size,13)
  const r=await parseBrief({text:'在会议室举办沙龙，场地18×12米，80人',env})
  assert.equal(r.brief.kind,'沙龙')
})
test('业务建议不能覆盖占道、签收和本地数字，重复证据合并显示',async()=>{
  const {merge,safeSentence}=await import('../lib/ai-socket.mjs')
  for(const value of ['建议宽十八米','通道通过验收','允许签收','预留 2.5 米','现场已批准','建议支付四万元','安全合格'])assert.equal(safeSentence(value),null)
  const r=merge({decision:'AISLE_NARROW',verdict_label:'占用',reasoning:'待复核',risk_flags:['aisle_narrow'],evidence:['核对入口']},
    {verdict_label:'建议增加展桌',reasoning:'核对入口',evidence:['核对入口','核对入口','通道宽十米']},Date.now())
  assert.equal(r.verdict_label,'占用')
  assert.equal(r.reasoning,'待复核')
  assert.deepEqual(r.evidence,['核对入口','建议增加展桌'])
})

test('构建出的 A4 报价按实高整行分页，只有同版审批可打印历史核价单',async()=>{
  const {splitQuoteRows,archivePrintBlock,makePaper}=await import('../public/app/ui/paper.js')
  for(const count of [1,12,16,17,22,24,63,107,300]){
    const heights=Array.from({length:count},(_,i)=>i%7===0?91:i%3===0?44:31)
    const cuts=splitQuoteRows(heights,634,511)
    assert.equal(cuts.at(-1),count)
    for(const [i,end] of cuts.entries()){
      const start=cuts[i-1]||0
      assert.ok(end>start)
      assert.ok(heights.slice(start,end).reduce((a,b)=>a+b,0)<=(i===cuts.length-1?511:634))
    }
  }
  const v={auditOk:true,key:'A'}
  const log=[{type:'strict'},{type:'approval',key:'B'}]
  assert.match(archivePrintBlock(v,log),/未审批/)
  assert.match(archivePrintBlock({...v,auditOk:false},[]),/未通过核价/)
  assert.equal(archivePrintBlock(v,[...log,{type:'approval',key:'A'}]),'')
  const s=generate(fresh(2)),markup=makePaper({s,mode:'contract'})
  assert.equal((markup.match(/<tbody>/g)||[]).length,(markup.match(/class="paper-page"/g)||[]).length-1)
  assert.equal((markup.match(/<tr><td>/g)||[]).length,bill(s).rows.length)
  assert.equal((markup.match(/人民币大写　<b>/g)||[]).length,1)
})

test('报价同时列长宽高时核对计费面，无法判断先提示。平米与按套正确复算',async()=>{
  const {importQuote}=await import('../src/quote27/evaluation.mjs')
  const read=row=>importQuote('编号,名称,计价方式,长,宽,高,数量,单价\n'+row,{prices:[],taxRate:6})
  assert.equal(read('P01,舞台,按平米,6,4,0.6,1,100').draft.totalCents,254400)
  assert.equal(read('P02,背景板,m2,6,0.3,3,1,100').draft.totalCents,190800)
  assert.equal(read('P03,音响,按套,,,,2,100').draft.totalCents,21200)
  const unknown=read('P04,展具,㎡,6,4,3,1,100')
  assert.ok(unknown.warnings.some(s=>s.includes('宽和高')))
  assert.equal(unknown.draft.totalCents,undefined)
})

test('签收后只打开另一个方案，签收继续有效。真正改动方案仍生成新版本',async t=>{
  const {api}=await fixture(t)
  const {project:{id}}=await api('projects',{name:'备选查看'})
  const root='projects/'+id+'/',route='t05/project'
  const a=generate(fresh(1)),b=makeVariant(a,'B','cheaper').variant
  const project={active:0,variants:[a,b]}
  const f=(await api(route,{project,baseKey:''})).workflow
  const {proposalId}=await api(route)
  const sent=await api('proposals',{id:proposalId,totalCents:f.totalCents,revisionKey:f.key,variants:[a,b].map(v=>({id:v.id,name:v.name,totalCents:bill(v).totalCents}))})
  const {clientToken}=await api(root+'share-tokens',{})
  const sign={company:'示例单位',signerName:'测试',proposalId:sent.id,proposalVersion:sent.version,variantId:'A',totalCents:f.totalCents,confirmed:true}
  const {signoff}=await api(root+'client-signoff',sign,200,{'x-client-token':clientToken})
  project.active=1
  const view=await api(route,{project,baseKey:f.key})
  assert.equal(view.workflow.signed.variantId,'A')
  assert.equal(view.workflow.key,f.key)
  assert.equal((await api(route)).project.active,0)
  b.people++
  const edit=await api(route,{project,baseKey:f.key,receiptId:signoff.id})
  assert.equal(edit.workflow.revision,2)
  assert.ok(!edit.workflow.signed)
})

test('现场自评没有参考图时不冒充自动比对。连续补拍不挤掉其他点位的完工记录',async t=>{
  const {api}=await fixture(t)
  const a=generate(fresh(0))
  await api('t05/project',{project:{active:0,variants:[a]},baseKey:''})
  const route='t05/checkins'
  const shot={pointId:a.pt[0].id,realPhoto:true,manualStatus:'done',photo:image,variant:'A'}
  await api(route,{...shot,photo160:'无效图片'},400)
  await api(route,{...shot,photo160:image})
  for(let i=0;i<300;i++)await api(route,{...shot,pointId:a.pt[1].id,manualStatus:i===299?'missing':'done'})
  const {summary,points}=await api('t05/crew/tasks')
  assert.deepEqual([summary.done,summary.missing],[1,1])
  assert.equal(points[0].latestCheckin.status,'done')
  const {records}=await api(route)
  assert.equal(records.length,301)
  assert.match(records.at(-1).detail,/现场自评.*未进行像素比对/)
})
