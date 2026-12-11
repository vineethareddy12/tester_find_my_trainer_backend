import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import type { Request, Response } from 'express';
import multer from 'multer';
import sharp from 'sharp';
import { PDFDocument } from 'pdf-lib';
import { z } from 'zod';
import { env } from '../../config/env';
import { prisma } from '../../config/database';
import { AppError, BadRequestError, ConflictError, NotFoundError, UnauthorizedError } from '../../common/errors';
import { localMediaPath, mediaProvider, signedUpload, copySource, isMissingMedia, writeManagedObject, removeManagedObject } from './storage';

export { publicMediaUrl, privateMediaUrl, managedObjectUrl, openManagedObject, downloadMediaTo, writeManagedObject, removeManagedObject, deleteMediaObject } from './storage';

const fileInfo = z.object({
  fileName: z.string().trim().min(1).max(255),
  mimeType: z.string().trim().min(1).max(100),
  sizeBytes: z.number().int().positive(),
});
const extensions: Record<string, string> = {
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp',
  'application/pdf': 'pdf', 'video/mp4': 'mp4', 'video/webm': 'webm',
  'video/quicktime': 'mov',
};
const expired = () => new AppError(410, 'Upload authorization has expired', 'MEDIA_UPLOAD_EXPIRED');
const identity = (req: Request) => {
  if (!req.user) throw new UnauthorizedError();
  return req.user.id;
};

export async function authorizeMedia(req: Request, opts: { purpose: string; maxBytes: number; allowedMimeTypes: readonly string[]; targetId?: string | null }) {
  const parsed = fileInfo.safeParse(req.body);
  if (!parsed.success) throw new BadRequestError('Provide fileName, mimeType and a positive integer sizeBytes');
  const input = parsed.data;
  const ownerId = identity(req);
  if (/[\x00-\x1f\x7f]/.test(input.fileName)) throw new BadRequestError('Invalid file name');
  if (input.sizeBytes > opts.maxBytes) throw new AppError(413, 'File is larger than the permitted limit', 'MEDIA_TOO_LARGE');
  if (!opts.allowedMimeTypes.includes(input.mimeType) || !extensions[input.mimeType]) throw new AppError(415, 'Unsupported file type', 'MEDIA_TYPE_NOT_ALLOWED');
  const provider = mediaProvider();
  const id = randomUUID();
  const stage = `staging/${opts.purpose.toLowerCase()}/${id}/source`;
  const expiresAt = new Date(Date.now() + 900_000);
  const upload = provider === 's3'
    ? await signedUpload(stage, input.mimeType, input.sizeBytes)
    : { url: `${env.BACKEND_URL.replace(/\/+$/, '')}${req.originalUrl.split('?')[0]}?uploadId=${id}`, method: 'POST' as const, fields: { uploadId: id } };
  const row = await prisma.managedMedia.create({
    data: { id, ownerId, purpose: opts.purpose, provider, stagingKey: stage, ...input, expiresAt, targetId: opts.targetId ?? null },
  });
  return { uploadId: id, expiresAt: row.expiresAt.toISOString(), upload, provider, status: row.status };
}

export async function loadOwnedMedia(ownerId: string, id: string, purposes: readonly string[]) {
  if (!z.string().uuid().safeParse(id).success) throw new NotFoundError('Upload not found');
  const row = await prisma.managedMedia.findFirst({ where: { id, ownerId, purpose: { in: [...purposes] } } });
  if (!row) throw new NotFoundError('Upload not found');
  return row;
}

export async function transferMedia(req: Request, res: Response, opts: { purposes: readonly string[]; maxBytes: number }) {
  // Verify ownership/expiry before consuming multipart bytes. Multipart field order is not trusted.
  const queryId = req.query.uploadId;
  if (typeof queryId !== 'string') throw new BadRequestError('Use the authorized upload URL including its uploadId');
  const row = await loadOwnedMedia(identity(req), queryId, opts.purposes);
  if (row.provider !== 'local' || mediaProvider() !== 'local') throw new ConflictError('Send the file to the storage destination returned by authorization');
  if (row.status !== 'UPLOAD_AUTHORIZED') throw new ConflictError('This upload can no longer receive a file');
  if (row.expiresAt <= new Date()) throw expired();
  const stage = localMediaPath(row.stagingKey);
  const temp = path.join(path.dirname(stage), `${randomUUID()}.part`);
  await fs.mkdir(path.dirname(stage), { recursive: true });
  try {
    const parse = multer({
      storage: multer.diskStorage({
        destination: path.dirname(stage),
        filename: (_req, _file, cb) => cb(null, path.basename(temp)),
      }),
      limits: { files: 1, fields: 1, parts: 3, fieldSize: 120, fileSize: Math.min(row.sizeBytes, opts.maxBytes) + 1 },
    }).single('file');
    await new Promise<void>((resolve, reject) => parse(req, res, (err) => err ? reject(err) : resolve()));
    if (req.body?.uploadId !== undefined && req.body.uploadId !== row.id) throw new BadRequestError('The upload ID does not match its authorization');
    if (!req.file || req.file.size !== row.sizeBytes) throw new AppError(422, 'Uploaded size does not match authorization', 'MEDIA_SIZE_MISMATCH');
    if (row.expiresAt <= new Date()) throw expired();
    try { await fs.link(temp, stage); }
    catch (err) { if ((err as NodeJS.ErrnoException).code !== 'EEXIST') throw err; else throw new ConflictError('This upload already has a file'); }
    return row;
  } finally { await fs.rm(temp, { force: true }); }
}

