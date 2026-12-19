// EventSource 处理一般断线。主动恢复已关闭的连接、静默断流和从后台恢复的页面。
export function eventStream(url, receive) {
  let source, timer, last;
  function open() {
    source?.close();
    clearTimeout(timer);
    last = Date.now();
    source = new EventSource(url());
    for (const type of ['hello', 'menu', 'order', 'orders_sync', 'judgement', 'ping']) {
      source.addEventListener(type, e => {
        if (e.target !== source) return;
        last = Date.now();
        if (type !== 'ping') receive(type, JSON.parse(e.data));
      });
    }
    source.onerror = () => {
      receive('state', false);
      if (source.readyState === EventSource.CLOSED) timer = setTimeout(open, 2000);
    };
  }
  function check() {
    if (Date.now() - last > 35000) {
      receive('state', false);
      open();
    }
  }
  const watcher = setInterval(check, 5000);
  open();
  return {
    open, check,
    close() { clearInterval(watcher); clearTimeout(timer); source.close(); },
  };
}

// 反代不转发业务 Cookie。凭证随请求头发送，绝不拼进口令或桌码地址。
export function authorizedStream(url,headers,receive) {
  let current,retry,last;
  async function open() {
    current?.abort();
    clearTimeout(retry);
    last=Date.now();
    const controller=current=new AbortController();
    try {
      const res=await fetch(url(),{headers:headers(),signal:controller.signal,credentials:'omit',cache:'no-store'});
      if (!res.ok) throw Error();
      const reader=res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer='';
      while(!controller.signal.aborted) {
        const {value,done}=await reader.read();
        if (done)break;
        last=Date.now();
        const events=(buffer+value).replaceAll('\r\n','\n').split('\n\n');
        buffer=events.pop();
        for (const message of events) {
          const type=message.match(/^event: (.+)$/m)?.[1];
          if(type && type!=='ping' && !controller.signal.aborted) receive(type,JSON.parse(message.match(/^data: (.+)$/m)[1]));
        }
      }
    } catch { /* 断流后重新获取服务端快照。 */ }
    if(!controller.signal.aborted){receive('state',false);retry=setTimeout(open,1800);}
  }
  function check(){if(Date.now()-last>35000)open();}
  const heartbeat=setInterval(check,5000);
  open();
  return {open,check,close(){current?.abort();clearTimeout(retry);clearInterval(heartbeat);}};
}
