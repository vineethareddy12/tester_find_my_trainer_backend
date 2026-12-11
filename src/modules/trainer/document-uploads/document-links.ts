import { Prisma } from '@prisma/client';
import { BadRequestError, ConflictError, NotFoundError } from '../../../common/errors';
import { logger } from '../../../common/services/logger.service';
import { prisma } from '../../../config/database';
import { deleteMediaObject } from '../../../integrations/media';

export const profileDocumentPurposes = ['RESUME', 'IDENTITY_PROOF', 'QUALIFICATION'] as const;
export type ProfileDocumentPurpose = typeof profileDocumentPurposes[number];
export const documentPurposes = [...profileDocumentPurposes, 'CERTIFICATE'] as const;

export async function claimDocumentFile(
  tx: Prisma.TransactionClient,
  userId: string,
  uploadId: string,
  purpose: typeof documentPurposes[number],
  recordId: string,
) {
  const file = await tx.managedMedia.findFirst({ where: { id: uploadId, ownerId: userId } });
  if (!file) throw new NotFoundError('Document upload not found');
  if (file.purpose !== purpose) throw new BadRequestError('Document purpose does not match this record');
  if (file.status !== 'READY' || !file.storageKey) throw new ConflictError('Document validation is not complete');

  // This guard is the attachment claim. It commits or rolls back with the target write.
  const { count } = await tx.managedMedia.updateMany({
    where: { id: uploadId, ownerId: userId, purpose, status: 'READY', targetId: null },
    data: { targetId: recordId },
  });
  if (!count) throw new ConflictError('This document upload has already been attached');
  return file;
}

export async function removeDetachedDocumentFile(fileId: string) {
  try {
    const file = await prisma.managedMedia.findUnique({ where: { id: fileId } });
    if (!file || !file.targetId || !file.storageKey || !documentPurposes.some((purpose) => purpose === file.purpose)) return;

    const [documentCount, certificationCount] = await Promise.all([
      prisma.trainerDocument.count({ where: { fileId } }),
      prisma.trainerCertification.count({ where: { fileId } }),
    ]);
    if (documentCount || certificationCount) return;

    // Keep the claim, so an old READY upload ID cannot later be reattached.
    await prisma.managedMedia.updateMany({
      where: { id: fileId, status: 'READY', targetId: file.targetId },
      data: { status: 'ARCHIVED' },
    });
    await deleteMediaObject(file);
  } catch (err) {
    logger.warn('Detached document storage cleanup failed', {
      fileId,
      error: err instanceof Error ? err.name : 'Error',
    });
  }
}
