import { BadRequestError } from '../../common/errors';
import { storageService } from '../../integrations/storage/storage.service';
import { UploadResourceType } from '../../integrations/storage/storage.interface';
import { UPLOADS_CONSTANTS } from './uploads.constants';
import { UploadedFileDto } from './uploads.dto';

export const uploadsService = {
  async handleUpload(
    file: Express.Multer.File | undefined,
    options: {
      allowedMimes: readonly string[];
      maxBytes: number;
      folder: string;
      resourceType: UploadResourceType;
    },
  ): Promise<UploadedFileDto> {
    if (!file) {
      throw new BadRequestError('No file provided');
    }
    if (!options.allowedMimes.includes(file.mimetype)) {
      throw new BadRequestError(`Unsupported file type: ${file.mimetype}`);
    }
    if (file.size > options.maxBytes) {
      throw new BadRequestError(
        `File exceeds maximum allowed size of ${Math.round(options.maxBytes / (1024 * 1024))} MB`,
      );
    }

    const stored = await storageService.upload({
      buffer: file.buffer,
      fileName: file.originalname,
      mimeType: file.mimetype,
      folder: options.folder,
      resourceType: options.resourceType,
    });

    return {
      url: stored.url,
      storageKey: stored.storageKey,
      provider: stored.provider,
      fileName: file.originalname,
      mimeType: file.mimetype,
      sizeBytes: file.size,
    };
  },

  uploadImage(file: Express.Multer.File | undefined) {
    return this.handleUpload(file, {
      allowedMimes: UPLOADS_CONSTANTS.IMAGE_MIMES,
      maxBytes: UPLOADS_CONSTANTS.IMAGE_MAX_BYTES,
      folder: 'images',
      resourceType: 'image',
    });
  },

  uploadDocument(file: Express.Multer.File | undefined) {
    return this.handleUpload(file, {
      allowedMimes: UPLOADS_CONSTANTS.DOCUMENT_MIMES,
      maxBytes: UPLOADS_CONSTANTS.DOCUMENT_MAX_BYTES,
      folder: 'documents',
      resourceType: 'raw',
    });
  },

  uploadVideo(file: Express.Multer.File | undefined) {
    return this.handleUpload(file, {
      allowedMimes: UPLOADS_CONSTANTS.VIDEO_MIMES,
      maxBytes: UPLOADS_CONSTANTS.VIDEO_MAX_BYTES,
      folder: 'videos',
      resourceType: 'video',
    });
  },

  getUploadSignature(type: 'image' | 'document' | 'video') {
    const configMap: Record<
      'image' | 'document' | 'video',
      { folder: string; resourceType: UploadResourceType; maxBytes: number }
    > = {
      image: { folder: 'images', resourceType: 'image', maxBytes: UPLOADS_CONSTANTS.IMAGE_MAX_BYTES },
      document: { folder: 'documents', resourceType: 'raw', maxBytes: UPLOADS_CONSTANTS.DOCUMENT_MAX_BYTES },
      video: { folder: 'videos', resourceType: 'video', maxBytes: UPLOADS_CONSTANTS.VIDEO_MAX_BYTES },
    };
    const cfg = configMap[type] ?? configMap.image;
    return {
      ...storageService.getDirectUploadSignature(cfg.folder, cfg.resourceType),
      maxBytes: cfg.maxBytes,
    };
  },
};
