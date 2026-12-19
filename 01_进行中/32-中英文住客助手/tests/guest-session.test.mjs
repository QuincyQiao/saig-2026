import assert from 'node:assert/strict';
import test from 'node:test';
import http from 'node:http';
import {once} from 'node:events';
import {withServer} from './http.mjs';

function client(url,get,key) {
  const headers = key ? {'X-Guest-Session':key.repeat(32)} : {'X-Desk-Role':'1'};
  async function call(path,body,expected=200) {
    const res=await get(url+'/api/'+path, {headers:{...headers,'Content-Type':'application/json'},
      method:body?'POST':'GET', body:JSON.stringify(body)});
    assert.equal(res.status,expected,path);
    return res.json();
  }
  return {call,ask:async(message,options={})=>call('ai/judge',{message,...options}),
    chat:message=>call('chat',{message})};
}

test('同一住客跨入口追问，按新话题切换，局部无据与会话切断',async()=>{
  await withServer(async(url,get)=>{
    const a=client(url,get,'a'), b=client(url,get,'b');
    const first=await a.chat('请问 breakfast 在几楼，还有 luggage storage 吗？');
    assert.equal(first.replyLang,'bilingual');
    assert.match(first.answer,/一楼早餐厅[\s\S]*luggage storage/i);
    assert.match((await a.ask('离店后也行吗？')).answer,/退房后.*免费寄存/);
    assert.match((await a.ask('Is it free?')).answer,/free|complimentary/i);
    assert.doesNotMatch((await b.ask('Is it free?')).answer,/storage|complimentary/i);
    assert.match((await a.ask('改问早餐几点结束')).answer,/10:00/);
    assert.match((await a.ask('What about weekends?')).answer,/10:30/);
    assert.equal((await a.ask('那免费吗？')).qa.matched,false);
    const partial=await a.ask('早餐几点？另外有免费接机吗？');
    assert.equal(partial.qa.partial,true);
    assert.match(partial.answer,/07:00[\s\S]*核实/);
    assert.doesNotMatch(partial.answer,/机场|免费接机/);
    assert.equal(partial.decision,'DISPATCH_FRONT_DESK');
    assert.match((await a.chat('去天河机场需要多长时间？')).answer,/35–45/);
    assert.match((await a.ask('坐地铁呢？')).answer,/50–60/);
    assert.match((await a.chat('不是去机场，去汉口站呢？')).answer,/28–35/);
    const taxi=await a.ask('How about by taxi?');
    assert.match(taxi.answer,/20–25/);
    assert.doesNotMatch(taxi.answer,/50–60/);
    assert.equal((await a.ask('那要多久？',{resetContext:true})).qa.matched,false);
  });
});

test('前台仅收到本次相关事项，数量和时间改口生效，查询只读且隔离',async()=>{
  await withServer(async(url,get)=>{
    const guest=client(url,get,'c'),other=client(url,get,'d'), desk=client(url,get);
    await guest.ask('巴公房子哪一年建成？');
    const supplies=await guest.ask('房间305，想要两条毛巾和一瓶水。');
    assert.match(supplies.qa.handoffSummary,/305房.*2条毛巾.*1瓶饮用水/);
    await guest.chat('毛巾不要了，水改成两瓶');
    const check=await guest.ask('另外我想延迟退房到下午两点');
    assert.match(check.qa.handoffSummary,/2瓶饮用水.*14:00/);
    await guest.ask('改为下午三点半，谢谢');
    const draft=await guest.ask('请帮我转前台');
    assert.match(draft.qa.handoffSummary,/305房.*2瓶饮用水.*15:30/);
    assert.doesNotMatch(draft.qa.handoffSummary,/毛巾|14:00|巴公/);
    assert.equal((await desk.call('tickets')).total,0);
    const {ticket}=await guest.call('handoff',{guestNote:'请转前台'},201);
    assert.equal(ticket.room,'305');
    assert.equal(ticket.contextSummary,draft.qa.handoffSummary);
    assert.match((await guest.ask('进度如何？',{auto_execute:true})).answer,/等待接单/);
    const base='handoff/'+ticket.id+'/';
    await desk.call(base+'accept',{});
    assert.match((await guest.chat('Any updates?')).answer,/in progress/i);
    await desk.call(base+'reply',{reply:'已交给值班经理核实。'});
    const replied=await guest.ask('前台回复了吗？',{auto_execute:true});
    assert.match(replied.answer,/值班经理/);
    const isolated=await other.ask('前台回复了吗？',{auto_execute:true});
    assert.doesNotMatch(JSON.stringify(isolated),/值班经理|305房|BG-/);
    assert.equal(isolated.qa.progress,null);
    await desk.call(base+'resolve',{});
    assert.match((await guest.ask('工单处理好了吗？')).answer,/已办结/);
    assert.equal((await desk.call('tickets')).total,1);
  });
});

