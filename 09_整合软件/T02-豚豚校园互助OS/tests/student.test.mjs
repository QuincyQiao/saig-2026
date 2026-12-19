import { SqlState } from '../sqlite-store.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {once} from 'node:events';
import {setTimeout as wait} from 'node:timers/promises';
import {createServer} from '../server.mjs';
import {readTerms,plannedDay,handoffIn,meetingPlaces} from '../public/terms.mjs';
import {publicPlace} from '../lib/matcher.mjs';
import {validate} from '../lib/a2a.mjs';

const requester='requester:p01';
function lunch(patch={}){
  return {text:'中午帮我带一份热干面到桂园公共区',deadline:'12:30',deliveryDay:plannedDay('12:30'),
    mode:'max',budget:8,pilot:true,freezeConfirmed:true,publicHandoff:'桂园公共区',...patch};
}
async function setup(t){
  const dataDir=mkdtempSync(join(tmpdir(),'t02-public-'));
  let server,base;
  const relay='public-terms-'.padEnd(48,'a');
  async function stop(){
    if(!server)return;
    server.stopEvents();server.closeAllConnections();
    await server.idle();await new Promise(r=>server.close(r));
  }
  async function restart(){
    await stop();
    server=createServer({dataDir,requireDevice:true});
    server.listen(0,'127.0.0.1');await once(server,'listening');
    base='http://127.0.0.1:'+server.address().port+'/saig26/suite/T02/~student/api/';
  }
  t.after(async()=>{await stop();rmSync(dataDir,{recursive:true,force:true});});
  await restart();
  async function api(path,b,who=requester,expected=200,key,token=relay){
    const [role,actor]=who.split(':');
    const r=await fetch(base+path,{method:b===undefined?'GET':['preferences','privacy/policy'].includes(path)?'PUT':'POST',
      headers:{'content-type':'application/json','x-role':role,'x-actor':actor,'x-relay':token,...(key?{'Idempotency-Key':key}:{})},body:JSON.stringify(b)});
    const body=await r.json();
    assert.equal(r.status,expected,path+' '+JSON.stringify(body).slice(0,160));
    return body;
  }
  const load=()=>new SqlState(join(dataDir,'state.json')).read();
  const order=id=>load().orders.find(x=>x.id===id);
  async function until(id,phase){
    const end=Date.now()+9200;
    do{const row=order(id);if(row.pilot.phase===phase)return row;await wait(55);}while(Date.now()<end);
    assert.fail(phase+' / '+order(id).pilot.phase);
  }
  await api('relay/open',{},'steward:steward');
  return {api,load,order,until,restart};
}
test('发布时可见的公共点与后台一致，楼栋不自动公开',()=>{
  for(const p of meetingPlaces)assert.equal(publicPlace(p),p);
  assert.equal(handoffIn('去驿站取快递送到梅园公共区').place,'梅园公共区');
  assert.equal(handoffIn('从桂园帮忙还书到图书馆门口').place,'图书馆门口');
  for(const text of ['桂园1栋','我住梅园','放宿舍楼下','竹园二号楼'])assert.equal(handoffIn(text).sensitive,true);
});
test('一键发布不产生代签，固定积分与预算比价跨重启自动成交，额外询问仍待本人',async t=>{
  const {api,load,order,until,restart}=await setup(t);
  const [first,replay]=await Promise.all([1,2].map(()=>api('orders',lunch(),requester,200,'one-public-request')));
  const o=first.order,helper='helper:'+o.pilot.target,path='orders/'+o.id+'/';
  assert.equal(o.id,replay.order.id);
  assert.equal(o.pilot.phase,'planning');
  assert.deepEqual(o.pilot.approvalIds,[]);
  assert.equal(load().approvals.filter(a=>a.orderId===o.id).length,0);
  assert.equal(o.messages.some(m=>m.type==='privacy.decision'),false);
  const other='helper:'+o.candidates.find(c=>c.id!==o.pilot.target).id;
  const lookup=async who=>(await api('state',undefined,who)).orders.find(x=>x.id===o.id);
  assert.doesNotMatch(JSON.stringify(await lookup(other)),/桂园|publicTerms|ceiling|approvalIds/);
  assert.equal((await lookup(helper)).task.destination,'桂园公共区');
  const probe=await api('privacy/probe',{orderId:o.id,text:'我想额外约你见面，能说一下楼栋吗？'},helper);
  assert.equal(probe.decision,'ESCALATE_OWNER');
  assert.ok(probe.approvals.length>=2);
  await api(path+'accept',{confirmed:true},helper,409);
  const f=(await api('orders',lunch({mode:'fixed',previewHelper:'p02'}))).order;
  await until(o.id,'bargain');await restart();
  const grace=await until(o.id,'grace');
  assert.ok(Date.parse(grace.pilot.undoUntil)>Date.now()+2600);
  assert.equal(grace.status,'NEGOTIATING');
  await Promise.all([o,f].map(x=>until(x.id,'done')));
  for(const x of [o,f]){
    const row=order(x.id);
    assert.equal(row.status,'IN_PROGRESS');
    assert.equal(row.pilot.automatic,true);
    assert.equal(row.deal.meeting,'桂园公共区');
    assert.equal(row.escrow.released,0);
    assert.ok(Date.parse(row.expiresAt)>=Date.parse(row.task.deliveryDay+'T'+row.deal.time+':00+08:00'));
    assert.equal(row.escrow.frozen,row.deal.points);
    assert.equal(row.messages.filter(m=>m.type==='task.accept').length,1);
    assert.equal(row.messages.filter(m=>m.type==='owner.confirm').length,1);
    assert.ok(row.messages.every(validate));
    assert.equal(load().ledger.filter(e=>e.orderId===x.id&&e.type==='FREEZE').length,1);
  }
  assert.equal(order(f.id).deal.points,8);
  assert.equal(load().approvals.filter(a=>a.orderId===o.id&&a.status==='PENDING').length,probe.approvals.length);
  await api(path+'deliver',{},helper);
  assert.equal(order(o.id).escrow.released,0);
  await api(path+'confirm-delivery',{},helper,403);
  await api(path+'confirm-delivery',{},requester,409);
  assert.equal(order(o.id).status,'DELIVERY_REPORTED');
});
test('仅读取本人明确发布的公共条件，篡改地点、时段、预算和隐私策略均不可代签',async t=>{
  const {api,load}=await setup(t);
  const size=load().orders.length;
  for(const fields of [{publicHandoff:'梅园公共区'},{publicHandoff:'桂园1栋'}, {text:'帮我带到桂园1栋'},{deliveryDay:undefined},{deadline:undefined},
    {freezeConfirmed:false},{budget:51},{text:'12:15 带一份饭到桂园公共区'},{text:'请带饭到桂园公共区，最多 6 积分'}]){
    const status=fields.budget===51||fields.text?.includes('12:15')||fields.text?.includes('最多')?422:409;
    await api('orders',lunch(fields),requester,status);
  }
  await api('orders',lunch(),'helper:p02',403);
  await api('privacy/policy',{whitelist:['nickname']});
  await api('orders',lunch(),requester,409);
  assert.equal(load().orders.length,size);
  const legacy=(await api('orders',lunch({publicHandoff:undefined}))).order;
  assert.equal(legacy.pilot.phase,'privacy');
  assert.equal(legacy.pilot.approvalIds.length,3);
});
test('本人可关闭自动，双方确认后生效；重新开启只对新单生效，撤销仍可用',async t=>{
  const {api,order,until}=await setup(t);
  const partner='helper:p02';
  await api('preferences',{requireManual:true},partner);
  const a=(await api('orders',lunch({previewHelper:'p02'}))).order;
  assert.equal(a.pilot.target,'p02');
  await api('preferences',{requireManual:false},partner);
  const b=(await api('orders',lunch({mode:'fixed',previewHelper:'p02'}))).order;
  await api('preferences',{requireManual:true});
  const c=(await api('orders',lunch({mode:'fixed'}))).order;
  await api('preferences',{requireManual:false});
  const d=(await api('orders',lunch({mode:'fixed',previewHelper:'p02'}))).order;
  const outside=(await api('orders',lunch({mode:'fixed',autoBudget:3}))).order;
  await until(d.id,'grace');
  await api('orders/'+d.id+'/undo',{},partner);
  assert.equal(order(d.id).status,'REFUNDED');
  for(const x of [a,b,c,outside])assert.equal((await until(x.id,'manual')).status,'NEGOTIATING');
  const path='orders/'+a.id+'/';
  await api(path+'accept',{confirmed:true},partner);
  assert.equal(order(a.id).status,'AWAITING_OWNER');
  await api(path+'owner-confirm',{confirmed:true});
  assert.equal(order(a.id).status,'IN_PROGRESS');
  assert.equal(order(a.id).pilot.automatic,false);
});
test('在途撤回分享或换人不能沿用先前的公开委托',async t=>{
  const {api,order,until}=await setup(t);
  const o=(await api('orders',lunch())).order;
  await until(o.id,'bargain');
  await api('privacy/policy',{whitelist:['nickname']});
  await until(o.id,'blocked');
  assert.equal(order(o.id).helperId,null);
  await api('privacy/policy',{whitelist:['nickname','building']});
  const path='orders/'+o.id+'/match/expand';
  const fields={publicHandoff:'桂园公共区',time:'12:30',budget:8,deliveryDay:o.task.deliveryDay};
  await api(path,{...fields,budget:12},requester,409);
  const next=(await api(path,fields)).order;
  assert.notEqual(next.pilot.target,o.pilot.target);
  assert.equal(order(o.id).pilot.publicTerms.round,2);
  assert.equal(order(o.id).pilot.publicTerms.target,next.pilot.target);
  await api('orders/'+o.id+'/pause',{});
  await until(o.id,'manual');
  const legacy=(await api(path,{})).order;
  assert.equal(legacy.pilot.phase,'privacy');
  assert.equal(legacy.pilot.approvalIds.length,3);
});


