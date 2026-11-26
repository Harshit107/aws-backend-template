import { Router } from 'express';
import multer from 'multer';
import { documentController } from './document.controller';

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 }, // 25 MB max
});

// Pre-signed URL upload endpoint
router.post('/presigned-upload', (req, res, next) => documentController.getPresignedUploadUrl(req, res, next));

// Direct multipart upload endpoint
router.post('/upload', upload.single('file'), (req, res, next) => documentController.uploadDirect(req, res, next));

// List documents
router.get('/', (req, res, next) => documentController.list(req, res, next));

// Get pre-signed download URL
router.get('/:id/download', (req, res, next) => documentController.getDownloadUrl(req, res, next));

// Delete document
router.delete('/:id', (req, res, next) => documentController.delete(req, res, next));

export const documentRoutes = router;

