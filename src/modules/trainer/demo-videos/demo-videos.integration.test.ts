import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { expect, it } from 'vitest';

it.runIf(process.env.FMT_RUN_VIDEO_INTEGRATION === '1')('uploads, processes, previews, reviews and securely plays a demo; preserves approved replacements', async () => {
  expect(process.env.NODE_ENV, 'Use a disposable test database').toBe('test');
  const isS3 = process.env.STORAGE_PROVIDER === 's3';
  if (isS3) {
    const endpoint = new URL(process.env.S3_ENDPOINT || '');
    expect(['127.0.0.1', 'localhost']).toContain(endpoint.hostname);
    const { S3Client, CreateBucketCommand } = await import('@aws-sdk/client-s3');
    const client = new S3Client({ region: 'us-east-1', endpoint: endpoint.toString(), forcePathStyle: true });
    await client.send(new CreateBucketCommand({ Bucket: process.env.S3_BUCKET! }));
  } else {
    expect(process.env.STORAGE_PROVIDER).toBe('local');
  }
  const [{ createApp }, { prisma }, { signAccessToken }, { processNextDemo }] = await Promise.all([
    import('../../../app'), import('../../../config/database'),
    import('../../../common/utils/token.util'), import('./demo-videos.worker'),
  ]);
  const api = request(createApp());
  const slug = randomUUID();
  const dir = await mkdtemp(path.join(os.tmpdir(), 'fmt-video-api-'));
  const createdUsers: string[] = [];
  let categoryId: string | undefined;
  let skillId: string | undefined;
  const appPath = (url: string) => {
    const parsed = new URL(url);
    return parsed.pathname + parsed.search;
  };
  async function fixtureUser(role: 'TRAINER' | 'ADMIN' | 'APPLICANT', permissions: string[]) {
    await prisma.role.upsert({
      where: { code: role },
      create: { code: role, name: role, permissions },
      update: {},
    });
    const user = await prisma.user.create({ data: {
      email: `${role.toLowerCase()}-${slug}@example.test`,
      fullName: `Fixture ${role}`,
      passwordHash: 'test-only',
      roleCode: role,
      status: 'ACTIVE',
      customPermissions: permissions,
    } });
    createdUsers.push(user.id);
    const session = await prisma.session.create({ data: {
      userId: user.id, refreshTokenHash: randomUUID(), tokenFamily: randomUUID(),
      expiresAt: new Date(Date.now() + 3600_000),
    } });
    return { ...user, auth: `Bearer ${signAccessToken({ sub: user.id, email: user.email, roles: [role], sessionId: session.id })}` };
  }
  try {
    const input = path.join(dir, 'synthetic.mp4');
    const artifact = spawnSync(process.env.FFMPEG_PATH || 'ffmpeg', [
      '-nostdin', '-v', 'error', '-f', 'lavfi', '-i', 'color=blue:s=960x540:d=1',
      '-threads', '2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', input,
    ]);
    expect(artifact.status, artifact.stderr?.toString()).toBe(0);
    const length = (await readFile(input)).length;
    if (!isS3) {
      process.env.FFMPEG_PATH = 'missing-ffmpeg-test-only';
      process.env.FFPROBE_PATH = 'missing-ffprobe-test-only';
    }
    const trainer = await fixtureUser('TRAINER', ['trainer.demos.manage']);
    const admin = await fixtureUser('ADMIN', ['admin.trainers.approve']);
    const outsider = await fixtureUser('APPLICANT', []);
    const profile = await prisma.trainerProfile.create({ data: {
      userId: trainer.id, accountStatus: 'APPROVED', profileApprovalStatus: 'APPROVED', isPublished: true,
    } });
    const category = await prisma.skillCategory.create({ data: { name: slug, slug } });
    categoryId = category.id;
    const skill = await prisma.skill.create({ data: { name: slug, slug, categoryId } });
    skillId = skill.id;
    const trainerSkill = await prisma.trainerSkill.create({ data: {
      trainerProfileId: profile.id, skillId, proficiencyLevel: 'ADVANCED', yearsExperience: 4,
    } });

    const draft = await api.post('/api/v1/trainer/demos').set('Authorization', trainer.auth)
      .send({ title: 'Integration video', trainerSkillId: trainerSkill.id }).expect(201);
    const demoId = draft.body.data.id;
    const base = '/api/v1/trainer/demos';
    const publicPlayback = `/api/v1/public/demos/${demoId}/playback-token`;
    const preview = `/api/v1/demos/${demoId}/preview-token`;
    const review = `/api/v1/admin/demos/${demoId}/review`;
    await api.post(publicPlayback).expect(404);
    await api.post(preview).set('Authorization', outsider.auth).expect(404);

    async function upload() {
      const authorization = await api.post(`${base}/upload-authorize`).set('Authorization', trainer.auth)
        .send({ demoId, fileName: 'synthetic.mp4', mimeType: 'video/mp4', sizeBytes: length }).expect(201);
      const { upload, uploadId } = authorization.body.data;
      expect(upload.method).toBe('POST');
      if (isS3) {
        const outgoing = new FormData();
        for (const [key, value] of Object.entries(upload.fields)) outgoing.append(key, String(value));
        outgoing.append('file', new Blob([new Uint8Array(await readFile(input))], { type: 'video/mp4' }), 'synthetic.mp4');
        const uploaded = await fetch(upload.url, { method: 'POST', body: outgoing });
        expect(uploaded.ok, await uploaded.text()).toBe(true);
      } else {
        await api.post(appPath(upload.url)).set('Authorization', trainer.auth)
          .field('uploadId', uploadId).attach('file', input, { contentType: 'video/mp4' }).expect(200);
      }
      await api.post(`${base}/${demoId}/upload-complete`).set('Authorization', trainer.auth).send({ uploadId }).expect(isS3 ? 202 : 200);
      await api.post(`${base}/${demoId}/upload-complete`).set('Authorization', trainer.auth).send({ uploadId }).expect(isS3 ? 202 : 200);
      await expect(prisma.demoVideoVersion.count({ where: { mediaId: uploadId } })).resolves.toBe(1);
      if (isS3) {
        const queued = await api.get(`${base}/${demoId}/processing`).set('Authorization', trainer.auth).expect(200);
        expect(queued.body.data).toMatchObject({ status: 'QUEUED', progress: null });
        expect(await processNextDemo()).toBe(true);
      } else {
        expect(await processNextDemo()).toBe(false);
      }
      const status = await api.get(`${base}/${demoId}/processing`).set('Authorization', trainer.auth).expect(200);
      expect(status.body.data).toMatchObject({ status: 'READY', progress: 100 });
      return status.body.data.versionId as string;
    }

    const first = await upload();
    await api.post(publicPlayback).expect(404);
    const privatePreview = await api.post(preview).set('Authorization', trainer.auth).send({ versionId: first }).expect(200);
    const playlistUrl = privatePreview.body.data.url;
    if (isS3) {
      expect(privatePreview.body.data.format).toBe('hls');
      const playlist = await api.get(appPath(playlistUrl)).expect(200);
      expect(playlist.text).toContain('v360.m3u8');
      expect(playlist.text).toContain('v480.m3u8');
      const renditionUrl = new URL('v360.m3u8', playlistUrl).toString();
      const rendition = await api.get(appPath(renditionUrl)).expect(200);
      expect(rendition.headers['content-type']).toMatch(/mpegurl/);
      expect(rendition.text).toContain('v360-segment00000.ts');
      const download = await api.get(appPath(new URL('v360-segment00000.ts', renditionUrl).toString())).expect(302);
      const file = await fetch(download.headers.location);
      expect(file.status).toBe(200);
      expect((await file.arrayBuffer()).byteLength).toBeGreaterThan(0);
      await api.get(appPath(new URL('source.mp4', playlistUrl).toString())).expect(404);
    } else {
      expect(privatePreview.body.data.format).toBe('mp4');
      const partial = await api.get(appPath(playlistUrl)).set('Range', 'bytes=0-31').buffer(true).expect(206);
      expect(partial.headers['content-type']).toMatch(/video\/mp4/);
      expect(partial.headers['content-range']).toBe(`bytes 0-31/${length}`);
      await api.get(appPath(playlistUrl).replace(/\/assets\/[^/]+\//, '/assets/invalid/')).expect(401);
      await prisma.demoVideoVersion.update({ where: { id: first }, data: { status: 'FAILED', attempts: 3 } });
      const old = await api.get(`${base}/${demoId}/processing`).set('Authorization', trainer.auth).expect(200);
      expect(old.body.data).toMatchObject({ status: 'FAILED', canRetry: true, prepareLocalPreview: true });
      const recovered = await api.post(`${base}/${demoId}/process`).set('Authorization', trainer.auth).expect(200);
      expect(recovered.body.data).toMatchObject({ status: 'READY', canRetry: false });
    }
    await api.patch(review).set('Authorization', admin.auth).send({ decision: 'APPROVED', versionId: first }).expect(200);
    const publicVideo = await api.post(publicPlayback).expect(200);
    const oldPublic = appPath(publicVideo.body.data.url);

    const rejectedReplacement = await upload();
    await api.patch(review).set('Authorization', admin.auth).send({
      decision: 'REJECTED', notes: 'Fixture rejection', versionId: rejectedReplacement,
    }).expect(200);
    await api.get(oldPublic).expect(200);

    const replacement = await upload();
    expect(replacement).not.toBe(first);
    await api.get(oldPublic).expect(200);
    await api.patch(review).set('Authorization', admin.auth).send({ decision: 'APPROVED', versionId: first }).expect(409);
    await api.patch(review).set('Authorization', admin.auth).send({ decision: 'APPROVED', versionId: replacement }).expect(200);
    await api.get(oldPublic).expect(404);
    const newPublic = await api.post(publicPlayback).expect(200);
    await api.get(appPath(newPublic.body.data.url)).expect(200);
    await prisma.trainerProfile.update({ where: { id: profile.id }, data: { isPublished: false } });
    await api.post(publicPlayback).expect(404);
    await api.get(appPath(newPublic.body.data.url)).expect(404);

    const failedDraft = await api.post(base).set('Authorization', trainer.auth)
      .send({ title: 'Invalid fixture', trainerSkillId: trainerSkill.id }).expect(201);
    const failedDemoId = failedDraft.body.data.id;
    // A matching file signature alone is insufficient; the worker must actually read the video.
    const damaged = Buffer.from('0000ftyp0123INVALID-FIXTURE-CONTENT');
    const intent = await api.post(`${base}/upload-authorize`).set('Authorization', trainer.auth).send({
      demoId: failedDemoId, fileName: 'damaged.mp4', mimeType: 'video/mp4', sizeBytes: damaged.length,
    }).expect(201);
    if (isS3) {
      const outgoing = new FormData();
      for (const [key, value] of Object.entries(intent.body.data.upload.fields)) outgoing.append(key, String(value));
      outgoing.append('file', new Blob([new Uint8Array(damaged)], { type: 'video/mp4' }), 'damaged.mp4');
      expect((await fetch(intent.body.data.upload.url, { method: 'POST', body: outgoing })).ok).toBe(true);
    } else {
      await api.post(appPath(intent.body.data.upload.url)).set('Authorization', trainer.auth)
        .field('uploadId', intent.body.data.uploadId).attach('file', damaged, { filename: 'damaged.mp4', contentType: 'video/mp4' }).expect(200);
    }
    await api.post(`${base}/${failedDemoId}/upload-complete`).set('Authorization', trainer.auth)
      .send({ uploadId: intent.body.data.uploadId }).expect(isS3 ? 202 : 422);
    if (!isS3) {
      await api.post(`/api/v1/public/demos/${failedDemoId}/playback-token`).expect(404);
      return;
    }
    expect(await processNextDemo()).toBe(true);
    const status = await api.get(`${base}/${failedDemoId}/processing`).set('Authorization', trainer.auth).expect(200);
    expect(status.body.data).toMatchObject({ status: 'FAILED', attempts: 1, canRetry: true });
    for (let attempt = 2; attempt <= 3; attempt++) {
      await api.post(`${base}/${failedDemoId}/process`).set('Authorization', trainer.auth).expect(202);
      expect(await processNextDemo()).toBe(true);
    }
    const exhausted = await api.get(`${base}/${failedDemoId}/processing`).set('Authorization', trainer.auth).expect(200);
    expect(exhausted.body.data).toMatchObject({ status: 'FAILED', attempts: 3, canRetry: false });
    await api.post(`${base}/${failedDemoId}/process`).set('Authorization', trainer.auth).expect(409);
    await api.post(`/api/v1/public/demos/${failedDemoId}/playback-token`).expect(404);
  } finally {
    if (createdUsers.length) {
      await prisma.adminAuditLog.deleteMany({ where: { adminUserId: { in: createdUsers } } });
      await prisma.user.deleteMany({ where: { id: { in: createdUsers } } });
    }
    if (skillId) await prisma.skill.delete({ where: { id: skillId } });
    if (categoryId) await prisma.skillCategory.delete({ where: { id: categoryId } });
    await prisma.$disconnect();
    await rm(dir, { recursive: true, force: true });
  }
}, 45_000);
