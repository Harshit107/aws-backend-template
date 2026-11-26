import { Request, Response, NextFunction } from 'express';
import { documentService, DocumentService } from './document.service';

export class DocumentController {
  constructor(private service: DocumentService = documentService) {}

  async getPresignedUploadUrl(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { fileName, contentType } = req.body;
      if (!fileName || !contentType) {
        res.status(400).json({ success: false, error: 'fileName and contentType are required' });
        return;
      }

      const data = await this.service.generatePresignedUploadUrl(fileName, contentType);
      res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async uploadDirect(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const file = req.file;
      if (!file) {
        res.status(400).json({ success: false, error: 'No file uploaded under form field "file"' });
        return;
      }

      const data = await this.service.uploadDirect(file);
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async list(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const limit = Number(req.query.limit) || 50;
      const offset = Number(req.query.offset) || 0;
      const data = await this.service.listDocuments(limit, offset);
      res.status(200).json({ success: true, count: data.length, data });
    } catch (err) {
      next(err);
    }
  }

  async getDownloadUrl(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = String(req.params.id);
      const data = await this.service.generatePresignedDownloadUrl(id);
      res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async delete(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = String(req.params.id);
      await this.service.deleteDocument(id);
      res.status(200).json({ success: true, message: 'Document deleted successfully' });
    } catch (err) {
      next(err);
    }
  }
}

export const documentController = new DocumentController();

