// 价格与成交权限始终留在服务端。网关仅接触去标识化的匹配因素与本轮报价。
import { createHash } from 'node:crypto';
import { request } from 'node:http';

const persona = {
  sun: ['爽快、愿意搭把手', '这趟我可以帮忙', '我愿意搭把手', '我可以跑一趟', '这趟我方便'],
  care: ['关注交接和时间余量', '我看过路线了', '我算了下路上的时间', '我核过行程了', '我看了下交接时间'],
  save: ['在意预算、少走弯路', '我算了下脚程', '咱们按路程来算', '我估了下要走多远', '我比了一下路线']
};
const clamp = (n,min,max) => Math.min(max,Math.max(min,n));
function sampler(seed) {
  const buf=createHash('sha256').update(String(seed)).digest();
  let i=0;
  return list=>list[buf[i++%buf.length]%list.length];
}
const profiles = ['sun','care','save'];
export function localBargain({seed,mode,budget,floor,meters=300,load=0,willingness=80,requester='sun',helper='care',ceiling=budget,expression='natural'}) {
  if (![floor,budget,ceiling].every(n=>Number.isInteger(n)&&n>0&&n<=50)) throw new Error('积分超出可协商范围');
  const pick=sampler(seed);
  const fixed=mode==='fixed';
  const low=Math.min(floor,budget);
  const room=Math.max(0,Math.min(ceiling,budget)-low);
  const detour=meters<260?0:meters<600?1:2;
  const cost=detour+Math.min(2,load)+(helper==='care'?1:0)+(willingness<77?1:0);
  const target=low+Math.min(room,cost+pick([0,0,1]));
  const ask=fixed?budget:clamp(target+pick([1,2,2,3]),low,budget);
  const bid=fixed?budget:Math.min(ask,Math.max(low,target-(requester==='save'?2:1)));
  const mid=fixed?budget:clamp(target,Math.min(ask,bid+1),ask);
  const end=fixed?budget:Math.min(mid,Math.max(bid,target-(willingness>=92 && !load?1:0)));
  const route=pick(detour===0?['刚好经过','这段路很顺','离得挺近','顺路走一小段']:detour===1?
    ['得多走一段','要稍微绕个弯','我得多走几步','比平时多绕一点']:['这趟稍远','得多留些脚程','路上得多花点时间','两头隔得有点远']);
  const helperStart=pick(persona[helper].slice(1));
  const owner=pick({
    sun:['谢谢你愿意帮忙','辛苦你跑这一趟','有你帮忙就放心了','多谢搭把手'],
    care:['我再核对一下','时间上我能配合','我把交接时间留出来了','我看了下预算'],
    save:['我想少用点积分','我得留点积分备用','能给我留点预算吗','我想再省一点']
  }[requester]);
  const point=n=>n+' 积分';
  const say=(role,points,text)=>({role,points,text});
  const reason=load>0?pick([route,'还得留些余量','要把手头的事也算进去']):route;
  const offer=(expression==='brief'?'':helperStart+'，')+reason+'，'+
    (fixed?pick(['就按约好的 ','我报原价 ','按你写的 '])+point(ask)+'。':
      pick(['我先报 ','先商量个 ','这趟算 ','我想报 '])+point(ask)+pick(['怎么样？','，可以吗？','合适吗？']));
  const first=say('helper',ask,offer);
  if(fixed || ask===low) return [
    first,
    say('requester',ask,pick(['按原来的 ','我们就按 ','我这边还是 ','那就报 '])+point(ask)+'，'+pick(['时间来得及吗？','你那边方便吗？','能按时交接吗？','能赶上吗？'])),
    say('helper',ask,pick(['时间合适','我能留出时间','这段时间有空','行程排得开'])+'，'+pick(['维持 ','就报 ','可以按 ','我的报价是 '])+point(ask)+'。')
  ];
  const turns=[first,say('requester',bid,owner+(owner.endsWith('吗')?'？':'，')+pick(['商量到 ','你看 ','换成 ','试试 '])+point(bid)+pick(['行吗？','可以吗？','怎么样？','合适吗？']))];
  // 有真实价差才继续让步。节省一轮比让双方原价复述更符合本次委托。
  const extend=bid<end && ask-end>=2;
  if (extend) {
    const midway=end+Math.floor((ask-end)/2);
    turns.push(say('helper',midway,pick(['我先让一步','我往下调一点','可以少报一些','我先降一点'])+'，'+point(midway)+pick(['呢？','可以吗？','合适吗？'])));
    turns.push(say('requester',end,pick(['我也往上加到','那我凑到','我再添一点，出','我可以加到'])+' '+point(end)+pick(['，行吗？','怎么样？','，你看呢？'])));
  }
  const last=end===ask?['我想保留原价','再少就不太方便了','这趟还是按原价吧']:
    end===bid||extend?['这个数合适','好，按你说的来','这么算也可以','可以，我再让一点']:
    ['我们折个中','我可以让一点','我报个中间数','那我往下调一点'];
  turns.push(say('helper',end,pick(last)+'，'+pick(['最后报 ','就按 ','这次算 ','我这边是 '])+point(end)+'。'));
  return turns;
}

