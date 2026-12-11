import { v2 as cloudinary } from 'cloudinary';
import { env } from '../../config/env';
import { BadRequestError } from '../../common/errors';
import {
  StorageProviderAdapter,
  StorageUploadRequest,
  StorageUploadResult,
  UploadResourceType,
} from './storage.interface';

export class CloudinaryStorageAdapter implements StorageProviderAdapter {
  private configured = false;

  constructor() {
    if (env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET) {
      cloudinary.config({
        cloud_name: env.CLOUDINARY_CLOUD_NAME,
        api_key: env.CLOUDINARY_API_KEY,
        api_secret: env.CLOUDINARY_API_SECRET,
      });
      this.configured = true;
    }
  }

  isConfigured(): boolean {
    return this.configured;
  }

  async upload(request: StorageUploadRequest): Promise<StorageUploadResult> {
    if (!this.configured) {
      throw new BadRequestError(
        'Cloudinary storage is selected but CLOUDINARY_* credentials are missing in .env.',
      );
    }

    const safeFileName = request.fileName.replace(/[^a-zA-Z0-9._-]/g, '_');

    return new Promise<StorageUploadResult>((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder: `find-my-trainer/${request.folder}`,
          asset_folder: `find-my-trainer/${request.folder}`,
          resource_type: request.resourceType,
          use_filename: true,
          unique_filename: true,
          filename_override: safeFileName,
          timeout: 180_000,
        },
        (error, result) => {
          if (error || !result) {
            reject(error || new Error('Cloudinary upload failed'));
            return;
          }
          resolve({
            url: result.secure_url,
            storageKey: result.public_id,
            provider: 'cloudinary',
          });
        },
      );
      stream.end(request.buffer);
    });
  }

  async delete(storageKey: string, resourceType: UploadResourceType = 'image'): Promise<void> {
    if (!this.configured || !storageKey) return;
    await cloudinary.uploader.destroy(storageKey, { resource_type: resourceType }).catch(() => undefined);
  }

  createSignedUploadParams(folder: string, resourceType: UploadResourceType) {
    if (!this.configured || !env.CLOUDINARY_CLOUD_NAME || !env.CLOUDINARY_API_KEY || !env.CLOUDINARY_API_SECRET) {
      return null;
    }
    const timestamp = Math.floor(Date.now() / 1000);
    const fullFolder = `find-my-trainer/${folder}`;
    const paramsToSign = {
      folder: fullFolder,
      timestamp,
    };
    const signature = cloudinary.utils.api_sign_request(paramsToSign, env.CLOUDINARY_API_SECRET);
    return {
      cloudName: env.CLOUDINARY_CLOUD_NAME,
      apiKey: env.CLOUDINARY_API_KEY,
      timestamp,
      signature,
      folder: fullFolder,
      resourceType,
    };
  }
}
