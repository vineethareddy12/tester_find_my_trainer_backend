import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/database';
import { NotFoundError } from '../../common/errors';
import { asyncHandler } from '../../middleware/asyncHandler';
import { localMediaPath, managedObjectUrl, safeName, verifyMediaGrant } from './storage';

export const managedMediaRouter = Router();

managedMediaRouter.get('/files/:token', asyncHandler(async (req, res, next) => {
  const token = typeof req.params.token === 'string' ? req.params.token : '';
  const grant = verifyMediaGrant(token);
  if (grant.key.startsWith('staging/')) throw new NotFoundError('File not found');
  // Document grants stop being usable once the corresponding record is removed.
  if (grant.key.startsWith('files/') && !grant.key.startsWith('files/demo_video/')) {
    const row = await prisma.managedMedia.findUnique({
      where: { storageKey: grant.key }, select: { status: true, document: { select: { id: true } }, certification: { select: { id: true } }, photo: { select: { id: true } } },
    });
    if (!row || row.status !== 'READY' || (!row.document && !row.certification && !row.photo)) throw new NotFoundError('File not found');
  }
  res.type(grant.mime);
  res.set({
    'Cache-Control': 'private, no-store',
    'Content-Disposition': `${grant.mode === 'download' ? 'attachment' : 'inline'}; filename="${safeName(grant.fileName)}"`,
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
  });
  res.sendFile(localMediaPath(grant.key), { dotfiles: 'allow', cacheControl: false }, (error) => {
    if (error) next(new NotFoundError('File not found'));
  });
}));

managedMediaRouter.get('/photos/:id', asyncHandler(async (req, res, next) => {
  const id = z.string().uuid().safeParse(req.params.id);
  if (!id.success) throw new NotFoundError('Photo not found');
  const row = await prisma.managedMedia.findFirst({
    where: { id: id.data, purpose: 'PHOTO', status: 'READY', photo: { isNot: null } },
  });
  if (!row?.storageKey || !row.actualMimeType?.startsWith('image/')) throw new NotFoundError('Photo not found');
  res.set({ 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' });
  if (row.provider === 's3') return res.redirect(302, await managedObjectUrl('s3', row.storageKey, 'preview', row.actualMimeType, row.fileName));
  if (row.provider !== 'local') throw new NotFoundError('Photo not found');
  res.type(row.actualMimeType);
  res.sendFile(localMediaPath(row.storageKey), { dotfiles: 'allow', cacheControl: false }, (error) => {
    if (error) next(new NotFoundError('Photo not found'));
  });
}));
