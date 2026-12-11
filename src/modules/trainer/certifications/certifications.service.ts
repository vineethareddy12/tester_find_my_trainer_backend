import { randomUUID } from 'node:crypto';
import { ConflictError, NotFoundError } from '../../../common/errors';
import { prisma } from '../../../config/database';
import { claimDocumentFile, removeDetachedDocumentFile } from '../document-uploads/document-links';
import {
  getTrainerProfileOrThrow,
  recalculateProfileCompletion,
  requireEditableTrainerAccount,
} from '../trainer.shared';
import { trainerCertificationsRepository } from './certifications.repository';

export const trainerCertificationsService = {
  async list(userId: string) {
    const profile = await getTrainerProfileOrThrow(userId);
    return trainerCertificationsRepository.listByTrainer(profile.id);
  },

  async create(
    userId: string,
    payload: {
      title: string;
      issuingBody: string;
      issueDate?: string | null;
      expiryDate?: string | null;
      credentialId?: string | null;
      uploadId?: string | null;
    },
  ) {
    const profile = await getTrainerProfileOrThrow(userId);
    requireEditableTrainerAccount(profile.accountStatus);

    const created = await prisma.$transaction(async (tx) => {
      const id = randomUUID();
      const file = payload.uploadId
        ? await claimDocumentFile(tx, userId, payload.uploadId, 'CERTIFICATE', id)
        : undefined;
      return tx.trainerCertification.create({
        data: {
          id,
          trainerProfileId: profile.id,
          title: payload.title,
          issuingBody: payload.issuingBody,
          issueDate: payload.issueDate ? new Date(payload.issueDate) : null,
          expiryDate: payload.expiryDate ? new Date(payload.expiryDate) : null,
          credentialId: payload.credentialId,
          fileId: file?.id,
        },
      });
    });
    await recalculateProfileCompletion(profile.id);
    return created;
  },

  async update(
    userId: string,
    id: string,
    payload: {
      title?: string;
      issuingBody?: string;
      issueDate?: string | null;
      expiryDate?: string | null;
      credentialId?: string | null;
      uploadId?: string | null;
    },
  ) {
    const profile = await getTrainerProfileOrThrow(userId);
    requireEditableTrainerAccount(profile.accountStatus);

    const existing = await trainerCertificationsRepository.findOwned(id, profile.id);
    if (!existing) throw new NotFoundError('Certification not found');

    const { uploadId, issueDate, expiryDate, ...metadata } = payload;
    const updated = await prisma.$transaction(async (tx) => {
      const replacement = typeof uploadId === 'string'
        ? await claimDocumentFile(tx, userId, uploadId, 'CERTIFICATE', id)
        : null;
      const changed = await tx.trainerCertification.updateMany({
        where: { id, trainerProfileId: profile.id, fileId: existing.fileId },
        data: {
          ...metadata,
          issueDate: issueDate === undefined ? undefined : issueDate ? new Date(issueDate) : null,
          expiryDate: expiryDate === undefined ? undefined : expiryDate ? new Date(expiryDate) : null,
          ...(uploadId !== undefined ? { fileId: replacement?.id ?? null, certificateFileUrl: null } : {}),
        },
      });
      if (!changed.count) throw new ConflictError('Certification attachment changed; reload and try again');
      return tx.trainerCertification.findUniqueOrThrow({ where: { id } });
    });
    if (uploadId !== undefined && existing.fileId) await removeDetachedDocumentFile(existing.fileId);
    return updated;
  },

  async remove(userId: string, id: string) {
    const profile = await getTrainerProfileOrThrow(userId);
    requireEditableTrainerAccount(profile.accountStatus);

    const existing = await trainerCertificationsRepository.findOwned(id, profile.id);
    if (!existing) throw new NotFoundError('Certification not found');

    const removed = await trainerCertificationsRepository.delete(id);
    if (removed.fileId) await removeDetachedDocumentFile(removed.fileId);
    await recalculateProfileCompletion(profile.id);
    return { deleted: true };
  },
};
