import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { env } from '../../config/env';
import { StorageProviderAdapter, StorageUploadRequest, StorageUploadResult } from './storage.interface';

const UPLOAD_ROOT = path.resolve(process.cwd(), 'uploads');

function sanitizeExtension(fileName: string): string {
  const ext = path.extname(fileName).toLowerCase();
  return /^[.a-z0-9]{1,10}$/.test(ext) ? ext : '';
}

export class LocalStorageAdapter implements StorageProviderAdapter {
  isConfigured(): boolean {
    return true;
  }

  async upload(request: StorageUploadRequest): Promise<StorageUploadResult> {
    const safeFolder = request.folder.replace(/[^a-zA-Z0-9/_-]/g, '');
    const targetDir = path.join(UPLOAD_ROOT, safeFolder);
    await fs.mkdir(targetDir, { recursive: true });

    const ext = sanitizeExtension(request.fileName);
    const uniqueName = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${ext}`;
    const fullPath = path.join(targetDir, uniqueName);
    await fs.writeFile(fullPath, request.buffer);

    const storageKey = `${safeFolder}/${uniqueName}`.replace(/\\/g, '/');
    const url = `${env.BACKEND_URL}/uploads/${storageKey}`;
    return { url, storageKey, provider: 'local' };
  }

  async delete(storageKey: string): Promise<void> {
    const resolved = path.resolve(UPLOAD_ROOT, storageKey);
    if (!resolved.startsWith(UPLOAD_ROOT)) return;
    await fs.unlink(resolved).catch(() => undefined);
  }
}

export const LOCAL_UPLOAD_ROOT = UPLOAD_ROOT;
