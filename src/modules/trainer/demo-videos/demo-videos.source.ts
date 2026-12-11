import { randomUUID } from 'node:crypto';
import { CopyObjectCommand, HeadObjectCommand, S3Client } from '@aws-sdk/client-s3';
import type { ManagedMedia } from '@prisma/client';
import { AppError, ConflictError } from '../../../common/errors';
import { prisma } from '../../../config/database';
import { env } from '../../../config/env';
import { finalizeMedia, loadOwnedMedia, removeManagedObject } from '../../../integrations/media';

let client: S3Client | undefined;

function missing(error: unknown) {
  const err = error as { name?: string; $metadata?: { httpStatusCode?: number } };
  return err?.name === 'NotFound' || err?.name === 'NoSuchKey' || err?.$metadata?.httpStatusCode === 404;
}

/**
 * Pin S3 video bytes with a conditional S3-to-S3 copy, so Express never downloads or
 * forwards the upload. The asynchronous processor performs the actual container validation.
 */
export async function commitDemoSource(row: ManagedMedia) {
  if (row.status === 'READY') return row;
  if (row.provider === 'local') return finalizeMedia(row.ownerId, row.id, ['DEMO_VIDEO']);
  if (row.provider !== 's3' || !env.S3_BUCKET || !env.AWS_REGION) throw new ConflictError('Video storage is not configured');
  if (row.status !== 'UPLOAD_AUTHORIZED') throw new ConflictError('This video upload cannot be completed');
  if (row.expiresAt <= new Date()) throw new AppError(410, 'Upload authorization has expired', 'MEDIA_UPLOAD_EXPIRED');

  const bucket = env.S3_BUCKET;
  const s3 = (client ??= new S3Client({
    region: env.AWS_REGION,
    ...(env.S3_ENDPOINT ? { endpoint: env.S3_ENDPOINT } : {}),
    forcePathStyle: env.S3_FORCE_PATH_STYLE,
  }));
  let head;
  try {
    head = await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: row.stagingKey }));
  } catch (error) {
    if (missing(error)) throw new ConflictError('Upload the video file before confirming');
    throw error;
  }
  if (head.ContentLength !== row.sizeBytes || head.ContentType !== row.mimeType || !head.ETag) {
    throw new AppError(422, 'Uploaded video size or MIME metadata does not match the authorization', 'MEDIA_VALIDATION_FAILED');
  }

  const key = `files/demo_video/${row.id}/${randomUUID()}.source`;
  const objectPath = `${bucket}/${row.stagingKey.split('/').map(encodeURIComponent).join('/')}`;
  const copySource = head.VersionId ? `${objectPath}?versionId=${encodeURIComponent(head.VersionId)}` : objectPath;
  let retained = false;
  try {
    try {
      await s3.send(new CopyObjectCommand({
        Bucket: bucket, Key: key, CopySource: copySource, CopySourceIfMatch: head.ETag,
        MetadataDirective: 'REPLACE', ContentType: row.mimeType, CacheControl: 'private, no-store',
      }));
    } catch (error) {
      const code = (error as { $metadata?: { httpStatusCode?: number } })?.$metadata?.httpStatusCode;
      if (code === 412 || missing(error)) throw new ConflictError('The upload changed during confirmation; try again');
      throw error;
    }
    const saved = await prisma.managedMedia.updateMany({
      where: { id: row.id, ownerId: row.ownerId, status: 'UPLOAD_AUTHORIZED' },
      data: {
        status: 'READY', storageKey: key, actualMimeType: row.mimeType,
        actualSizeBytes: row.sizeBytes, completedAt: new Date(),
      },
    });
    retained = saved.count > 0;
    if (retained) await removeManagedObject('s3', row.stagingKey).catch(() => undefined);
    const definitive = await loadOwnedMedia(row.ownerId, row.id, ['DEMO_VIDEO']);
    if (definitive.status !== 'READY') throw new ConflictError('The upload could not be completed');
    return definitive;
  } finally {
    if (!retained) await removeManagedObject('s3', key).catch(() => undefined);
  }
}
