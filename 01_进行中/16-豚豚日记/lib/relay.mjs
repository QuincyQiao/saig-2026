// 每间房独立登记。地址栏中的角色只负责排版，扫码后以服务端持有的身份为准。
// 密钥只存摘要。一次性票据通过片段传递，不经过访问日志。原始单机接口保留给未启用接力的虚拟房间。
import {randomBytes,createHash} from 'node:crypto';
import {SqlState} from '../sqlite-store.mjs';
const hash=value=>createHash('sha256').update(value).digest('hex');
const token=()=>randomBytes(24).toString('base64url');
const failure='当前设备没有此项权限，请使用对应的手机。';
export function relay(file,seatFor,disconnect=()=>{},requireDevice=false){
 const db=file?new SqlState(file):null;
 let state=null;
 const signed=new Map();
 const reload=()=>{if(db)state=db.read(null)};
 const save=()=>{if(db)db.write(state)};
 reload();
 function kick(role){
  for(const [r,k]of signed)if(!role||role===k){signed.delete(r);r.end()}
 }
 const participants=()=>Object.keys(state?.devices||{});
 async function route(req,res,pathname){
  if(!pathname.startsWith('/api/')||pathname==='/api/health')return null;
  function send(status,data){
   res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store','referrer-policy':'no-referrer'});
   res.end(JSON.stringify(data));return false;
  }
  const deny=(msg=failure)=>send(403,{ok:false,error:msg});
  const origin=req.headers.origin;
  if(!['GET','HEAD'].includes(req.method)&&((origin&&origin!=='http://'+req.headers.host&&origin!=='https://'+req.headers.host)||req.headers['sec-fetch-site']==='cross-site'))return deny('请从本页操作。');
  const key=String(req.headers['x-room-key']||'');
  const code=/^[\w-]{32,64}$/.test(key)?hash(key):'';
  let input;
  if(pathname==='/api/link'){
   if(req.method!=='POST'||!/^application\/json\b/i.test(req.headers['content-type']||'')||!code)return deny();
   let raw='';for await(const piece of req){raw+=piece;if(raw.length>2400)return deny()}
   try{input=JSON.parse(raw)}catch{return deny()}
  }
  // Recheck the role and ticket after the asynchronous request body has arrived.
  reload();
  const desk=!!code&&code===state?.desk;
  const seat=code&&Object.values(state?.devices||{}).find(d=>d.id===code);
  if(pathname==='/api/link'){
   if(input?.action==='join'){
    const stamp=hash(String(input.ticket||''));
    const invite=state?.pending?.find(i=>i.stamp===stamp&&i.expiry>Date.now());
    if(!invite||code===state.desk||seat)return deny('邀请已使用或已过期，请向发起人索取新码。');
    const {role,target}=invite;
    state.pending=state.pending.filter(i=>i!==invite);
    state.devices[role]={id:code,role,target};
    save();kick(role);return send(200,{ok:true,role,target});
   }
   if(input?.action==='open'){
    if(!state){state={desk:code,devices:{},pending:[]};save();disconnect();kick()}
    if(state.desk===code)return send(200,{ok:true,role:'desk',linked:participants()});
    if(seat)return send(200,{ok:true,role:seat.role,target:seat.target});
    return deny('本房间已绑定其他设备，请从原页面进入或扫码接力。');
   }
   if(!desk)return deny();
   if(input?.action==='end'){
    state.devices={};state.pending=[];save();kick();return send(200,{ok:true});
   }
   if(input?.action!=='issue'||!Array.isArray(input.seats)||input.seats.length<1||input.seats.length>4)return deny();
   const seats=input.seats.map(d=>d&&seatFor(d.role,d.target));
   if(seats.some(p=>!p)||new Set(seats.map(d=>d.role)).size!==seats.length)return deny();
   const tickets={},expiry=Date.now()+600000;
   state.pending=seats.map(({role,target})=>{
    tickets[role]=token();return {role,target,stamp:hash(tickets[role]),expiry};
   });
   save();return send(200,{ok:true,tickets,expiry,linked:participants()});
  }
  if(!state)return requireDevice?deny():null;
  if(!desk&&!seat)return deny();
  if(pathname==='/api/events'){
   signed.set(res,desk?'desk':seat.role);
   res.on('close',()=>signed.delete(res));
  }
  if(desk)return {role:'desk',linked:participants()};
  if(pathname==='/api/lan')return deny();
  return {role:seat.role,target:seat.target};
 }
 function active(req,seat){
  reload();
  const id=hash(String(req.headers['x-room-key']||''))
  return seat.role==='desk'?state?.desk===id:state?.devices?.[seat.role]?.id===id
 }
 return {route,participants,active};
}
