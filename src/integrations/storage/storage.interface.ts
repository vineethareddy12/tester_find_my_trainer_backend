export type UploadResourceType = 'image' | 'raw' | 'video';

export interface StorageUploadRequest {
  buffer: Buffer;
  fileName: string;
  mimeType: string;
  folder: string;
  resourceType: UploadResourceType;
}

export interface StorageUploadResult {
  url: string;
  storageKey: string;
  provider: 'local' | 'cloudinary';
}

export interface StorageProviderAdapter {
  isConfigured(): boolean;
  upload(request: StorageUploadRequest): Promise<StorageUploadResult>;
  delete(storageKey: string, resourceType?: UploadResourceType): Promise<void>;
}
