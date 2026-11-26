import { v4 as uuidv4 } from 'uuid';
import {
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { PutItemCommand } from '@aws-sdk/client-dynamodb';

import { getS3Client } from '../../infrastructure/aws/s3.client';
import { getDynamoDBClient } from '../../infrastructure/aws/dynamodb.client';
import { documentRepository, DocumentRepository } from './document.repository';
import { env } from '../../config/env';
import {
  DocumentRecord,
  PresignedUploadResult,
  PresignedDownloadResult,
} from './document.types';

export class DocumentService {
  private s3 = getS3Client();
  private dynamoDb = getDynamoDBClient();
  private repo: DocumentRepository;
  private defaultBucket = env.S3_BUCKET_DOCUMENTS;

  constructor(repo: DocumentRepository = documentRepository) {
    this.repo = repo;
  }

  /**
   * Helper to log audit events into DynamoDB.
   */
  private async logAudit(action: string, details: Record<string, any>, userId = 'anonymous') {
    const timestamp = Date.now();
    await this.dynamoDb.send(new PutItemCommand({
      TableName: env.DYNAMODB_AUDIT_TABLE,
      Item: {
        id: { S: uuidv4() },
        timestamp: { N: timestamp.toString() },
        entityType: { S: 'DOCUMENT' },
        action: { S: action },
        userId: { S: userId },
        createdAt: { S: new Date(timestamp).toISOString() },
        details: { S: JSON.stringify(details) },
      },
    }));
  }

  /**
   * 1. Generates an S3 Pre-Signed Upload URL (PUT) for direct browser uploads.
   *    Stores a pending record in PostgreSQL and logs to DynamoDB.
   */
  async generatePresignedUploadUrl(fileName: string, contentType: string): Promise<PresignedUploadResult> {
    const documentId = uuidv4();
    const ext = fileName.includes('.') ? fileName.substring(fileName.lastIndexOf('.')) : '';
    const s3Key = `uploads/${documentId}${ext}`;
    const expiresInSeconds = 300;

    const command = new PutObjectCommand({
      Bucket: this.defaultBucket,
      Key: s3Key,
      ContentType: contentType,
    });

    const uploadUrl = await getSignedUrl(this.s3, command, { expiresIn: expiresInSeconds });

    // Save pending metadata in PostgreSQL
    await this.repo.create({
      id: documentId,
      fileName,
      s3Key,
      s3Bucket: this.defaultBucket,
      contentType,
      sizeBytes: 0,
    });

    // Audit log
    await this.logAudit('PRESIGNED_UPLOAD_GENERATED', { documentId, s3Key, fileName });

    return {
      documentId,
      s3Key,
      uploadUrl,
      expiresInSeconds,
      instructions: `Send an HTTP PUT request with your binary file to uploadUrl with Content-Type: ${contentType}`,
    };
  }

  /**
   * 2. Direct multipart upload: streams file into S3, saves metadata in PostgreSQL, logs audit.
   */
  async uploadDirect(file: Express.Multer.File): Promise<{ document: DocumentRecord; location: string }> {
    const MAX_SIZE = 25 * 1024 * 1024;
    if (file.size > MAX_SIZE) {
      throw new Error(`File exceeds maximum permitted size of 25MB`);
    }

    const documentId = uuidv4();
    const ext = file.originalname.includes('.') ? file.originalname.substring(file.originalname.lastIndexOf('.')) : '';
    const s3Key = `documents/${documentId}${ext}`;

    // Upload to S3
    await this.s3.send(new PutObjectCommand({
      Bucket: this.defaultBucket,
      Key: s3Key,
      Body: file.buffer,
      ContentType: file.mimetype,
      Metadata: { originalName: file.originalname },
    }));

    const location = env.AWS_ENDPOINT_URL
      ? `${env.AWS_ENDPOINT_URL}/${this.defaultBucket}/${s3Key}`
      : `https://${this.defaultBucket}.s3.${env.AWS_REGION}.amazonaws.com/${s3Key}`;

    // Save metadata in PostgreSQL
    const document = await this.repo.create({
      id: documentId,
      fileName: file.originalname,
      s3Key,
      s3Bucket: this.defaultBucket,
      contentType: file.mimetype,
      sizeBytes: file.size,
    });

    // Audit log
    await this.logAudit('DIRECT_UPLOAD_SUCCESS', { documentId, size: file.size, s3Key });

    return { document, location };
  }

  /**
   * 3. List all documents from PostgreSQL.
   */
  async listDocuments(limit = 50, offset = 0): Promise<DocumentRecord[]> {
    return await this.repo.findAll(limit, offset);
  }

  /**
   * 4. Generates an S3 Pre-Signed Download URL (GET) for temporary private file access.
   */
  async generatePresignedDownloadUrl(documentId: string): Promise<PresignedDownloadResult> {
    const document = await this.repo.findById(documentId);
    if (!document) {
      throw new Error(`Document not found: ${documentId}`);
    }

    const command = new GetObjectCommand({
      Bucket: document.s3Bucket,
      Key: document.s3Key,
    });

    const downloadUrl = await getSignedUrl(this.s3, command, { expiresIn: 300 });

    await this.logAudit('DOWNLOAD_URL_REQUESTED', { documentId, s3Key: document.s3Key });

    return {
      downloadUrl,
      expiresInSeconds: 300,
      document,
    };
  }

  /**
   * 5. Deletes document from S3, PostgreSQL, and logs to DynamoDB.
   */
  async deleteDocument(documentId: string): Promise<boolean> {
    const document = await this.repo.findById(documentId);
    if (!document) {
      throw new Error(`Document not found: ${documentId}`);
    }

    // Delete from S3
    await this.s3.send(new DeleteObjectCommand({
      Bucket: document.s3Bucket,
      Key: document.s3Key,
    }));

    // Delete from PostgreSQL
    await this.repo.delete(documentId);

    // Audit log
    await this.logAudit('DOCUMENT_DELETED', { documentId, s3Key: document.s3Key });

    return true;
  }
}

export const documentService = new DocumentService();

