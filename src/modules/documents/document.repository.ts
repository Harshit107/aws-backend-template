import { query } from '../../infrastructure/database/db';
import { DocumentRecord, CreateDocumentInput } from './document.types';

export class DocumentRepository {
  async initTable(): Promise<void> {
    await query(`
      CREATE TABLE IF NOT EXISTS documents (
        id VARCHAR(64) PRIMARY KEY,
        file_name VARCHAR(255) NOT NULL,
        s3_key VARCHAR(512) NOT NULL,
        s3_bucket VARCHAR(255) NOT NULL,
        content_type VARCHAR(100) NOT NULL,
        size_bytes BIGINT NOT NULL,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);
  }

  async create(doc: CreateDocumentInput): Promise<DocumentRecord> {
    const rows = await query<any>(
      `INSERT INTO documents (id, file_name, s3_key, s3_bucket, content_type, size_bytes)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (id) DO UPDATE SET
         file_name = EXCLUDED.file_name,
         size_bytes = EXCLUDED.size_bytes,
         updated_at = NOW()
       RETURNING *;`,
      [doc.id, doc.fileName, doc.s3Key, doc.s3Bucket, doc.contentType, doc.sizeBytes]
    );

    const r = rows[0];
    return {
      id: r.id,
      fileName: r.file_name,
      s3Key: r.s3_key,
      s3Bucket: r.s3_bucket,
      contentType: r.content_type,
      sizeBytes: Number(r.size_bytes),
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    };
  }

  async findById(id: string): Promise<DocumentRecord | null> {
    const rows = await query<any>(`SELECT * FROM documents WHERE id = $1;`, [id]);
    if (rows.length === 0) return null;
    const r = rows[0];
    return {
      id: r.id,
      fileName: r.file_name,
      s3Key: r.s3_key,
      s3Bucket: r.s3_bucket,
      contentType: r.content_type,
      sizeBytes: Number(r.size_bytes),
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    };
  }

  async findAll(limit = 50, offset = 0): Promise<DocumentRecord[]> {
    const rows = await query<any>(
      `SELECT * FROM documents ORDER BY created_at DESC LIMIT $1 OFFSET $2;`,
      [limit, offset]
    );
    return rows.map((r: any) => ({
      id: r.id,
      fileName: r.file_name,
      s3Key: r.s3_key,
      s3Bucket: r.s3_bucket,
      contentType: r.content_type,
      sizeBytes: Number(r.size_bytes),
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));
  }

  async delete(id: string): Promise<boolean> {
    const rows = await query(`DELETE FROM documents WHERE id = $1 RETURNING id;`, [id]);
    return rows.length > 0;
  }
}

export const documentRepository = new DocumentRepository();

