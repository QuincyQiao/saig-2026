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
