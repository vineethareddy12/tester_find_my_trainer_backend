const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
if (process.env.FMT_ISOLATED_TRAINER_FLOW !== '1' || !process.env.DATABASE_URL.endsWith('/fmt_trainer_flow_test')) {
  throw new Error('Use the disposable trainer-flow database');
}
const { prisma } = require('../src/config/database');
const request = require('supertest')(require('../src/app').createApp());
const api = async (method, path, expected, token, body) => {
  let req = request[method]('/api/v1' + path);
  if (token) req = req.set('Authorization', 'Bearer ' + token);
  if (body) req = req.send(body);
  const res = await req;
  assert.equal(res.status, expected, method + ' ' + path + ' ' + JSON.stringify(res.body));
  return res.body.data;
};
(async () => {
  const admin = (await api('post', '/auth/login', 200, null, {
    email: process.env.ADMIN_SEED_EMAIL, password: process.env.ADMIN_SEED_PASSWORD,
  })).accessToken;
  const applicant = (await api('post', '/auth/login', 200, null, {
    email: 'applicant@example.test', password: 'LocalFixture123!',
  })).accessToken;
  await api('get', '/admin/payments', 403, applicant);
  const booking = await prisma.booking.findFirstOrThrow({
    where: { status: 'CONFIRMED', sourceInquiry: { email: 'real-guest@example.test' } },
  });
  const route = '/admin/payments/' + booking.id + '/receipts';
  const legacyRow = { id: 'old-test', applicantName: 'Prior payment', status: 'PAID', amount: 4500, currency: 'INR' };
  await prisma.platformSetting.upsert({ where: { key: 'admin.payments' }, create: { key: 'admin.payments', value: [legacyRow] }, update: { value: [legacyRow] } });
  const list = () => api('get', '/admin/payments?search=' + booking.bookingNumber, 200, admin);
  const before = await list();
  assert.equal(before.items.length, 1);
  assert.deepEqual(before.legacy, [legacyRow]);
  assert.equal(before.items[0].booked, '1900.00');
  assert.equal(before.items[0].status, 'UNPAID');
  const report = async () => (await api('get', '/admin/reports/summary', 200, admin)).bookingPayments.find(x => x.currency === 'INR');
  const totalsBefore = await report();
  const r1 = { receiptId: randomUUID(), amount: '700', currency: 'INR', reference: 'OFFLINE-QA-01' };
  await api('post', route, 403, applicant, r1);
  await api('post', route, 400, admin, { ...r1, amount: '-1' });
  await api('post', route, 400, admin, { ...r1, amount: '0.111' });
  await api('post', route, 409, admin, { ...r1, amount: '1900.01' });
  await api('post', route, 409, admin, { ...r1, currency: 'USD' });
  const partial = await api('post', route, 201, admin, r1);
  assert.equal(partial.status, 'PARTIAL'); assert.equal(partial.received, '700.00'); assert.equal(partial.outstanding, '1200.00');
  await api('post', route, 201, admin, r1);
  await api('post', route, 409, admin, { ...r1, receiptId: randomUUID() });
  assert.equal((await list()).items[0].receipts.length, 1);
  const after = await report();
  assert.equal(after.booked, totalsBefore.booked);
  assert.equal(Number(after.received) - Number(totalsBefore.received), 700);
  assert.equal(Number(totalsBefore.outstanding) - Number(after.outstanding), 700);
  const r2 = { ...r1, amount: '1200', reference: 'OFFLINE-QA-02', receiptId: randomUUID() };
  const paid = await api('post', route, 201, admin, r2);
  assert.equal(paid.status, 'PAID'); assert.equal(paid.outstanding, '0.00');
  const voided = await api('patch', route+'/'+r2.receiptId+'/void', 200, admin, { reason: 'Demo correction only' });
  assert.equal(voided.status, 'PARTIAL'); assert.equal(voided.received, '700.00');
  assert(voided.receipts.some(row => row.id === r2.receiptId && row.voidedAt));
  assert.equal(await prisma.adminAuditLog.count({ where: { targetId: booking.id, action: 'BOOKING_PAYMENT_RECORDED' } }), 2);
  assert.deepEqual((await list()).legacy, [legacyRow]);
  console.log('PASS: linked payments, accurate balances and report totals, privilege boundaries, invalid amounts, duplicate protection, audited void, and legacy preservation.');
})().catch(err => { console.error(err); process.exitCode = 1; }).finally(() => prisma.$disconnect());