async function verify(source: string, mime: string, output: string) {
  const invalid = () => new AppError(422, 'Uploaded contents do not match the authorized file type', 'MEDIA_VALIDATION_FAILED');
  if (mime.startsWith('image/')) {
    try {
      const img = sharp(source, { limitInputPixels: 25_000_000, failOn: 'warning' });
      const meta = await img.metadata();
      const format = extensions[mime] === 'jpg' ? 'jpeg' : extensions[mime];
      if (meta.format !== format || !meta.width || !meta.height || (meta.pages ?? 1) > 1) throw invalid();
      await img.rotate().toFormat(format as 'jpeg' | 'png' | 'webp').toFile(output);
      return output;
    } catch { throw invalid(); }
  }
  const fh = await fs.open(source, 'r');
  try {
    const { size } = await fh.stat();
    const first = Buffer.alloc(Math.min(4096, size)); await fh.read(first, 0, first.length, 0);
    if (mime === 'application/pdf') {
      const last = Buffer.alloc(Math.min(4096, size)); await fh.read(last, 0, last.length, size - last.length);
      if (!first.toString('ascii', 0, 5).startsWith('%PDF-') || !/%%EOF[\s\x00]*$/.test(last.toString('latin1'))) throw invalid();
      try {
        const pdf = await PDFDocument.load(await fs.readFile(source), { throwOnInvalidObject: true, updateMetadata: false });
        if (pdf.getPageCount() === 0) throw invalid();
      } catch { throw invalid(); }
    } else if (mime === 'video/webm') {
      if (first.readUInt32BE(0) !== 0x1A45DFA3 || !first.includes(Buffer.from('webm'))) throw invalid();
    } else if (mime === 'video/mp4' || mime === 'video/quicktime') {
      if (first.length < 12 || first.toString('ascii', 4, 8) !== 'ftyp') throw invalid();
    } else throw invalid();
    return source;
  } catch (err) {
    if (err instanceof RangeError) throw invalid();
    throw err;
  } finally { await fh.close(); }
}

export async function finalizeMedia(ownerId: string, id: string, purposes: readonly string[]) {
  const row = await loadOwnedMedia(ownerId, id, purposes);
  if (row.status === 'READY') return row;
  if (row.status !== 'UPLOAD_AUTHORIZED') throw new ConflictError('This upload cannot be completed');
  if (row.expiresAt <= new Date()) throw expired();
  const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'fmt-upload-'));
  const input = path.join(temporary, 'input');
  const output = path.join(temporary, 'validated');
  // Every attempt has a unique final key, so competing requests cannot replace the winning bytes.
  const key = `files/${row.purpose.toLowerCase()}/${row.id}/${randomUUID()}.${extensions[row.mimeType]}`;
  let retained = false;
  try {
    try { await copySource(row.provider, row.stagingKey, row.sizeBytes, input); }
    catch (err) { if (isMissingMedia(err)) throw new ConflictError('Upload the file before confirming'); throw err; }
    const verified = await verify(input, row.mimeType, output);
    const size = (await fs.stat(verified)).size;
    if (row.mimeType.startsWith('image/') && size > (row.purpose === 'PHOTO' ? 5 : 10) * 1024 * 1024) throw new AppError(422, 'Validated image exceeds the permitted output size', 'MEDIA_VALIDATION_FAILED');
    await writeManagedObject(row.provider, key, verified, row.mimeType);
    const outcome = await prisma.managedMedia.updateMany({
      where: { id, ownerId, status: 'UPLOAD_AUTHORIZED' },
      data: { status: 'READY', storageKey: key, actualMimeType: row.mimeType, actualSizeBytes: size, completedAt: new Date() },
    });
    retained = outcome.count === 1;
    if (retained) await removeManagedObject(row.provider, row.stagingKey).catch(() => undefined);
    const current = await loadOwnedMedia(ownerId, id, purposes);
    if (current.status !== 'READY') throw new ConflictError('This upload cannot be completed');
    return current;
  } catch (err) {
    if (err instanceof AppError && ['MEDIA_VALIDATION_FAILED', 'MEDIA_SIZE_MISMATCH'].includes(err.code)) {
      await prisma.managedMedia.updateMany({ where: { id, ownerId, status: 'UPLOAD_AUTHORIZED' }, data: { status: 'FAILED' } });
    }
    throw err;
  } finally {
    if (!retained) await removeManagedObject(row.provider, key).catch(() => undefined);
    await fs.rm(temporary, { recursive: true, force: true });
  }
}
