// Runs only against the disposable trainer test database.
const assert = require('node:assert/strict');
if (process.env.FMT_ISOLATED_TRAINER_FLOW !== '1' || !process.env.DATABASE_URL?.endsWith('/fmt_trainer_flow_test')) {
  throw new Error('Use the isolated trainer flow database');
}
const { prisma } = require('../src/config/database');
const { createApp } = require('../src/app');
const { emailService } = require('../src/integrations/email/email.service');
const request = require('supertest')(createApp());
const base = '/api/v1';
const email = 'invited-trainer@example.test';
const password = 'TrainerInviteTest8!';
let mail = [];
emailService.send = async (message) => {
  mail.push(message);
  return { delivered: true, provider: 'console' };
};
const call = async (method, route, status, token, body) => {
  let args = request[method](base + route);
  if (token) args = args.set('Authorization', 'Bearer ' + token);
  if (body) args = args.send(body);
  const result = await args;
  assert.equal(result.status, status, method + ' ' + route + ': ' + JSON.stringify(result.body));
  return result.body.data;
};
(async () => {
  const admin = (await call('post', '/auth/login', 200, null, {
    email: process.env.ADMIN_SEED_EMAIL, password: process.env.ADMIN_SEED_PASSWORD,
  })).accessToken;
  await call('post', '/admin/trainers', 401, null, { fullName: 'Test Trainer', email });
  await call('post', '/admin/trainers', 400, admin, { fullName: 'Test Trainer', email: 'invalid' });
  await call('post', '/admin/trainers', 400, admin, { fullName: 'Test Trainer', email, isPublished: true });
  const draft = await call('post', '/admin/trainers', 201, admin, { fullName: 'Test Trainer', email: email.toUpperCase(), totalExperienceYears: 0 });
  assert.equal(draft.isPublished, false);
  assert.equal(draft.accountStatus, 'PENDING_APPROVAL');
  assert.equal(draft.profileApprovalStatus, 'PENDING');
  assert.equal(mail.length, 0);
  const route = '/admin/trainers/' + draft.id;
  const detail = await call('get', route, 200, admin);
  assert.equal(detail.interviewStatus, 'NOT_SCHEDULED');
  assert.equal(detail.experienceProvided, true);
  assert.deepEqual(detail.trainerInvite, { expiresAt: null });
  assert(!JSON.stringify(detail).includes('PENDING_TRAINER_INVITE_V1'));
  await call('post', '/admin/trainers', 409, admin, { fullName: 'Duplicate Trainer', email });
  await call('patch', route + '/publish', 400, admin, { isPublished: true });
  await call('get', '/public/trainers/' + draft.id, 404);
  await call('post', '/auth/login', 401, null, { email, password });
  const invite = await call('post', route + '/send-invite', 200, admin, {});
  assert.equal(invite.loggedOnly, true);
  assert.equal(mail.length, 1);
  assert.equal(mail[0].to, email);
  const token = mail[0].text.match(/accept-trainer-invite\?token=([0-9a-f]+)/)[1];
  await call('post', route + '/send-invite', 409, admin, {});
  const pending = await prisma.user.findUniqueOrThrow({ where: { email } });
  assert.notEqual(pending.verificationTokenHash, token);
  await prisma.user.update({ where: { email }, data: { verificationExpiresAt: new Date(Date.now() - 60000) } });
  await call('post', '/auth/accept-trainer-invite', 400, null, { token, newPassword: password });
  await call('post', route + '/send-invite', 200, admin, {});
  const secondToken = mail[1].text.match(/accept-trainer-invite\?token=([0-9a-f]+)/)[1];
  assert.notEqual(secondToken, token);
  // An invitation cannot be consumed by the ordinary email-verification endpoint.
  await call('post', '/auth/verify-email', 400, null, { token: secondToken });
  await call('post', '/auth/accept-trainer-invite', 200, null, { token: secondToken, newPassword: password });
  await call('post', '/auth/accept-trainer-invite', 400, null, { token: secondToken, newPassword: password });
  const login = await call('post', '/auth/login', 200, null, { email, password });
  assert.equal(login.user.email, email);
  assert.equal((await call('get', route, 200, admin)).trainerInvite, null);
  await call('post', route + '/send-invite', 409, admin, {});
  await call('patch', route + '/publish', 400, admin, { isPublished: true });
  await call('get', '/public/trainers/' + draft.id, 404);
  console.log('PASS: Admin draft, no automatic email or approval, input validation, duplicate rejection, invite issuance/expiry/resend/single-use, trainer sign-in and publish guard.');
})().catch((err) => { console.error(err); process.exitCode = 1; }).finally(() => prisma.$disconnect());
