export interface UploadedFileDto {
  url: string;
  storageKey: string;
  provider: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}