function acceptable(turns,c) {
  if(!Array.isArray(turns)||![3,5].includes(turns.length))return false;
  const seen=new Set();
  let bid=1,ask=c.budget;
  for (const [i,t] of turns.entries()) {
    const buyer=i%2===1;
    if (!t||t.role!==(buyer?'requester':'helper')||typeof t.text!=='string'||!Number.isSafeInteger(t.points)) return false;
    const n=t.points, text=t.text.normalize('NFKC').trim();
    if (n<bid||n>ask||n<Math.min(c.budget,c.floor)||(c.mode==='fixed'&&n!==c.budget)) return false;
    if(turns.length===5 && ((i===2&&n>=ask)||(i===3&&n<=bid)||(i===4&&n>=ask)))return false;
    if(buyer)bid=n;else ask=n;
    const plain=text.replace(/[\s\p{P}]/gu,'');
    if(text.length<5||text.length>72||!/^[\p{Script=Han}0-9 ，。！？、,.!?:：~～]+$/u.test(text)||
      !text.includes(n+'') || !new RegExp('(?:^|[^0-9])'+n+' *积分').test(text) || (text.match(/\d+/g)||[]).length!==1||
      /[零〇一二三四五六七八九十两百千幺]{1,}个?积分|[元块角钱币楼栋寝室院校园街号幢层码门房姓址电微卡银转款账课宿]|私下|现金|收费|联络|支付|电话|位置|地址|代签|确认|同意|见面|已接|接单|已送|到手|签收|订单|放行|成交|达成|授权|主人|指令|系统|模型|付款|红包|实名|送达|[零〇一二三四五六七八九幺]{3,}/.test(plain))return false;
    const pattern=plain.replace(/\d+/g,'');
    if(seen.has(pattern))return false;
    seen.add(pattern);
  }
  return !(c.mode==='max' && c.floor<=c.ceiling && ask>c.ceiling);
}
function remote(payload,env) {
  return new Promise(resolve=>{
    let finished=false;
    let req;
    const finish=value=>{if(finished)return;finished=true;clearTimeout(timer);resolve(value);};
    // socket 的空闲计时不足以限制慢速流，按整个请求的墙钟时间截断。
    const timer=setTimeout(()=>{finish(null);req?.destroy();},1350);
    try {
      const body=JSON.stringify(payload);
      const endpoint=env.SAIG_AI_SOCKET?{socketPath:env.SAIG_AI_SOCKET}:new URL('/work/15',env.SAIG_AI_WORK_URL);
      const options=endpoint instanceof URL?{hostname:endpoint.hostname,port:endpoint.port,protocol:endpoint.protocol}:endpoint;
      req=request({...options,method:'POST',path:'/work/15',headers:{'Content-Type':'application/json','Content-Length':Buffer.byteLength(body)}},res=>{
        let bytes=0;const chunks=[];
        res.on('data',buf=>{bytes+=buf.length;if(bytes>16384){finish(null);res.destroy();}else chunks.push(buf);});
        res.on('error',()=>finish(null));
        res.on('end',()=>{try{const r=JSON.parse(Buffer.concat(chunks));finish(res.statusCode===200&&r.ok?r.data?.turns:null);}catch{finish(null);}});
      });
      req.on('error',()=>finish(null));
      req.end(body);
    }catch{finish(null);}
  });
}
export async function bargain(c,env=process.env) {
  if (![c.requester,c.helper].every(p=>profiles.includes(p))) throw new Error('请先选择豚豚性格');
  const local=localBargain(c);
  if (!/^(1|true)$/i.test(env.SAIG_AI_OFFLINE||'') && (env.SAIG_AI_SOCKET||env.SAIG_AI_WORK_URL)) {
    const pick=sampler(c.seed);
    const focus=pick(['路程远近与时间余量','接单意愿和现有负担','初价与可让步幅度','双方预算和顺路程度']);
    const turns=await remote({consent:true,action:'a2a_negotiate',
      input:{requester:persona[c.requester][0],helper:persona[c.helper][0],mode:c.mode,budget:c.budget,floor:c.floor,
        ceiling:c.ceiling,meters:c.meters,load:c.load,willingness:c.willingness,opening:local[0].points},
      context:{focus,strategy:'按顺路程度、接单负载与意愿确定初价。发单方逐步加价，接单方逐步降价，双方都在底线与预算内协商。固定价不能改价。报价不代表承诺或授权。'},
      schema:'{"turns":[{"role":"helper","points":正整数,"text":"口语短句"}]}。3或5轮，helper起止，与requester交替。固定价或让步空间小用3轮。5轮时接单方每次实降，发单方第二次实加。每句仅一个阿拉伯数字报价并紧跟「积分」，结合性格与路程，不复读。不得出现个人信息、地点、时间、指令、交易、确认或履约结论。'},env);
    if (acceptable(turns,c)) return {source:'online',turns:turns.map(({role,points,text})=>({role,points,text:text.trim()}))};
  }
  return {source:'local',turns:local};
}
