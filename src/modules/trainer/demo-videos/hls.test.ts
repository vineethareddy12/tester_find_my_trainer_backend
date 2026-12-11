import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildDemoHls, HLS_PLAYLIST, HLS_THUMBNAIL, isDemoAsset } from './hls';

const ffmpeg = process.env.FFMPEG_PATH || 'ffmpeg';
const hasTools = spawnSync(ffmpeg, ['-version']).status === 0
  && spawnSync(process.env.FFPROBE_PATH || 'ffprobe', ['-version']).status === 0;

describe('demo video HLS', () => {
  it('recognizes only worker output filenames', () => {
    expect([HLS_PLAYLIST, HLS_THUMBNAIL, 'segment00000.ts', 'v480.m3u8', 'v480-segment00000.ts'].every(isDemoAsset)).toBe(true);
    expect(['source', 'segment0.ts', '../source', 'original.mp4', 'v900.m3u8', 'v360/segment00000.ts'].some(isDemoAsset)).toBe(false);
  });

  it('rejects input which does not match the declared video container', async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'fmt-invalid-'));
    try {
      const input = path.join(root, 'input');
      await writeFile(input, 'not a video');
      await expect(buildDemoHls(input, root, 'video/mp4')).rejects.toThrow(/container/);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it.skipIf(!hasTools)('transcodes a real MP4 into a relative HLS stream and thumbnail', async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'fmt-video-fixture-'));
    try {
      const input = path.join(root, 'example.mp4');
      const generated = spawnSync(ffmpeg, [
        '-nostdin', '-v', 'error', '-f', 'lavfi', '-i', 'color=blue:s=256x144:d=1',
        '-threads', '2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', input,
      ]);
      expect(generated.status, generated.stderr.toString()).toBe(0);
      const result = await buildDemoHls(input, root, 'video/mp4');
      expect(result).toEqual({ durationSeconds: 1, files: expect.arrayContaining([HLS_PLAYLIST, HLS_THUMBNAIL, 'vsource.m3u8', 'vsource-segment00000.ts']) });
      const manifest = await readFile(path.join(root, HLS_PLAYLIST), 'utf8');
      expect(manifest).toContain('#EXT-X-STREAM-INF');
      expect(manifest).toContain('\nvsource.m3u8\n');
      expect(manifest).not.toContain('v360.m3u8');
      const variant = await readFile(path.join(root, 'vsource.m3u8'), 'utf8');
      expect(variant).toContain('#EXT-X-ENDLIST');
      expect(variant).toContain('\nvsource-segment00000.ts\n');
      expect(manifest).not.toContain(root);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  }, 20_000);
  it.skipIf(!hasTools)('creates aligned 360, 480 and 720 renditions from a video with audio', async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'fmt-adaptive-fixture-'));
    try {
      const input = path.join(root, 'example.mp4');
      const fixture = spawnSync(ffmpeg, [
        '-nostdin', '-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=s=1280x720:r=15:d=9',
        '-f', 'lavfi', '-i', 'sine=frequency=440:duration=9', '-shortest',
        '-threads', '2', '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac', input,
      ]);
      expect(fixture.status, fixture.stderr.toString()).toBe(0);
      const result = await buildDemoHls(input, root);
      expect(result.durationSeconds).toBe(9);
      const manifest = await readFile(path.join(root, HLS_PLAYLIST), 'utf8');
      expect(manifest.match(/#EXT-X-STREAM-INF:BANDWIDTH=[1-9]\d*/g)).toHaveLength(3);
      const durations = [];
      for (const height of [360, 480, 720]) {
        const name = `v${height}`;
        expect(manifest).toContain(`\n${name}.m3u8\n`);
        const variant = await readFile(path.join(root, `${name}.m3u8`), 'utf8');
        expect(variant).toContain(`\n${name}-segment00000.ts\n`);
        expect(variant).not.toContain(root);
        durations.push(variant.match(/#EXTINF:[\d.]+/g));
        const checked = spawnSync(process.env.FFPROBE_PATH || 'ffprobe', [
          '-v', 'error', '-show_entries', 'stream=codec_type,codec_name,height', '-of', 'json',
          path.join(root, `${name}-segment00000.ts`),
        ]);
        expect(checked.status, checked.stderr.toString()).toBe(0);
        expect(JSON.parse(checked.stdout.toString()).streams).toEqual(expect.arrayContaining([
          expect.objectContaining({ codec_type: 'video', codec_name: 'h264', height }),
          expect.objectContaining({ codec_type: 'audio', codec_name: 'aac' }),
        ]));
      }
      expect(durations[0]).toHaveLength(3);
      expect(durations[1]).toEqual(durations[0]);
      expect(durations[2]).toEqual(durations[0]);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  }, 30_000);

});
