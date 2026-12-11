import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { expect, it } from 'vitest';

it.runIf(process.env.FMT_RUN_SEARCH_INTEGRATION === '1')('keeps scheduling private and combines search filters against one public offering', async () => {
  expect(process.env.NODE_ENV).toBe('test');
  const [{ createApp }, { prisma }] = await Promise.all([
    import('../../app'),
    import('../../config/database'),
  ]);
  const api = request(createApp());
  const key = randomUUID();
  await prisma.role.upsert({ where: { code: 'TRAINER' }, create: { code: 'TRAINER', name: 'Trainer' }, update: {} });
  const category = await prisma.skillCategory.create({ data: { name: `Category ${key}`, slug: `category-${key}` } });
  const sql = await prisma.skill.create({ data: { categoryId: category.id, name: `SQL ${key}`, slug: `sql-${key}` } });
  const js = await prisma.skill.create({ data: { categoryId: category.id, name: `JavaScript ${key}`, slug: `js-${key}` } });
  const trainerIds: string[] = [];
  async function createTrainer(name: string) {
    const user = await prisma.user.create({
      data: {
        fullName: `${name} ${key}`, email: `${name}-${key}@example.test`, passwordHash: 'test-only', status: 'ACTIVE',
        roleCode: 'TRAINER',
        trainerProfile: { create: {
          city: 'Hyderabad', languages: ['Telugu'], totalExperienceYears: 8,
          accountStatus: 'APPROVED', profileApprovalStatus: 'APPROVED', isPublished: true,
        } },
      },
      include: { trainerProfile: true },
    });
    trainerIds.push(user.id);
    return user.trainerProfile!;
  }
  async function trainerSkill(trainerProfileId: string, skillId: string) {
    return prisma.trainerSkill.create({ data: { trainerProfileId, skillId, proficiencyLevel: 'EXPERT', yearsExperience: 8 } });
  }
  try {
    const exact = await createTrainer('Match');
    const split = await createTrainer('Split');
    const exactSql = await trainerSkill(exact.id, sql.id);
    const splitSql = await trainerSkill(split.id, sql.id);
    const splitJs = await trainerSkill(split.id, js.id);
    const offer = (trainerProfileId: string, trainerSkillId: string, fields: object) => prisma.trainingOffering.create({
      data: {
        trainerProfileId, trainerSkillId, title: 'Test lesson', price: 9000, adminDisplayPrice: 1500,
        trainingMode: 'ONLINE', trainingType: 'GROUP', maxBatchSize: 12, ...fields,
      },
    });
    await offer(exact.id, exactSql.id, {});
    await offer(split.id, splitSql.id, { trainingMode: 'OFFLINE' });
    await offer(split.id, splitJs.id, {});
    const rule = await prisma.trainerAvailability.create({ data: {
      trainerProfileId: exact.id, trainerSkillId: exactSql.id, trainingMode: 'ONLINE', daysOfWeek: ['MON'],
      startTime: '10:00', endTime: '11:00', effectiveStartDate: new Date('2099-01-01'), effectiveEndDate: new Date('2099-02-01'),
    } });
    await prisma.availabilitySlot.create({ data: {
      trainerProfileId: exact.id, trainerSkillId: exactSql.id, availabilityRuleId: rule.id,
      trainingMode: 'ONLINE', slotDate: new Date('2099-01-05'), startTime: '10:00', endTime: '11:00',
      timeZone: 'Asia/Kolkata', startUtc: new Date('2099-01-05T04:30:00Z'), endUtc: new Date('2099-01-05T05:30:00Z'),
    } });
    await prisma.skillDemoVideo.create({ data: { trainerSkillId: splitJs.id, title: 'Wrong skill demo', videoUrl: 'https://example.test/demo.mp4', reviewStatus: 'APPROVED' } });
    const filtered = await api.get('/api/v1/public/trainers').query({
      q: key, categoryId: category.id, skillId: sql.id, applicantType: 'INDIVIDUAL', trainingType: 'GROUP',
      trainingMode: 'ONLINE', minBatchCapacity: 8, maxPrice: 2000, minExperience: 5, city: 'Hyderabad', language: 'Telugu',
      availableFrom: '2100-01-01',
    }).expect(200);
    expect(filtered.body.data.map((x: { id: string }) => x.id)).toEqual([exact.id]);
    expect(filtered.body.data[0]).toHaveProperty('startingPrice', 1500);
    expect(filtered.body.data[0]).not.toHaveProperty('upcomingSlotCount');
    const onlyDemoForSelectedSkill = await api.get('/api/v1/public/trainers')
      .query({ q: key, skillId: sql.id, hasApprovedDemo: true }).expect(200);
    expect(onlyDemoForSelectedSkill.body.data).toEqual([]);
    const wrongFormat = await api.get('/api/v1/public/trainers')
      .query({ q: key, applicantType: 'CORPORATE', trainingType: 'GROUP' }).expect(200);
    expect(wrongFormat.body.data).toEqual([]);
    const detail = await api.get(`/api/v1/public/trainers/${exact.id}`).expect(200);
    for (const property of ['availabilityRules', 'upcomingSlots', 'upcomingSlotCount', 'onlineTimingNotes']) {
      expect(detail.body.data).not.toHaveProperty(property);
    }
    expect(JSON.stringify(detail.body.data)).not.toContain('2099-01-05');
  } finally {
    await prisma.user.deleteMany({ where: { id: { in: trainerIds } } });
    await prisma.skill.deleteMany({ where: { id: { in: [sql.id, js.id] } } });
    await prisma.skillCategory.delete({ where: { id: category.id } });
    await prisma.$disconnect();
  }
}, 30_000);
