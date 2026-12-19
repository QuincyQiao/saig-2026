// A match is a reservation. Only the escrow service can settle a completed job.
import {createHash} from 'node:crypto';
import {HttpError,PENDING_TTL_MS} from './engine.mjs';
import {MAX_ROUNDS} from './domain.mjs';
import {parseRequestText,toMin} from './parse.mjs';
import {guardRequestText} from './guard.mjs';

const digest=s=>createHash('sha256').update(s).digest('hex');
export const candidateRole=sid=>'candidate-'+sid;
export const isCandidate=s=>s?.role.startsWith('candidate-');
const pending=r=>r.rounds.at(-1)?.candidates.filter(c=>c.status==='pending')||[];

export function projected(r){
  const {id,text,categoryName,buildingName,window,points,status,createdAt}=r;
  return {id,text,categoryName,buildingName,window,points,status,createdAt,
    rounds:r.rounds.map(d=>({no:d.no,levelName:d.levelName,candidates:d.candidates.map(c=>({status:c.status}))})),
    matched:r.matched&&{name:r.matched.name,round:r.matched.round},
    pilot:r.pilot&&{manual:r.pilot.manual,phase:r.pilot.phase,until:r.pilot.until}};
}
export function assignment(engine,broadcast,room){
  const inFlight=new Map();
  function emit(r,type='round_dispatched'){
    const last=r.rounds.at(-1);
    broadcast(type,{requestId:r.id,requestStatus:r.status,roundNo:last?.no,studentId:r.matched?.studentId,
      releasedIds:last?.candidates.filter(c=>c.status==='released').map(c=>c.studentId)||[]});
  }
  function dispatch(r){
    const p=r.pilot;
    if(r.status!=='open'||pending(r).length)return;
    if(r.rounds.length>=MAX_ROUNDS){
      r.status='exhausted';p.phase='done';engine.save();emit(r);return;
    }
    let round;
    try{({round}=engine.dispatchRound(r.id,p.cap,{expectRound:r.rounds.length+1}))}
    catch(e){if(e.status!==409||r.status!=='exhausted')throw e;p.phase='done';engine.save();emit(r);return}
    p.phase=p.manual?'waiting':'checking';p.until=Date.parse(round.at)+(p.manual?PENDING_TTL_MS:530);
    engine.save();emit(r);
  }
  function pause(r){
    if(r.status!=='open'||!r.pilot)throw new HttpError(409,'本单已经结束，不能改动。');
    r.pilot.manual=true;
    r.pilot.phase='waiting';r.pilot.until=Date.parse(r.rounds.at(-1).at)+PENDING_TTL_MS;
    delete r.pilot.proposal;engine.save();emit(r);
    return r;
  }
  function setAuto(sid,on){
    const st=engine.state.students.find(row=>row.id===sid);
    if(!st||typeof on!=='boolean')throw new HttpError(400,'请设置自己的接单方式。');
    st.requireManual=!on;
    // An opt-out takes effect even in the three-second withdrawal period.
    // Turning it back on never changes an invitation already held for review.
    if(!on)for(const r of engine.state.requests){
      if(r.status==='open'&&r.pilot?.proposal===sid&&!r.pilot.manual)pause(r);
    }
    engine.save();
    return {automatic:on};
  }
  function tick(r,now=Date.now()){
    const p=r.pilot;
    if(!p||r.status!=='open')return;
    const last=r.rounds.at(-1);
    if(!last||!pending(r).length)return dispatch(r);
    if(now<p.until)return;
    if(p.manual){
      for(const c of pending(r))engine.respond(r.id,c.studentId,'timeout');
      return dispatch(r);
    }
    if(p.phase==='grace'){
      const c=pending(r).find(x=>x.studentId===p.proposal);
      const st=c&&engine.state.students.find(s=>s.id===c.studentId);
      if(!st||st.requireManual||st.dnd)return pause(r);
      p.phase='done';delete p.until;
      engine.respond(r.id,c.studentId,'accept');
      return emit(r,'candidate_responded');
    }
    // Only the invited profile's own settings and this request apply here.
    for(const c of pending(r)){
      const st=engine.state.students.find(x=>x.id===c.studentId);
      const {distance,willing,timeFrac,timeGap}=c.raw;
      c.minPoints=Math.max(1,Math.ceil(distance/440)+Math.round((1-willing)*3));
      const ok=!st.dnd&&c.score>=p.minFit&&willing>=0.45&&timeFrac>0&&timeGap===0&&r.points>=c.minPoints;
      if(ok){
        if(st.requireManual)return pause(r);
        p.phase='grace';p.proposal=c.studentId;p.until=now+3000;
        engine.save();emit(r);return;
      }
      c.replyReason=st.dnd?'已开启免打扰':willing<0.45?'意愿不足':timeFrac<=0||timeGap>0?'空闲时间不覆盖':r.points<c.minPoints?'低于接单积分条件':'未达到预设匹配分';
      engine.respond(r.id,c.studentId,'decline');
    }
    dispatch(r);
  }

  // New requests are keyed before the asynchronous language parser runs.
  // Retries join the same pending job, including after a lost HTTP response.
  async function create(body,seat,handler){
    const input={...body};
    const key=String(body.idempotencyKey||'');
    if(!/^[\w-]{12,90}$/.test(key))throw new HttpError(400,'请从发单页面重新提交。');
    if(seat.role==='requester'){
      if(input.requesterId&&input.requesterId!==seat.target)throw new HttpError(403,'只能以本人身份发出求助。');
      input.requesterId=seat.target;
    }
    const text=String(input.text||'').trim(),local=parseRequestText(text);
    if(!text||text.length>200||!guardRequestText(text).ok)throw new HttpError(400,'仅限虚构校园互助，请移除联系方式、门牌和真实支付内容。');
    if(local.conflict)throw new HttpError(400,local.conflict)
    if(body.end&&local.window.source.includes('截止')&&toMin(body.end)>toMin(local.window.end))throw new HttpError(400,'手填结束时间晚于原话中的截止时间，请先核对。')
    if(local.points!=null&&body.points!=null&&Number(body.points)!==local.points)throw new HttpError(400,'文字和填写的积分不一致，请先核对。');
    input.points=Number(body.points??local.points??10);
    if(!Number.isInteger(input.points)||input.points<1||input.points>50)throw new HttpError(400,'限 1 至 50 个虚拟积分。');
    if((body.start&&!body.end)||(!body.start&&body.end)||(body.start&&!(toMin(body.start)<toMin(body.end))))throw new HttpError(400,'请完整填写同一天的起止时间。');
    if(!input.category&&local.category)input.category=local.category;
    if(!input.building&&local.building)input.building=local.building;
    if(!input.start&&local.window.source.startsWith('文本')){input.start=local.window.start;input.end=local.window.end}
    if(!input.building&&/(?:薄荷|云杉|青柚|星湖)苑?\s*\d+栋/.test(text))throw new HttpError(400,'没有找到这个虚拟楼栋，请从地点列表中选择。');
    const minFit=Number(input.minFit??60),cap=Number(input.maxCandidates??3);
    if(!Number.isInteger(minFit)||minFit<0||minFit>100||!Number.isInteger(cap)||cap<1||cap>3)throw new HttpError(400,'每轮限 1 至 3 人，匹配分须在 0 至 100 之间。');
    const receipt=digest(key),fingerprint=digest(JSON.stringify([seat.role,input]));
    const prev=engine.state.requests.find(x=>x.pilot?.receipt===receipt);
    const queued=inFlight.get(receipt);
    if((prev&&prev.pilot.fingerprint!==fingerprint)||(queued&&queued.fingerprint!==fingerprint))throw new HttpError(409,'同一笔求助的信息已改变，请重新检查。');
    if(prev)return {request:prev,replayed:true};
    if(queued)return queued.work;
    if(input.requireManual!==undefined&&typeof input.requireManual!=='boolean')throw new HttpError(400,'请选择本次接单方式。');
    // Legacy phone requests did not transmit a preference. Do not reinterpret them.
    const manual=input.requireManual??(seat.role==='requester');
    input.pilot={receipt,fingerprint,manual,cap,minFit,phase:'checking',until:0};
    const work=handler(input).then(result=>{dispatch(result.request);return result});
    inFlight.set(receipt,{fingerprint,work});
    try{return await work}finally{inFlight.delete(receipt)}
  }
  function respond(b,seat,fn){
    const r=engine.getRequest(b.requestId),sid=engine.resolveStudentId(b.studentId);
    const c=r.rounds.at(-1)?.candidates.find(x=>x.studentId===sid);
    if(!c||!['accept','decline'].includes(b.action))throw new HttpError(403,'请本人选择接单或婉拒。');
    if(seat.role==='desk'&&seat.linked.includes(candidateRole(sid)))throw new HttpError(403,'请在对应手机回复。');
    if(isCandidate(seat)&&(r.id!==seat.target.requestId||sid!==seat.target.studentId))throw new HttpError(403,'只能回复收到的本人邀请。');
    const status=b.action==='accept'?'accepted':'declined';
    if(c.status===status)return {request:r,round:r.rounds.at(-1),candidate:c,replayed:true};
    if(r.pilot&&!r.pilot.manual)throw new HttpError(409,'请先转为本人确认，再回复。');
    if(b.action==='accept'&&engine.state.students.find(s=>s.id===sid)?.dnd)throw new HttpError(409,'请先关闭免打扰。');
    const result=fn();
    if(r.pilot){
      if(r.status!=='open'){r.pilot.phase='done';delete r.pilot.until;engine.save()}
      else if(!pending(r).length)dispatch(r);
    }
    return result;
  }
  return {tick,create,pause,respond,setAuto};
}
