export interface DocumentRecord {
  id: string;
  fileName: string;
  s3Key: string;
  s3Bucket: string;
  contentType: string;
  sizeBytes: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateDocumentInput {
  id: string;
  fileName: string;
  s3Key: string;
  s3Bucket: string;
  contentType: string;
  sizeBytes: number;
}

export interface PresignedUploadResult {
  documentId: string;
  s3Key: string;
  uploadUrl: string;
  expiresInSeconds: number;
  instructions: string;
}

export interface PresignedDownloadResult {
  downloadUrl: string;
  expiresInSeconds: number;
  document: DocumentRecord;
}

