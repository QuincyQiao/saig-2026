// 共用一条后厨和店主连接，顾客使用独立的订单订阅。
import { eventStream } from './events.js';

const ports = new Set();
let stream, state, offset;
function receive(type, data) {
  if (type === 'hello' || type === 'orders_sync') {
    state = data;
    offset = data.serverTime - Date.now();
  }
  if (type === 'state' && !data) state = null;
  if (type === 'menu' && state) state.menu = data.menu;
  if (type === 'order' && state) {
    const i = state.orders.findIndex(o => o.id === data.order.id);
    if (i < 0) state.orders.push(data.order);
    else state.orders[i] = data.order;
  }
  if (type === 'judgement' && state && data?.judgement) {
    state.judgements = state.judgements || [];
    const i = state.judgements.findIndex(j => j.id === data.judgement.id);
    if (i >= 0) state.judgements[i] = data.judgement;
    else state.judgements.unshift(data.judgement);
  }
  for (const p of ports) p.postMessage({ type, data });
}

self.onconnect = e => {
  const port = e.ports[0];
  ports.add(port);
  port.onmessage = m => {
    if (m.data === 'check') stream?.check();
    if (m.data === 'refresh') stream?.open();
    if (m.data === 'bye') {
      ports.delete(port);
      port.close();
      if (!ports.size) {
        stream?.close();
        stream = state = null;
      }
    }
  };
  port.start();
  if (!stream) stream = eventStream(() => './api/events?role=shared', receive);
  else if (state) port.postMessage({ type: 'hello', data: { ...state, serverTime: Date.now() + offset } });
};
