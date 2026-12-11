// Run only against an empty disposable PostgreSQL database migrated with prisma:deploy.
// FMT_RUN_ALLOTMENT_TEST=1 NODE_ENV=test node --import tsx tests/trainer-allotment.smoke.cjs
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
if (process.env.FMT_RUN_ALLOTMENT_TEST !== '1' || process.env.NODE_ENV !== 'test') {
  throw new Error('Explicitly select a disposable test database before running this fixture.');
}
const { createApp } = require('../src/app');
const { prisma } = require('../src/config/database');
const { signAccessToken } = require('../src/common/utils/token.util');
const request = require('supertest')(createApp());
const base = '/api/v1';
const auth = (req, actor) => req.set('Authorization', actor.token);
const ok = async (req, wanted, label) => {
  const result = await req;
  assert.equal(result.status, wanted, `${label}: ${JSON.stringify(result.body)}`);
  return result.body.data;
};
const tag = randomUUID().slice(0, 8);
async function identity(role, suffix, customPermissions) {
  await prisma.role.upsert({ where: { code: role }, create: { code: role, name: role }, update: {} });
  const user = await prisma.user.create({ data: {
    email: `${tag}-${suffix}@fixture.invalid`, fullName: `Allotment fixture ${suffix}`,
    passwordHash: 'not-used', roleCode: role, status: 'ACTIVE', emailVerifiedAt: new Date(), customPermissions,
  } });
  const session = await prisma.session.create({ data: {
    userId: user.id, refreshTokenHash: randomUUID(), tokenFamily: randomUUID(), expiresAt: new Date(Date.now() + 900000),
  } });
  return { user, token: 'Bearer ' + signAccessToken({ sub: user.id, email: user.email, roles: [role], sessionId: session.id }) };
}
const day = (offset) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);
(async () => {
  const coordinator = await identity('ADMIN', 'coordinator', ['admin.bookings.view', 'admin.bookings.assign', 'admin.bookings.confirm']);
  const trainer = await identity('TRAINER', 'trainer', ['trainer.bookings.view', 'trainer.sessions.view', 'trainer.bookings.respond']);
  const applicantPermissions = ['applicant.bookings.create', 'applicant.bookings.view', 'applicant.bookings.cancel'];
  const a = await identity('APPLICANT', 'applicant-a', applicantPermissions);
  const b = await identity('APPLICANT', 'applicant-b', applicantPermissions);
  const profile = await prisma.trainerProfile.create({ data: {
    userId: trainer.user.id, accountStatus: 'APPROVED', profileApprovalStatus: 'APPROVED', isPublished: true,
  } });
  const category = await prisma.skillCategory.create({ data: { name: tag, slug: tag } });
  const skill = await prisma.skill.create({ data: { name: tag, slug: tag, categoryId: category.id } });
  const trainerSkill = await prisma.trainerSkill.create({ data: { trainerProfileId: profile.id, skillId: skill.id, proficiencyLevel: 'ADVANCED', yearsExperience: 3 } });
  const offering = await prisma.trainingOffering.create({ data: {
    trainerProfileId: profile.id, trainerSkillId: trainerSkill.id, title: tag, trainingMode: 'ONLINE',
    trainingType: 'ONE_TO_ONE', price: 100, adminDisplayPrice: 150,
  } });
  const payload = {
    trainerId: profile.id, trainerSkillId: trainerSkill.id, trainingOfferingId: offering.id,
    trainingMode: 'ONLINE', trainingType: 'ONE_TO_ONE', learnersCount: 1, timeZone: 'Asia/Kolkata',
  };
  const create = (actor, values = payload) => auth(request.post(base + '/bookings/requests'), actor).send(values);
  const [x, y] = await Promise.all([ok(create(a), 201, 'request A'), ok(create(b), 201, 'request B')]);
  await ok(create(a, { ...payload, preferredDate: day(4) }), 400, 'partial time rejected');
  await ok(create(a, { ...payload, learnersCount: 2 }), 400, 'one-to-one headcount rejected');
  assert.notEqual(x.bookingNumber, y.bookingNumber);
  assert.equal(x.coordinationMode, true);
  assert.equal(x.preferredDate, null);
  assert.equal(x.confirmedDate, null);
  assert.equal(x.scheduleProposal, null);
  const adminUrl = (b, tail) => `${base}/admin/bookings/${b.id}/${tail}`;
  const applicantUrl = (b, tail) => `${base}/bookings/${b.id}/${tail}`;
  const propose = (b, date = day(5), startTime = '10:00', endTime = '11:00') =>
    auth(request.post(adminUrl(b, 'schedule-proposal')), coordinator).send({ date, startTime, endTime });
  const decide = (b, actor, proposalId, accepted = true) =>
    auth(request.post(applicantUrl(b, 'schedule-proposal/decision')), actor).send({ proposalId, accepted });
  const confirm = (b, extra = {}) =>
    auth(request.post(adminUrl(b, 'confirm')), coordinator).send({ meetingLinkOrVenue: 'https://example.invalid/session', ...extra });

  const candidates = await ok(auth(request.get(adminUrl(x, 'allotment-candidates')), coordinator), 200, 'scoped candidate lookup');
  assert.deepEqual(candidates, [{ id: profile.id, fullName: trainer.user.fullName }]);
  await ok(auth(request.get(adminUrl(x, 'allotment-candidates')), a), 403, 'applicant cannot list allotment candidates');
  for (const booking of [x, y]) {
    await ok(auth(request.post(adminUrl(booking, 'assign')), coordinator).send({}), 200, 'private allotment');
    await ok(confirm(booking), 409, 'cannot confirm before applicant acceptance');
  }
  const assigned = await ok(auth(request.get(`${base}/trainer/bookings/assigned`), trainer), 200, 'trainer pre-confirm assigned view');
  const assignedItems = assigned.items ?? assigned;
  assert.equal(assignedItems.some((row) => row.id === x.id || row.id === y.id), false);

  await ok(auth(request.get(adminUrl(x, 'occupied-schedule')).query({ date: day(5) }), a), 403, 'applicant cannot read occupied schedule');
  await prisma.trainerBlockedDate.create({ data: { trainerProfileId: profile.id, startDate: new Date(day(5)), endDate: new Date(day(5)),
    allDay: false, startTime: '13:00', endTime: '14:00', reason: 'Private appointment' } });
  const occupied = await ok(auth(request.get(adminUrl(x, 'occupied-schedule')).query({ date: day(5) }), coordinator), 200, 'admin occupied schedule');
  assert.deepEqual(occupied.occupied, [{ startTime: '13:00', endTime: '14:00', kind: 'BLOCKED' }]);
  await ok(propose(x, day(5), '13:30','14:30'), 409, 'cannot propose a blocked period');
  await ok(propose(x, '2027-02-30'), 400, 'impossible date rejected');

  const older = await ok(propose(x, day(5), '11:00', '12:00'), 200, 'first proposal');
  await ok(decide(x, a, older.scheduleProposal.id, false), 200, 'request another time');
  const [px, py] = await Promise.all([ok(propose(x), 200, 'proposal A'), ok(propose(y), 200, 'proposal B')]);
  await ok(decide(x, a, older.scheduleProposal.id), 409, 'stale proposal rejected');
  await ok(decide(x, b, px.scheduleProposal.id), 404, 'wrong applicant denied');
  await ok(decide(x, a, px.scheduleProposal.id), 200, 'applicant accepted A');
  await ok(decide(y, b, py.scheduleProposal.id), 200, 'applicant accepted B');
  await ok(confirm(x, { confirmedStartTime: '10:30' }), 409, 'different time rejected');

  const contended = await Promise.all([confirm(x), confirm(y)]);
  assert.deepEqual(contended.map((result) => result.status).sort(), [200, 409]);
  const wonA = contended[0].status === 200;
  const winner = wonA ? x : y;
  const winningApplicant = wonA ? a : b;
  const loser = wonA ? y : x;
  await ok(confirm(winner), 200, 'idempotent confirmation');
  assert.equal(await prisma.bookingConfirmation.count({ where: { bookingId: { in: [x.id, y.id] } } }), 1);
  assert.equal(await prisma.bookingParticipant.count({ where: { bookingId: winner.id } }), 1);
  const sessionList = await ok(auth(request.get(`${base}/trainer/sessions`), trainer), 200, 'trainer sessions');
  const sessions = sessionList.items ?? sessionList;
  assert.equal(sessions.some((row) => row.id === winner.id && row.confirmedStartTime === '10:00'), true);
  const after = await ok(auth(request.get(adminUrl(loser, 'occupied-schedule')).query({ date: day(5) }), coordinator), 200, 'occupied after confirmation');
  assert.deepEqual(after.occupied[0], { startTime: '10:00', endTime: '11:00', kind: 'BOOKING' });
  await ok(auth(request.post(applicantUrl(winner, 'reschedule-request')), winningApplicant).send({
    preferredDate: day(5), preferredStartTime: '13:30', preferredEndTime: '14:30', reason: 'Fixture conflict with a trainer block',
  }), 200, 'reschedule requested');
  await ok(auth(request.post(adminUrl(winner, 'reschedule-decision')), coordinator).send({ approved: true }), 409, 'reschedule conflict');
  assert.equal((await prisma.bookingConfirmation.findUniqueOrThrow({ where: { bookingId: winner.id } })).confirmedStartTime, '10:00');
  console.log('PASS: no-time requests, private allotment, schedule blocks, proposal versions and ownership, concurrent confirmation, idempotent retry, trainer sessions, reschedule rollback.');
})().catch((error) => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
