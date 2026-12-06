import { Router } from 'express';
import {
  deleteDocument,
  downloadDocument,
  getDocument,
  getDocumentStatus,
  listDocuments,
  previewDocument,
  retryDocument,
  uploadBrochure,
} from '../controllers/documentController.js';
import { protect } from '../middleware/authMiddleware.js';
import { uploadPdf, verifyPdfSignature } from '../middleware/uploadMiddleware.js';

const router = Router();

router.use(protect);

router.post('/upload', uploadPdf.single('file'), verifyPdfSignature, uploadBrochure);
router.get('/', listDocuments);
router.get('/:id', getDocument);
router.get('/:id/status', getDocumentStatus);
router.get('/:id/preview', previewDocument);
router.get('/:id/download', downloadDocument);
router.delete('/:id', deleteDocument);
router.post('/:id/retry', retryDocument);

export default router;