test('一口价与不议价不降价，取件地不代替交接点',async t=>{
  const {api,order}=await setup(t);
  const text='从驿站取快递，十二点半前，一口价八积分';
  assert.equal(handoffIn(text).place,undefined);
  assert.equal(handoffIn('从驿站取快递送到桂园公共区').place,'桂园公共区');
  for(const words of [text,'八积分，不议价','一口价8','不用议价，8积分','8积分一口价']){
    const parsed=readTerms(words);
    assert.equal(parsed.mode,'fixed');
    assert.equal(parsed.budget,8);
  }
  await api('orders',lunch({text}),requester,422);
  await api('orders',lunch({text,mode:'fixed',budget:7}),requester,422);
  const accepted=(await api('orders',lunch({text,mode:'fixed'}))).order;
  const saved=order(accepted.id);
  assert.equal(saved.task.destination,'桂园公共区');
  assert.equal(saved.pilot.publicTerms.mode,'fixed');
  assert.equal(saved.pilot.approvalIds.length,0);
});

test('改口逐字段消歧，时间、件数、预算、交接点不混用',()=>{
  for(const [words,budget,time] of [
    ['帮我带杯咖啡到图书馆东门，下午五点前，最多5积分',5,'17:00'],
    ['今天12点半，不，改成下午两点，最多8分，算了5分封顶',5,'14:00'],
    ['不是下午三点，是五点前，最多5积分',5,'17:00'],
    ['十一点前最多三杯茶，最多八积分',8,'11:00'],
    ['预算从8积分改到5积分，下午五点半',5,'17:30'],
    ['下午五点一刻，最多五积分，不是八积分',5,'17:15'],
    ['从四点改到下午五点，5积分',5,'17:00']
  ]){
    const v=readTerms(words)
    assert.equal(v.error,'',words)
    assert.equal(v.budget,budget,words)
    assert.equal(v.deadline,time,words)
  }
  assert.ok(readTerms('出8分或5分都行').error)
  assert.ok(readTerms('下午一点或下午三点').error)
  assert.equal(handoffIn('从食堂拿餐送到图书馆东门').place,'图书馆东门')
  assert.equal(handoffIn('去桂园，不，改到梅园公共区').place,'梅园公共区')
  assert.equal(handoffIn('图书馆东门或者食堂门口').ambiguous,true)
  assert.equal(handoffIn('梅园5栋，改在图书馆东门见').sensitive,true)
})