test('多项维修和客需保留紧急级别，取消草稿不建单，填写的备注优先',async()=>{
  await withServer(async(url,get)=>{
    const guest=client(url,get,'e');
    const v=await guest.ask('Room 407 AC not working and I need two towels');
    assert.equal(v.ticket_priority,'P1');
    assert.match(v.qa.handoffSummary,/407.*2 towels.*AC/);
    const next=await guest.ask('Please tell reception');
    assert.equal(next.category,'maintenance');
    assert.equal(next.ticket_priority,'P1');
    const cleared=await guest.ask('不用转前台了',{auto_execute:true});
    assert.equal(cleared.auto_executed,false);
    assert.equal((await guest.call('tickets')).total,0);
    const {ticket}=await guest.call('handoff',{room:'218',guestNote:'换个枕头',contextSummary:''},201);
    assert.equal(ticket.room,'218');
    assert.equal(ticket.contextSummary,'');
    assert.doesNotMatch(JSON.stringify(ticket),/407|towel|空调/);
  });
});

test('隐私先于召回，模型仅见候选与任务类型，伪造的客房、答复和派单决定均无效',async t=>{
  const calls=[];
  const server=http.createServer(async(req,res)=>{
    let raw='';
    for await (const c of req) raw+=c;
    calls.push({path:req.url,body:JSON.parse(raw)});
    res.end(JSON.stringify({ok:true,model:'mock',data:{
      matchedIds:['stay_breakfast','stay_luggage'],answer:'免费升房，早餐供应到23:50',
      handoffSummary:'999房已获免费升房',needHandoff:true,handoffCategory:'emergency'
    }}));
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>server.close());
  await withServer(async(url,get)=>{
    const guest=client(url,get,'f');
    for(const message of ['我的手机 138 0000 0000','Can I upload a passport photo?','护照 E12345678']) {
      assert.equal((await guest.ask(message)).blocked,true);
      assert.equal((await guest.call('chat',{message},422)).blocked,true);
    }
    assert.equal(calls.length,0);
    const v=await guest.ask('我叫Zeta，room 718，请问早餐和行李寄存，联系我 zeta@example.invalid');
    assert.equal(calls.length,1);
    assert.equal(calls[0].path,'/work/32');
    assert.doesNotMatch(JSON.stringify(calls),/Zeta|718|请问早餐和|example|@|我叫|手机号|passport/i);
    assert.equal(v.qa.model_source,'mock');
    assert.equal(v.qa.needHandoff,false);
    assert.doesNotMatch(JSON.stringify(v),/23:50|999房|免费升房/);
    assert.match(v.answer,/07:00/);
    assert.equal((await guest.call('tickets')).total,0);
  },{env:{SAIG_AI_WORK_URL:'http://127.0.0.1:'+server.address().port}});
});

test('中英改口按物品计量，房间补充和移除单项保留其余明确事项',async()=>{
  await withServer(async(url,get)=>{
    const guest=client(url,get,'1');
    const first=await guest.chat('请送两瓶水和毛巾');
    assert.match(first.handoffSummary,/2瓶饮用水/);
    assert.doesNotMatch(first.handoffSummary,/2条毛巾/);
    await guest.ask('房间号是302');
    const rest=await guest.ask('不要毛巾，改成两个枕头');
    assert.match(rest.qa.handoffSummary,/302房.*2瓶饮用水.*2个枕头/);
    assert.doesNotMatch(rest.qa.handoffSummary,/毛巾/);
    await guest.ask('再来两双拖鞋');
    const changed=await guest.ask('改成一双');
    assert.match(changed.qa.handoffSummary,/2瓶饮用水.*2个枕头.*1双拖鞋/);
    await guest.ask('Room 518, two towels please',{resetContext:true});
    assert.match((await guest.chat('No, make it three')).handoffSummary,/Room 518.*3 towels/);
    assert.match((await guest.ask('Actually, one towel instead')).qa.handoffSummary,/1 towel$/);
    assert.equal((await guest.call('tickets')).total,0);
  });
});

test('未说明的具体费用、过夜寄存与接机只作为待核项，申请时间保留至提交',async()=>{
  await withServer(async(url,get)=>{
    const guest=client(url,get,'2');
    await guest.ask('请问退房时间');
    await guest.ask('可以晚一点吗？');
    const later=await guest.chat('Can I stay until 3:30 pm?');
    assert.match(later.handoffSummary,/15:30/);
    await guest.ask('需要多少钱？');
    const preview=await guest.ask('请帮忙转前台');
    assert.match(preview.qa.handoffSummary,/延迟退房.*15:30.*费用/);
    assert.match(preview.answer,/尚未发送/);
    const submitted=await guest.ask('请转给前台',{auto_execute:true});
    assert.equal(submitted.ticket.contextSummary,preview.qa.handoffSummary);
    assert.doesNotMatch(JSON.stringify(submitted.qa),/尚未发送|not been submitted|Nothing has been submitted/);
    assert.equal(submitted.qa.transferPreview,false);
    assert.match((await guest.chat('能否寄存行李')).answer,/免费寄存/);
    const duration=await guest.ask('能寄过夜吗？');
    assert.equal(duration.qa.matched,false);
    assert.doesNotMatch(duration.answer,/24 小时|免费寄存/);
    const fee=await guest.chat('Will there be a fee?');
    assert.doesNotMatch(fee.answer,/free|complimentary/i);
    assert.match(fee.handoffSummary,/overnight/);
    const pickup=await guest.ask('早餐几点？另外有免费接机吗？');
    assert.match(pickup.answer,/07:00/);
    assert.match(pickup.qa.handoffSummary,/是否提供接机/);
    assert.doesNotMatch(pickup.qa.handoffSummary,/过夜|延迟退房/);
    const check=await guest.ask('转人工');
    assert.match(check.qa.handoffSummary,/接机/);
    assert.equal((await guest.call('tickets')).total,1);
  });
});

test('先前转交卡片不会带入后续客需，多工单按事项查进度且不重复新建',async()=>{
  await withServer(async(url,get)=>{
    const guest=client(url,get,'3'), desk=client(url,get);
    const repair=await guest.ask('Room 407 AC is not working');
    const preview=await guest.ask('Please tell reception');
    await guest.ask('帮我送水到555房，另加一个枕头');
    const {ticket}=await guest.call('handoff',{guestNote:'Please tell reception',contextSummary:preview.qa.handoffSummary},201);
    assert.equal(ticket.room,'407');
    assert.equal(ticket.ticket_priority,repair.ticket_priority);
    assert.equal(ticket.ticket_priority,'P1');
    assert.doesNotMatch(JSON.stringify(ticket),/555|枕头/);
    const path='handoff/'+ticket.id+'/';
    await desk.call(path+'accept',{});
    await desk.call(path+'reply',{reply:'工程人员正在检查。'});
    const next=await guest.ask('房间407需要两条毛巾',{auto_execute:true});
    const selected=await guest.ask('空调报修处理好了吗？',{auto_execute:true});
    assert.equal(selected.qa.progress.id,ticket.id);
    assert.match(selected.answer,/工程人员/);
    assert.equal((await guest.chat('Any updates?')).progress.id,next.ticket.id);
    assert.equal((await guest.chat('毛巾送到了吗？')).progress.id,next.ticket.id);
    assert.equal((await guest.chat('婴儿床送到了吗？')).progress,null);
    assert.equal((await desk.call('tickets')).total,2);
  });
});
