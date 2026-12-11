import { env } from '../../config/env';
import { CloudinaryStorageAdapter } from './cloudinaryStorage.adapter';
import { LocalStorageAdapter } from './localStorage.adapter';
import { StorageProviderAdapter, StorageUploadRequest, StorageUploadResult, UploadResourceType } from './storage.interface';

const localAdapter = new LocalStorageAdapter();
const cloudinaryAdapter = new CloudinaryStorageAdapter();

function getActiveAdapter(): StorageProviderAdapter {
  if (env.STORAGE_PROVIDER === 'cloudinary') {
    return cloudinaryAdapter;
  }
  return localAdapter;
}

export const storageService = {
  getProviderName(): string {
    return env.STORAGE_PROVIDER;
  },

  isCloudConfigured(): boolean {
    return cloudinaryAdapter.isConfigured();
  },

  async upload(request: StorageUploadRequest): Promise<StorageUploadResult> {
    return getActiveAdapter().upload(request);
  },

  async delete(storageKey: string, resourceType?: UploadResourceType): Promise<void> {
    return getActiveAdapter().delete(storageKey, resourceType);
  },

  getDirectUploadSignature(folder: string, resourceType: UploadResourceType) {
    if (env.STORAGE_PROVIDER !== 'cloudinary') {
      return { mode: 'proxy' as const };
    }
    const signed = cloudinaryAdapter.createSignedUploadParams(folder, resourceType);
    if (!signed) {
      return { mode: 'proxy' as const };
    }
    return {
      mode: 'cloudinary_direct' as const,
      ...signed,
    };
  },
};
