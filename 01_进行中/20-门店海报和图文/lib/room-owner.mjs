import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

export const digest = value => createHash('sha256').update(String(value)).digest('hex');

// Demo rooms without a configured credential keep the original sample API.
// A configured room requires an owner session for every private route, including streams and downloads.
export function ownerSession(pin) {
  const locked=Boolean(pin), sessions=new Map();
  const expected=Buffer.from(digest(pin),'hex');
  const token=req=>String(req.headers.authorization || '').replace(/^Bearer /,'');
  function active(req) {return !locked || (sessions.get(digest(token(req))) || 0)>Date.now();}
  const attempts=new Map();
  function session(req,body={}) {
    const now=Date.now();
    if(req.method==='GET')return {status:200,locked,active:active(req)};
    if(req.method==='DELETE') {
      sessions.delete(digest(token(req)));
      return {status:200,locked,active:false};
    }
    if(!locked || req.method!=='POST')return {status:405,locked,active:false};
    const ip=req.socket?.remoteAddress || 'local';
    const last=(attempts.get(ip)||[]).filter(t=>now-t<60000);
    if(last.length>=12)return {status:429,locked,active:false,reason:'尝试次数较多，请稍后再试'};
    if(!timingSafeEqual(expected,Buffer.from(digest(body.pin || ''),'hex'))) {
      attempts.set(ip,[...last,now]);
      return {status:401,locked,active:false,reason:'店主口令不正确'};
    }
    attempts.delete(ip);
    const secret=randomBytes(32).toString('base64url');
    for(const [key,expiry] of sessions) if(expiry<=now)sessions.delete(key);
    sessions.set(digest(secret),now+12*3600*1000);
    return {status:200,locked:true,active:true,token:secret};
  }
  return {active,session,locked};
}

