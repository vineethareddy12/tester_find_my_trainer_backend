import { createReadStream, createWriteStream } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import { S3Client, GetObjectCommand, HeadObjectCommand, PutObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { createPresignedPost } from '@aws-sdk/s3-presigned-post';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import jwt from 'jsonwebtoken';
import type { ManagedMedia } from '@prisma/client';
import { env } from '../../config/env';
import { AppError, NotFoundError } from '../../common/errors';

const root = path.resolve(env.UPLOAD_DIR, '.managed');
const bucket = () => {
  if (!env.S3_BUCKET || !env.AWS_REGION) throw new AppError(503, 'S3 media storage is not configured');
  return env.S3_BUCKET;
};
let s3Client: S3Client | undefined;
function s3() {
  bucket();
  return (s3Client ??= new S3Client({
    region: env.AWS_REGION!,
    ...(env.S3_ENDPOINT ? { endpoint: env.S3_ENDPOINT } : {}),
    forcePathStyle: env.S3_FORCE_PATH_STYLE,
  }));
}
export type ReadMode = 'preview' | 'download';
export interface MediaGrant { key: string; mode: ReadMode; mime: string; fileName?: string; scope: 'managed-file' }
export const apiUrl = (p: string) => `${env.BACKEND_URL.replace(/\/+$/, '')}${env.API_PREFIX.replace(/\/+$/, '')}${p}`;

export function localMediaPath(key: string) {
  if (!/^(?:staging|files|hls|video|demos)\/[A-Za-z0-9][A-Za-z0-9/_.-]*$/.test(key) || key.split('/').some((p) => p === '..' || p === '.')) {
    throw new NotFoundError('Media not found');
  }
  return path.join(root, ...key.split('/'));
}
export function mediaProvider() {
  if (env.STORAGE_PROVIDER === 'cloudinary') throw new AppError(503, 'Set STORAGE_PROVIDER to local or s3 for new uploads', 'MEDIA_PROVIDER_NOT_CONFIGURED');
  return env.STORAGE_PROVIDER;
}
export function isMissingMedia(err: unknown) {
  const e = err as {name?: string;code?: string;$metadata?: {httpStatusCode?: number}} | undefined;
  return e?.code === 'ENOENT' || e?.name === 'NoSuchKey' || e?.name === 'NotFound' || e?.$metadata?.httpStatusCode === 404;
}
export async function signedUpload(key: string, mime: string, size: number) {
  const post = await createPresignedPost(s3(), {
    Bucket: bucket(), Key: key, Expires: 900,
    Fields: { 'Content-Type': mime },
    Conditions: [['eq', '$Content-Type', mime], ['content-length-range', size, size]],
  });
  return { ...post, method: 'POST' as const };
}
export async function openManagedObject(provider: string, key: string): Promise<Readable> {
  if (provider === 'local') {
    const location = localMediaPath(key);
    await fs.access(location);
    return createReadStream(location);
  }
  if (provider !== 's3') throw new NotFoundError('Media not found');
  const result = await s3().send(new GetObjectCommand({ Bucket: bucket(), Key: key }));
  if (!result.Body) throw new NotFoundError('Media not found');
  return result.Body as Readable;
}
export async function copySource(provider: string, key: string, expectedSize: number, destination: string) {
  if (provider === 'local') {
    const source = localMediaPath(key);
    const stat = await fs.stat(source);
    if (stat.size !== expectedSize) throw new AppError(422, 'Uploaded size does not match authorization', 'MEDIA_SIZE_MISMATCH');
    await fs.copyFile(source, destination);
    return;
  }
  if (provider !== 's3') throw new NotFoundError('Media not found');
  const head = await s3().send(new HeadObjectCommand({ Bucket: bucket(), Key: key }));
  if (head.ContentLength !== expectedSize || !head.ETag) throw new AppError(422, 'Uploaded size does not match authorization', 'MEDIA_SIZE_MISMATCH');
  const object = await s3().send(new GetObjectCommand({ Bucket: bucket(), Key: key, IfMatch: head.ETag, ...(head.VersionId ? { VersionId: head.VersionId } : {}) }));
  if (!object.Body || object.ContentLength !== expectedSize) throw new AppError(422, 'Uploaded file changed during confirmation', 'MEDIA_SIZE_MISMATCH');
  await pipeline(object.Body as Readable, createWriteStream(destination, { flags: 'wx' }));
  if ((await fs.stat(destination)).size !== expectedSize) throw new AppError(422, 'Uploaded size does not match authorization', 'MEDIA_SIZE_MISMATCH');
}

export async function downloadMediaTo(row: ManagedMedia, destination: string) {
  if (!row.storageKey) throw new NotFoundError('Media is not ready');
  await pipeline(await openManagedObject(row.provider, row.storageKey), createWriteStream(destination));
}
export async function writeManagedObject(provider: string, key: string, sourcePath: string, mimeType: string) {
  if (provider === 'local') {
    const destination = localMediaPath(key);
    await fs.mkdir(path.dirname(destination), { recursive: true });
    await fs.copyFile(sourcePath, destination);
    return;
  }
  if (provider !== 's3') throw new NotFoundError('Media not found');
  const stat = await fs.stat(sourcePath);
  await s3().send(new PutObjectCommand({
    Bucket: bucket(), Key: key, Body: createReadStream(sourcePath), ContentLength: stat.size,
    ContentType: mimeType, CacheControl: 'private, max-age=0',
  }));
}
export async function removeManagedObject(provider: string, key: string) {
  if (provider === 'local') await fs.rm(localMediaPath(key), { force: true });
  else if (provider === 's3') await s3().send(new DeleteObjectCommand({ Bucket: bucket(), Key: key }));
}
export function safeName(name?: string) {
  return (name || 'file').replace(/[^A-Za-z0-9_.-]/g, '_').slice(0, 130) || 'file';
}
export async function managedObjectUrl(provider: string, key: string, mode: ReadMode, mime?: string, fileName?: string) {
  const extension = path.extname(key);
  const type = mime || ({
    '.m3u8': 'application/vnd.apple.mpegurl', '.ts': 'video/mp2t', '.m4s': 'video/iso.segment',
    '.mp4': 'video/mp4', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp',
  } as Record<string, string>)[extension] || 'application/octet-stream';
  if (provider === 's3') return getSignedUrl(s3(), new GetObjectCommand({
    Bucket: bucket(), Key: key, ResponseContentType: type,
    ResponseContentDisposition: `${mode === 'preview' ? 'inline' : 'attachment'}; filename="${safeName(fileName)}"`,
    ResponseCacheControl: 'private, no-store',
  }), { expiresIn: 300 });
  if (provider !== 'local') throw new NotFoundError('Media not found');
  const grant: MediaGrant = { key, mode, mime: type, fileName: safeName(fileName), scope: 'managed-file' };
  return apiUrl(`/media/files/${jwt.sign(grant, env.JWT_ACCESS_SECRET, { algorithm: 'HS256', expiresIn: 300 })}`);
}
export function verifyMediaGrant(token: string): MediaGrant {
  try {
    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET, { algorithms: ['HS256'] }) as MediaGrant;
    if (decoded.scope !== 'managed-file' || typeof decoded.key !== 'string') throw new Error('Invalid media grant');
    return decoded;
  } catch { throw new AppError(403, 'Invalid or expired media URL', 'MEDIA_ACCESS_EXPIRED'); }
}
export function privateMediaUrl(row: ManagedMedia, mode: ReadMode) {
  if (row.status !== 'READY' || !row.storageKey) throw new NotFoundError('File is not ready');
  return managedObjectUrl(row.provider, row.storageKey, mode, row.actualMimeType ?? row.mimeType, row.fileName);
}
export async function deleteMediaObject(row: ManagedMedia) {
  if (row.storageKey) await removeManagedObject(row.provider, row.storageKey);
}
export function publicMediaUrl(row: Pick<ManagedMedia, 'id'>) {
  return apiUrl(`/media/photos/${row.id}`);
}
