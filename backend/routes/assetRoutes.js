import { Router } from 'express';
import VehicleAsset from '../models/VehicleAsset.js';
import Document from '../models/Document.js';
import { protect } from '../middleware/authMiddleware.js';
import { getFileStreamFromGridFS } from '../services/gridfsService.js';

const router = Router();

router.use(protect);

/**
 * GET /api/assets/:id
 * Stream a verified extracted vehicle image from GridFS after validating document permissions.
 */
router.get('/:id', async (req, res, next) => {
  try {
    const asset = await VehicleAsset.findById(req.params.id).lean();
    if (!asset) {
      return res.status(404).json({
        success: false,
        message: 'Vehicle asset not found.',
      });
    }

    const parentDoc = await Document.findById(asset.documentId).lean();
    if (!parentDoc) {
      return res.status(404).json({
        success: false,
        message: 'Parent brochure document not found.',
      });
    }

    const isOwner = parentDoc.userId && String(parentDoc.userId) === String(req.user._id);
    if (!parentDoc.isShared && !isOwner) {
      return res.status(403).json({
        success: false,
        message: 'You do not have permission to access this vehicle image.',
      });
    }

    if (!asset.imageFileId) {
      return res.status(404).json({
        success: false,
        message: 'No separate image was extracted from the brochure for this colour option.',
      });
    }

    const result = await getFileStreamFromGridFS(asset.imageFileId);
    if (!result) {
      return res.status(404).json({
        success: false,
        message: 'Asset image file not found in GridFS.',
      });
    }

    res.setHeader('Content-Type', result.file?.contentType || 'image/png');
    res.setHeader('Cache-Control', 'private, max-age=86400');
    result.stream.on('error', (err) => next(err));
    return result.stream.pipe(res);
  } catch (err) {
    return next(err);
  }
});

export default router;
