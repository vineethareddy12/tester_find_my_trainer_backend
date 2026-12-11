import { spawn } from 'node:child_process';
import { open, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';

const VIDEO_TIMEOUT_MS = 15 * 60_000;
export const HLS_PLAYLIST = 'stream.m3u8';
export const HLS_THUMBNAIL = 'poster.jpg';

function run(binary: string, args: string[], timeoutMs: number) {
  return new Promise<string>((resolve, reject) => {
    const proc = spawn(binary, args, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    let stdout = '';
    const timer = setTimeout(() => proc.kill('SIGKILL'), timeoutMs);
    proc.stdout.on('data', (chunk: Buffer) => {
      if (stdout.length < 8192) stdout += chunk.toString();
    });
    // Consume diagnostics without leaking a source filename or attacker-controlled text.
    proc.stderr.resume();
    proc.once('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
    proc.once('close', (code) => {
      clearTimeout(timer);
      if (code === 0) resolve(stdout);
      else reject(new Error('The media processor could not read or convert this file'));
    });
  });
}

async function verifyContainer(input: string, mime: string) {
  const fd = await open(input, 'r');
  try {
    const bytes = Buffer.alloc(4096);
    const { bytesRead } = await fd.read(bytes, 0, bytes.length, 0);
    const header = bytes.subarray(0, bytesRead);
    const matches = mime === 'video/webm'
      ? header.length >= 4 && header.readUInt32BE(0) === 0x1A45DFA3 && header.includes(Buffer.from('webm'))
      : (mime === 'video/mp4' || mime === 'video/quicktime') && header.toString('ascii', 4, 8) === 'ftyp';
    if (!matches) throw new Error('The demo container does not match the authorized file type');
  } finally {
    await fd.close();
  }
}

const levels = [
  { name: 'v360', shortEdge: 360, maxRate: '800k', buffer: '1600k' },
  { name: 'v480', shortEdge: 480, maxRate: '1400k', buffer: '2800k' },
  { name: 'v720', shortEdge: 720, maxRate: '2800k', buffer: '5600k' },
] as const;
const variantTag = '(?:v360|v480|v720|vsource)';
const variantPlaylist = new RegExp(`^${variantTag}\\.m3u8$`);
const variantSegment = new RegExp(`^${variantTag}-segment\\d{5}\\.ts$`);

async function variantBandwidth(dir: string, name: string) {
  const input = await readFile(path.join(dir, `${name}.m3u8`), 'utf8');
  let duration: number | undefined;
  let peak = 0;
  for (const line of input.split(/\r?\n/).map((line) => line.trim())) {
    if (line.startsWith('#EXTINF:')) {
      duration = Number(line.slice(8).split(',')[0]);
    } else if (line && !line.startsWith('#')) {
      if (!variantSegment.test(line) || !line.startsWith(`${name}-`) || !duration || duration <= 0 || !Number.isFinite(duration)) {
        throw new Error('Invalid HLS rendition segment');
      }
      const file = await stat(path.join(dir, line));
      peak = Math.max(peak, file.size * 8 / duration);
      duration = undefined;
    }
  }
  if (!peak || !input.includes('#EXT-X-ENDLIST')) throw new Error('HLS rendition was incomplete');
  return Math.ceil(peak);
}

export async function buildDemoHls(input: string, dir: string, mime = 'video/mp4') {
  await verifyContainer(input, mime);
  const inputArgs = [
    '-protocol_whitelist', 'file',
    '-format_whitelist', 'mov,mp4,m4a,3gp,3g2,mj2,matroska,webm',
  ];
  const probe = await run(process.env.FFPROBE_PATH || 'ffprobe', [
    '-v', 'error', ...inputArgs, '-select_streams', 'v:0',
    '-show_entries', 'stream=codec_type,width,height:format=duration', '-of', 'json', input,
  ], 30_000);
  const info = JSON.parse(probe) as {
    streams?: Array<{ codec_type?: string; width?: number; height?: number }>;
    format?: { duration?: string };
  };
  const seconds = Number(info.format?.duration);
  const stream = info.streams?.find((item) => item.codec_type === 'video');
  const shortEdge = Math.min(stream?.width ?? 0, stream?.height ?? 0);
  if (shortEdge < 2 || !Number.isFinite(seconds) || seconds < 0.1 || seconds > 7200) {
    throw new Error('Demo must contain video and be between 0.1 seconds and 2 hours');
  }

  const eligible = levels.filter((level) => level.shortEdge <= shortEdge);
  const renditions = eligible.length ? eligible : [{ ...levels[0], name: 'vsource', shortEdge }];
  const master = ['#EXTM3U', '#EXT-X-VERSION:3', '#EXT-X-INDEPENDENT-SEGMENTS'];
  for (const level of renditions) {
    // Use the shorter axis to handle landscape and portrait without stretching or upscaling.
    const scale = `min(1\\,${level.shortEdge}/min(iw\\,ih))`;
    await run(process.env.FFMPEG_PATH || 'ffmpeg', [
      '-nostdin', '-v', 'error', '-y', '-filter_threads', '2', ...inputArgs, '-i', input,
      '-map', '0:v:0', '-map', '0:a:0?', '-map_metadata', '-1', '-sn', '-dn',
      '-vf', `scale=max(2\\,trunc(iw*${scale}/2)*2):max(2\\,trunc(ih*${scale}/2)*2),format=yuv420p`,
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '24', '-threads', '2',
      '-maxrate', level.maxRate, '-bufsize', level.buffer, '-sc_threshold', '0', '-flags', '+cgop',
      '-force_key_frames', 'expr:gte(t,n_forced*4)', '-c:a', 'aac', '-b:a', '96k',
      '-f', 'hls', '-hls_time', '4', '-hls_playlist_type', 'vod', '-hls_flags', 'independent_segments',
      '-hls_segment_filename', path.join(dir, `${level.name}-segment%05d.ts`),
      path.join(dir, `${level.name}.m3u8`),
    ], VIDEO_TIMEOUT_MS);
    master.push(`#EXT-X-STREAM-INF:BANDWIDTH=${await variantBandwidth(dir, level.name)}`, `${level.name}.m3u8`);
  }
  await writeFile(path.join(dir, HLS_PLAYLIST), master.join('\n') + '\n', 'utf8');
  await run(process.env.FFMPEG_PATH || 'ffmpeg', [
    '-nostdin', '-v', 'error', '-y', '-filter_threads', '2', ...inputArgs, '-i', input,
    '-map', '0:v:0', '-frames:v', '1', '-vf', 'scale=320:-2',
    '-threads', '2', path.join(dir, HLS_THUMBNAIL),
  ], 30_000);
  const files = (await readdir(dir)).filter(isDemoAsset);
  return { files, durationSeconds: Math.ceil(seconds) };
}

export function isDemoPlaylist(name: string) {
  return name === HLS_PLAYLIST || variantPlaylist.test(name);
}

export function isDemoAsset(name: string) {
  return isDemoPlaylist(name) || name === HLS_THUMBNAIL || /^segment\d{5}\.ts$/.test(name) || variantSegment.test(name);
}

export function demoAssetType(name: string) {
  if (isDemoPlaylist(name)) return 'application/vnd.apple.mpegurl';
  if (name === HLS_THUMBNAIL) return 'image/jpeg';
  return 'video/mp2t';
}