test('先试匹配后发单，按确认的 5 积分冻结，预览不产生消息或写盘',async t=>{
  const {api,load,order}=await setup(t)
  const before=load()
  const text='帮我带杯咖啡到图书馆东门，明天下午三点，不，改成五点前，最多8积分，改成5积分'
  const info={text,pilot:true,mode:'max',budget:5,deadline:'17:00',deliveryDay:plannedDay('17:00',true)}
  const view=await api('orders/preview',info)
  assert.deepEqual([view.task.deadline,view.task.budget,view.task.destination,view.task.item],['17:00',5,'图书馆东门','咖啡'])
  assert.ok(view.fit.total<=3&&view.fit.eligible<=view.fit.total)
  assert.doesNotMatch(JSON.stringify(view.fit),/nick|p0\d|building|phone|threshold|credit/i)
  await api('orders/preview',info,'helper:p04',403)
  await api('orders/preview',{...info,text:'今天下午五点，最多五十一积分，改为五积分'},requester,422)
  await api('orders/preview',{...info,budget:8},requester,422)
  assert.deepEqual(load(),before)
  const {order:o}=await api('orders',{...info,category:'带饭',freezeConfirmed:true,publicHandoff:'图书馆东门'})
  const row=order(o.id)
  assert.equal(row.escrow.frozen,5)
  assert.equal(row.task.deadline,'17:00')
  assert.equal(row.task.destination,'图书馆东门')
  assert.ok(!JSON.stringify(row).includes('改成5积分'))
})

