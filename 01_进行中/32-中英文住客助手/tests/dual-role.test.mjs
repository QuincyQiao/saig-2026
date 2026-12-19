import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { withServer } from './http.mjs';

function api(url, get, headers = {}) {
  return async (route, body, status = 200) => {
    const res = await get(
      url + '/api/' + route,
      body === undefined
        ? { headers }
        : {
            method: 'POST',
            headers: { ...headers, 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          },
    );
    assert.equal(res.status, status, route);
    return res.json();
  };
}

test('健康检查返回 lan IP，/api/qrcode 与 /qr.js 零依赖可用', async () => {
  await withServer(async (url, get) => {
    const health = await (await get(url + '/api/health')).json();
    assert.equal(health.ok, true);
    assert.equal(typeof health.lan, 'string');
    assert.equal(health.demo, true);

    const qrJson = await (await get(url + '/api/qrcode?role=guest')).json();
    assert.equal(qrJson.ok, true);
    assert.match(qrJson.url, /\?role=guest$/);
    assert.match(qrJson.svg, /^<svg[^>]+viewBox="/);

    const qrJs = await get(url + '/qr.js');
    assert.equal(qrJs.status, 200);
    assert.match(qrJs.headers.get('Content-Type'), /javascript/);
    assert.match(await qrJs.text(), /SAIG_QR_SVG/);
  });
});

test('演示模式跨端协同：X-Desk-Role 可跨会话处置工单，普通住客严禁越权操作', async () => {
  await withServer(async (url, get) => {
    const sessionA = randomBytes(16).toString('hex');
    const sessionB = randomBytes(16).toString('hex');
    const guestA = api(url, get, { 'X-Guest-Session': sessionA });
    const guestB = api(url, get, { 'X-Guest-Session': sessionB });
    const desk = api(url, get, { 'X-Desk-Role': '1' });

    const created = await guestA('handoff', { guestNote: 'Please send extra towels', room: '302' }, 201);
    const id = created.ticket.id;
    assert.equal(created.ticket.ticket_priority, 'P2');

    // 住客 B 完全隔离，看不到住客 A 的工单
    assert.equal((await guestB('tickets')).total, 0);

    // 住客 A 和住客 B 均禁止调用 accept/reply/resolve/override(ticket_id)
    await guestA(`handoff/${id}/accept`, {}, 403);
    await guestA(`handoff/${id}/reply`, { reply: 'spoof' }, 403);
    await guestA(`handoff/${id}/resolve`, {}, 403);
    await guestA('ai/judge/override', { ticket_id: id, decision: 'DISPATCH_URGENT' }, 403);
    await guestB(`handoff/${id}/reply`, { reply: 'spoof' }, 403);

    // 电脑端一楼前台凭 X-Desk-Role: 1 可看全店工单并执行覆写、接单、回复、办结
    const deskList = await desk('tickets');
    assert.equal(deskList.desk, true);
    assert.equal(deskList.total, 1);

    const overridden = await desk('ai/judge/override', { ticket_id: id, decision: 'DISPATCH_URGENT' });
    assert.equal(overridden.ticket.ticket_priority, 'P1');
    assert.equal(overridden.ticket.overrides[0].actor, 'staff');

    await desk(`handoff/${id}/accept`, {});
    await desk(`handoff/${id}/reply`, { reply: 'Towels are on the way to Room 302.' });
    await desk(`handoff/${id}/resolve`, {});

    // 住客 A 手机端同步收到前台回复与办结状态
    const guestATickets = await guestA(`tickets?id=${id}`);
    assert.equal(guestATickets.total, 1);
    assert.equal(guestATickets.tickets[0].status, 'resolved');
    assert.equal(guestATickets.tickets[0].replies[0].content, 'Towels are on the way to Room 302.');
  });
});

test('生产口令模式开启时，仅凭 X-Desk-Role 伪造请求头必须返回 403', async () => {
  const token = randomBytes(24).toString('hex');
  await withServer(async (url, get) => {
    const guest = api(url, get, { 'X-Guest-Session': randomBytes(16).toString('hex') });
    const fakeDesk = api(url, get, { 'X-Desk-Role': '1' });
    const realDesk = api(url, get, { Authorization: 'Bearer ' + token });

    const { ticket } = await guest('handoff', { guestNote: 'Room 508 AC broken' }, 201);
    await fakeDesk('tickets', undefined, 403);
    await fakeDesk(`handoff/${ticket.id}/accept`, {}, 403);
    await fakeDesk('ai/judge/override', { ticket_id: ticket.id, decision: 'DISPATCH_FRONT_DESK' }, 403);

    const realList = await realDesk('tickets');
    assert.equal(realList.desk, true);
    assert.equal(realList.total, 1);
  }, { env: { SAIG_DESK_TOKEN: token } });
});
