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