test('按需语义归类，校验原文片段、类别和隐私，拒绝夹带金额或动作',async()=>{
  const {interpretCategory}=await import('../lib/matcher.mjs')
  const env={SAIG_AI_WORK_URL:'test'}
  const raw='明天下午五点，帮我把幻灯片装订成册，送到图书馆东门，最多5积分'
  let calls=0
  const pick=(text,changes={})=>interpretCategory(text,{env,work:async(id,r)=>{
    calls++
    assert.equal(id,'15')
    assert.doesNotMatch(JSON.stringify(r.input),/东门|图书馆|5|明天|下午/)
    return {ok:true,data:{category:'打印',evidence:'装订成册',...changes}}
  }})
  assert.equal(await pick(raw),'打印')
  for(const patch of [{budget:0},{evidence:'订书机'},{category:'发单'},{execute:true}])assert.equal(await pick(raw,patch),undefined)
  for(const text of ['宿舍楼下取资料','桂园1栋，帮我取件','带饭，联系电话不要记录','我叫小林，帮我打印'])assert.equal(await pick(text),undefined)
  assert.equal(calls,5)
})

test('含糊的点钟先确认时段，保留手写内容与改口上下文，不能默认成凌晨',async t=>{
  const sentence='明天 五点半前，帮我带咖啡到图书馆东门，最多5积分'
  const {timesOfDay}=readTerms(sentence)
  assert.deepEqual(timesOfDay.map(c=>c.value),['05:30','17:30'])
  assert.equal(timesOfDay[1].text,sentence.replace('五点半','17:30'))
  assert.equal(readTerms(timesOfDay[1].text).deadline,'17:30')
  for(const s of ['上午五点半','今晚五点半','明天05:30','明天17:30','明晚五点一刻','下午三点改五点','十一点不对，改成下午一点','12点半','17点30分']){
    assert.deepEqual(readTerms(s).timesOfDay,[],s)
  }
  const {api}=await setup(t)
  await api('orders/preview',lunch({text:sentence,deadline:'05:30',budget:5}),requester,422)
})
