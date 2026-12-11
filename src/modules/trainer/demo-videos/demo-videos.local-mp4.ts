import { open } from 'node:fs/promises';
import type { ManagedMedia } from '@prisma/client';
import { AppError } from '../../../common/errors';
import { localMediaPath } from '../../../integrations/media/storage';

export const LOCAL_MP4_ERROR = 'Local demo videos must be playable H.264 MP4 files with a video track. Export as MP4 (H.264; use AAC if there is audio) and try again.';
const MAX_METADATA_BYTES = 8 * 1024 * 1024;
const MAX_BOXES = 4096;

function rejected(): never {
  throw new AppError(422, LOCAL_MP4_ERROR, 'DEMO_LOCAL_MP4_REQUIRED');
}

type Box = { name: string; start: number; end: number };
function boxAt(data: Buffer, offset: number, end: number): Box {
  if (offset + 8 > end || offset + 8 > data.length) return rejected();
  let length = data.readUInt32BE(offset);
  let header = 8;
  if (length === 1) {
    if (offset + 16 > end || offset + 16 > data.length) return rejected();
    const size = data.readBigUInt64BE(offset + 8);
    if (size > BigInt(Number.MAX_SAFE_INTEGER)) return rejected();
    length = Number(size);
    header = 16;
  }
  if (!length) length = end - offset;
  if (length < header || length > end - offset) return rejected();
  return { name: data.toString('ascii', offset + 4, offset + 8), start: offset + header, end: offset + length };
}

function children(data: Buffer, parent: Pick<Box, 'start' | 'end'>) {
  const result: Box[] = [];
  for (let pos = parent.start; pos < parent.end;) {
    if (result.length >= MAX_BOXES) return rejected();
    const item = boxAt(data, pos, parent.end);
    result.push(item);
    pos = item.end;
  }
  return result;
}

function videoDuration(metadata: Buffer) {
  const top = children(metadata, { start: 0, end: metadata.length });
  const box = (parent: Box | undefined, name: string) => parent && children(metadata, parent).find((item) => item.name === name);
  const movie = top.find((item) => item.name === 'mvhd');
  if (!movie) return rejected();
  const header = metadata.subarray(movie.start, movie.end);
  const version = header[0];
  if ((version !== 0 && version !== 1) || header.length < (version === 1 ? 32 : 20)) return rejected();
  const scale = header.readUInt32BE(version ? 20 : 12);
  const count = version ? Number(header.readBigUInt64BE(24)) : header.readUInt32BE(16);
  const duration = count / scale;
  if (!Number.isFinite(duration) || duration < 0.1 || duration > 7200) return rejected();

  const hasVideo = top.filter((item) => item.name === 'trak').some((track) => {
    const media = box(track, 'mdia');
    const handler = box(media, 'hdlr');
    const samples = box(box(box(media, 'minf'), 'stbl'), 'stsd');
    if (!handler || handler.end - handler.start < 12 ||
        metadata.toString('ascii', handler.start + 8, handler.start + 12) !== 'vide' ||
        !samples || samples.end - samples.start < 8) return false;
    return children(metadata, { start: samples.start + 8, end: samples.end }).some((entry) =>
      ['avc1', 'avc3'].includes(entry.name) && entry.end - entry.start > 78 &&
      (box({ ...entry, start: entry.start + 78 }, 'avcC')?.name === 'avcC'));
  });
  return hasVideo ? Math.ceil(duration) : rejected();
}

export async function validateLocalDemoMp4(media: ManagedMedia): Promise<number> {
  if (media.provider !== 'local' || media.mimeType !== 'video/mp4' || media.status !== 'READY' || !media.storageKey) return rejected();
  const file = await open(localMediaPath(media.storageKey), 'r');
  try {
    const { size } = await file.stat();
    const read = async (offset: number, length: number) => {
      const bytes = Buffer.alloc(length);
      if ((await file.read(bytes, 0, length, offset)).bytesRead !== length) return rejected();
      return bytes;
    };
    let hasMp4 = false;
    let hasBytes = false;
    let metadata: Buffer | undefined;
    for (let pos = 0, count = 0; pos < size; count++) {
      if (count >= MAX_BOXES || size - pos < 8) return rejected();
      const header = await read(pos, Math.min(16, size - pos));
      // The buffer contains only the box header; its declared end is relative to the file.
      const entry = boxAt(header, 0, size - pos);
      if (entry.name === 'ftyp') {
        if (count !== 0 || entry.end - entry.start < 8) return rejected();
        const brand = (await read(pos + entry.start, 4)).toString('ascii');
        hasMp4 = brand !== 'qt  ';
      } else if (entry.name === 'moov') {
        const length = entry.end - entry.start;
        if (metadata || length > MAX_METADATA_BYTES || length === 0) return rejected();
        metadata = await read(pos + entry.start, length);
      } else if (entry.name === 'mdat') {
        hasBytes ||= entry.end > entry.start;
      }
      pos += entry.end;
    }
    return hasMp4 && hasBytes && metadata ? videoDuration(metadata) : rejected();
  } finally {
    await file.close();
  }
}
