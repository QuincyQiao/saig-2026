(function() {
  const key=()=>typeof crypto.randomUUID==='function'?crypto.randomUUID():
    Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
  const make=(tag,txt)=>{const e=document.createElement(tag);if(txt)e.textContent=txt;return e;};
  let queue=Promise.resolve();
  function confirm(title,details,proceed='确认继续'){
    queue=queue.then(()=>new Promise(resolve=>{
      const dialog=make('dialog'),head=make('h2',title),desc=make('p',details);
      const actions=make('div'),cancel=make('button','暂不继续'),submit=make('button',proceed);
      dialog.className='operation-review';
      dialog.setAttribute('aria-label',title);
      dialog.style.cssText='position:fixed;inset:0;margin:auto;width:min(410px,92vw);max-height:90dvh;height:fit-content;padding:26px;box-sizing:border-box;border:1px solid #cabead;background:#fffaf1;color:#28231f;border-radius:10px;box-shadow:0 22px 100px #1e171434;overflow:auto';
      head.style.cssText='font:600 23px/1.5 "Songti SC",serif;margin:0';
      desc.style.cssText='font:15px/1.8 system-ui;margin:14px 0 25px;overflow-wrap:anywhere;white-space:pre-wrap';
      actions.style.cssText='display:flex;justify-content:flex-end;gap:12px;flex-wrap:wrap';
      for(const b of [cancel,submit]){b.type='button';b.style.cssText='font:500 14px/1 system-ui;border:1px solid #ccbda9;border-radius:6px;min-height:44px;padding:0 14px;cursor:pointer;background:#fffdf8;color:#28231f';}
      submit.style.background='#234b45';submit.style.color='#fff';
      actions.append(cancel,submit);dialog.append(head,desc,actions);
      document.body.append(dialog);
      dialog.onclose=()=>{const ok=dialog.returnValue==='yes';dialog.remove();resolve(ok)};
      cancel.onclick=()=>dialog.close();submit.onclick=()=>dialog.close('yes');
      dialog.showModal();
    }));
    return queue;
  }
  async function send(url,options,detail,id=key()) {
    const headers=new Headers(options.headers);
    headers.set('Idempotency-Key',id);
    const request=()=>fetch(url,{...options,headers});
    const response=await request();
    if(!response.ok || !response.headers.get('Content-Type')?.includes('json'))return response;
    const result=await response.clone().json();
    if(!result.pending||!result.approvalId)return response;
    if(!await confirm('人工审批',detail,'审批并继续'))throw Error('本次操作未执行');
    headers.set('X-Approval-Id',result.approvalId);
    return request();
  }
  window.MoyiWork={key,confirm,send};
  async function init(){
    const host=document.querySelector('[data-approval]');
    if(!host||/\/verify(\/|$)/.test(location.pathname)||new URLSearchParams(location.search).get('view')==='verify')return;
    const input=make('input'),wrap=make('label');
    input.type='checkbox';input.setAttribute('role','switch');input.id='manual-review';
    input.style.cssText='width:17px;height:17px;margin:0;accent-color:#8a3124';
    wrap.style.cssText='display:inline-flex;align-items:center;gap:6px;min-height:44px;white-space:nowrap;cursor:pointer;font:500 13px/1.5 system-ui';
    wrap.title='仅增加审批。授权、发布、本人同意始终需要单独确认。';
    wrap.append(input,'需人工审批');host.append(wrap);input.disabled=true;
    const sync=async change=>{
      input.disabled=true;
      try {
        const opts=change?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({requireApproval:input.checked})}:{cache:'no-store'};
        const response=await fetch('./api/workflow/policy',opts),result=await response.json();
        if(!response.ok||!result.ok)throw Error();
        input.checked=result.requireApproval;
        input.disabled=false;
      }catch{
        if(change)input.checked=!input.checked;
        const retry=make('button','重新读取审批设置');
        retry.type='button';wrap.after(retry);retry.onclick=()=>{retry.remove();sync(false)};
      }
    };
    input.onchange=()=>sync(true);
    await sync(false);
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();

(async()=>{
  const form=document.getElementById('staff-auth');
  const api=async(route,body)=>{
    const r=await fetch('./api/enterprise/'+route,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{cache:'no-store'});
    return r.json();
  };
  if(form) {
    form.onsubmit=async e=>{
      e.preventDefault();
      const btn=form.querySelector('button'),msg=form.querySelector('[role=alert]');
      btn.disabled=true;
      try {
        const result=await api('login',{pin:form.elements.pin.value});
        if(result.authenticated && result.staff?.role==='curator') location.reload();
        else msg.textContent='登录未完成，请检查值守口令或稍后再试。';
      } catch { msg.textContent='连接中断，请重试。'; }
      finally {form.reset();btn.disabled=false;}
    };
    return;
  }
  const host=document.querySelector('[data-staff-actions]');
  if(!host || location.search.includes('view=verify') || /\/verify(?:\/|$)/.test(location.pathname))return;
  try {
    const info=await api('session');
    if(!info.commercialMode || !info.authenticated)return;
    const button=document.createElement('button');
    button.type='button';button.textContent='退出值守';button.className='staff-exit';
    button.onclick=async()=>{
      const result=await api('logout',{}).catch(()=>null);
      if(result?.ok)location.reload();
      else button.textContent='退出失败，请重试';
    };
    host.append(button);
  } catch {}
})();
