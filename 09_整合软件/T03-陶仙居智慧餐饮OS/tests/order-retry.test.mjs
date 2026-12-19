import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './http-fixture.mjs';

test('午高峰两碗面重发仍是一张 36 元小票，另下一单才增加营业额', async t => {
  const shop = fixture(t);
  const before = await shop.state();
  const submit = (idempotencyKey, qty = 2, status = 200) => shop.post('orders', {
    idempotencyKey, tableNo: 'A1', diningType: 'dine_in', items: [{itemId: 'yuzi-zhajiang', qty}]
  }, false, status);
  const [a, b] = await Promise.all([submit('lunch-A1'), submit('lunch-A1')]);
  assert.equal(a.ticket.orderId, a.order.id);
  assert.deepEqual(a, b);
  shop.restart();
  assert.deepEqual(await submit('lunch-A1'), a);
  await submit('lunch-A1', 3, 409);
  const after = await shop.state();
  assert.equal(after.revision, before.revision + 1);
  assert.equal(after.orders.length, before.orders.length + 1);
  assert.equal(after.reports.daily.revenueCents - before.reports.daily.revenueCents, 3600);

  const next = await submit('lunch-A1-next');
  assert.notEqual(next.ticket.orderId, a.ticket.orderId);
  const final = await shop.state();
  assert.equal(final.orders.length, before.orders.length + 2);
  assert.equal(final.reports.daily.revenueCents - before.reports.daily.revenueCents, 7200);
});
