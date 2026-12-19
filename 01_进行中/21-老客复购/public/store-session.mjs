const scope=new URL('./',location.href).pathname;
const ownerKey=scope+'owner/session';
export const freshKey=()=>Array.from(crypto.getRandomValues(new Uint32Array(6)),n=>n.toString(16).padStart(8,'0')).join('');
const ids=new Map();
let role, memberId;
export const rememberCard=(id,key)=>localStorage.setItem(scope+'card/'+id,key);
export function apiRequest(input,options={}) {
  const url=new URL(input,location.href);
  if (url.origin!==location.origin || !url.pathname.startsWith(scope+'api/')) throw new Error('链接不在本店服务范围内');
  const headers=new Headers(options.headers);
  const isOwner=role==='merchant'||role==='stage';
  const token=isOwner && sessionStorage.getItem(ownerKey);
  if(token)headers.set('Authorization','Bearer '+token);
  headers.set('X-Store-Role',role);
  if (role==='customer' && memberId) {
    const key=localStorage.getItem(scope+'card/'+memberId);
    if(key)headers.set('X-Member-Key',key);
  }
  const method=options.method || 'GET', mutable=method!=='GET' && !url.pathname.endsWith('/owner/session');
  let key;
  if (mutable) {
    key=[method,url.pathname,options.body,token || role].join(' ');
    if(!ids.has(key))ids.set(key,freshKey());
    headers.set('Idempotency-Key',ids.get(key));
  }
  return fetch(url,{...options,headers,cache:'no-store'}).then(res=>{
    if(key && res.status<500)ids.delete(key);
    if(res.status===401 && token && !url.pathname.endsWith('/owner/session')) {
      sessionStorage.removeItem(ownerKey);
      location.reload();
    }
    return res;
  });
}
window.saigStoreRequest=apiRequest;

// Native EventSource cannot attach the shop or card credential. Keep it out of URLs.
export class StoreEvents extends EventTarget {
  constructor(url) {
    super();
    this.url=url;
    this.controller=new AbortController();
    this.readyState=0;
    this.open();
    window.addEventListener('pagehide',()=>this.close(),{once:true});
  }
  close(){this.controller.abort();this.readyState=2;clearTimeout(this.retry);}
  async open(){
    const signal=this.controller.signal;
    try{
      const r=await apiRequest(this.url,{signal,headers:{Accept:'text/event-stream'}});
      if(!r.ok){if(r.status===403||r.status===401)this.close();throw new Error('无法读取此门店');}
      this.readyState=1;
      const reader=r.body.pipeThrough(new TextDecoderStream()).getReader();
      let text='';
      while(!signal.aborted) {
        const {value,done}=await reader.read();
        if(done)break;
        text+=value;
        const batch=text.split(/\r?\n\r?\n/);
        text=batch.pop();
        for(const frame of batch) {
          const name=/^event:\s*(.+)$/m.exec(frame)?.[1];
          const data=/^data:\s*(.+)$/m.exec(frame)?.[1];
          if(name&&data)this.dispatchEvent(new MessageEvent(name,{data}));
        }
      }
    } catch {}
    if(signal.aborted)return;
    this.readyState=0;
    this.onerror?.();
    this.retry=setTimeout(()=>this.open(),1800);
  }
}

export async function allowView(view,id,guestHref) {
  role=view;memberId=id;
  if(role==='customer'||role==='enroll')return true;
  const state=await apiRequest('./api/owner/session').then(r=>r.json()).catch(()=>null);
  if(!state?.active) {
    document.body.classList.add('owner-locked');
    const form=document.createElement('form');
    form.className='owner-door';
    form.innerHTML=`<div class="owner-panel"><div>陶仙居 · 店主工作台</div><h1>解锁门店</h1>
      <label>店主口令<input id="ownerPin" type="password" autocomplete="current-password" maxlength="64" required autofocus></label>
      <p role="alert">${state?'':'未能连接门店，请刷新后重试'}</p>
      <button type="submit">进入工作台</button><a href="${guestHref}">我是顾客</a></div>`;
    document.body.appendChild(form);
    form.onsubmit=async e=>{
      e.preventDefault();
      const response=await apiRequest('./api/owner/session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({pin:form.querySelector('input').value})}).then(r=>r.json()).catch(()=>null);
      if(response?.token){
        sessionStorage.setItem(ownerKey,response.token);
        location.reload();
      }else form.querySelector('p').textContent=response?.reason || '解锁失败，请重试';
    };
    return false;
  }
  if (state.locked && !new URLSearchParams(location.search).has('embed')) {
    const b=document.createElement('button');
    b.className='store-lock btn btn-secondary btn-sm';
    b.textContent='锁定';
    b.onclick=async()=>{
      await apiRequest('./api/owner/session',{method:'DELETE'}).catch(()=>{});
      sessionStorage.removeItem(ownerKey);
      location.reload();
    };
    window.addEventListener('store-loaded',()=>{
      const target=[...document.querySelectorAll('.stage-actions,.stage-header-actions,.merchant-actions,.top-actions,.stage-top-actions,.header-actions,.stage-toolbar,.merchant-head-actions,.topbar-actions')].find(el=>el.checkVisibility());
      if(target)target.appendChild(b);
      else document.body.appendChild(b);
    },{once:true});
  }
  document.addEventListener('click',async e=>{
    const anchor=e.target.closest('a[download]');
    if(!anchor || !new URL(anchor.href).pathname.startsWith(scope+'api/export'))return;
    e.preventDefault();
    const r=await apiRequest(anchor.href);
    if(!r.ok)return;
    const url=URL.createObjectURL(await r.blob());
    const a=document.createElement('a');a.href=url;a.download=anchor.download || (anchor.href.endsWith('.md')?'评价台账.md':anchor.href.includes('repurchase')?'复购明细.csv':'门店台账.csv');
    a.click();
    setTimeout(()=>URL.revokeObjectURL(url),10000);
  });
  return true;
}
export function enableWorkspace() {
  window.saigStoreLoaded=true;
  window.dispatchEvent(new Event('store-loaded'));
}
