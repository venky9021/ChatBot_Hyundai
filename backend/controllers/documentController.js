import Document from '../models/Document.js';
import VehicleAsset from '../models/VehicleAsset.js';
import {
  deleteFileFromGridFS,
  getFileStreamFromGridFS,
  uploadBufferToGridFS,
} from '../services/gridfsService.js';
import {
  computeBufferHash,
  detectModelYear,
  detectVehicleModel,
} from '../services/pdfService.js';
import {
  cleanupDocumentArtifacts,
  processDocument,
} from '../services/ingestionService.js';
import { getPriceForModel } from '../services/pricingService.js';

async function findAccessibleDocument(documentId, userId) {
  const doc = await Document.findById(documentId);
  if (!doc) return null;

  const isOwner = doc.userId && String(doc.userId) === String(userId);
  if (!doc.isShared && !isOwner) {
    return null;
  }
  return doc;
}

export async function uploadBrochure(req, res, next) {
  try {
    const file = req.file;
    const documentName = (req.body?.documentName || file.originalname || 'Hyundai_Brochure.pdf').trim();
    const fileHash = computeBufferHash(file.buffer);

    const existing = await Document.findOne({
      $or: [
        { userId: req.user._id, fileHash, isShared: false },
        { isShared: true, fileHash },
      ],
    });

    if (existing) {
      return res.status(409).json({
        success: false,
        message: existing.isShared
          ? `This brochure matches "${existing.documentName}" already available in the shared Hyundai knowledge base.`
          : `You have already uploaded this exact PDF brochure as "${existing.documentName}".`,
        existingDocumentId: existing._id,
      });
    }

    const fileId = await uploadBufferToGridFS(file.buffer, documentName, 'application/pdf', {
      userId: String(req.user._id),
      fileHash,
    });

    const vehicleModel =
      req.body?.vehicleModel?.trim() || detectVehicleModel(documentName, '');
    const modelYear = req.body?.modelYear?.trim() || detectModelYear(documentName, '');

    const doc = await Document.create({
      userId: req.user._id,
      documentName,
      vehicleModel,
      modelYear,
      fileId,
      fileSize: file.size,
      fileHash,
      processingStatus: 'Pending',
      isShared: false,
    });

    // Trigger asynchronous PDF ingestion pipeline
    setImmediate(() => {
      processDocument(doc._id).catch((err) => {
        console.error(`[Ingestion Error] Document ${doc._id}:`, err.message);
      });
    });

    return res.status(202).json({
      success: true,
      message: 'Brochure uploaded and queued for processing.',
      document: doc,
    });
  } catch (err) {
    return next(err);
  }
}

export async function listDocuments(req, res, next) {
  try {
    const documents = await Document.find({
      $or: [{ isShared: true }, { userId: req.user._id }],
    })
      .sort({ isShared: -1, uploadedAt: -1 })
      .lean();

    const enriched = documents.map((doc) => ({
      ...doc,
      exShowroomPrice: getPriceForModel(doc.vehicleModel),
    }));

    return res.status(200).json({
      success: true,
      documents: enriched,
    });
  } catch (err) {
    return next(err);
  }
}

export async function getDocument(req, res, next) {
  try {
    const doc = await findAccessibleDocument(req.params.id, req.user._id);
    if (!doc) {
      return res.status(404).json({
        success: false,
        message: 'Document not found or access denied.',
      });
    }

    const assets = await VehicleAsset.find({ documentId: doc._id })
      .sort({ sourcePage: 1 })
      .lean();

    return res.status(200).json({
      success: true,
      document: {
        ...doc.toObject(),
        exShowroomPrice: getPriceForModel(doc.vehicleModel),
      },
      assets,
    });
  } catch (err) {
    return next(err);
  }
}

export async function getDocumentStatus(req, res, next) {
  try {
    const doc = await findAccessibleDocument(req.params.id, req.user._id);
    if (!doc) {
      return res.status(404).json({
        success: false,
        message: 'Document not found or access denied.',
      });
    }

    return res.status(200).json({
      success: true,
      status: {
        _id: doc._id,
        processingStatus: doc.processingStatus,
        pageCount: doc.pageCount,
        chunkCount: doc.chunkCount,
        errorMessage: doc.errorMessage,
        vehicleModel: doc.vehicleModel,
        modelYear: doc.modelYear,
        updatedAt: doc.updatedAt,
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function streamDocumentPdf(req, res, next, dispositionType) {
  try {
    const doc = await findAccessibleDocument(req.params.id, req.user._id);
    if (!doc) {
      return res.status(404).json({
        success: false,
        message: 'Document not found or access denied.',
      });
    }

    const result = await getFileStreamFromGridFS(doc.fileId);
    if (!result) {
      return res.status(404).json({
        success: false,
        message: 'PDF file blob not found in storage.',
      });
    }

    const safeName = doc.documentName.replace(/["\r\n]/g, '');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `${dispositionType}; filename="${safeName}"`);
    if (result.file?.length) {
      res.setHeader('Content-Length', result.file.length);
    }

    result.stream.on('error', (err) => next(err));
    return result.stream.pipe(res);
  } catch (err) {
    return next(err);
  }
}

export function previewDocument(req, res, next) {
  return streamDocumentPdf(req, res, next, 'inline');
}

export function downloadDocument(req, res, next) {
  return streamDocumentPdf(req, res, next, 'attachment');
}

export async function deleteDocument(req, res, next) {
  try {
    const doc = await Document.findById(req.params.id);
    if (!doc) {
      return res.status(404).json({
        success: false,
        message: 'Document not found.',
      });
    }

    if (doc.isShared) {
      return res.status(403).json({
        success: false,
        message: 'Shared official Hyundai brochures are read-only and cannot be deleted.',
      });
    }

    if (!doc.userId || String(doc.userId) !== String(req.user._id)) {
      return res.status(403).json({
        success: false,
        message: 'You do not have permission to delete this document.',
      });
    }

    await cleanupDocumentArtifacts(doc._id);
    await deleteFileFromGridFS(doc.fileId);
    await Document.deleteOne({ _id: doc._id });

    return res.status(200).json({
      success: true,
      message: 'Brochure and all indexed data deleted successfully.',
    });
  } catch (err) {
    return next(err);
  }
}

export async function retryDocument(req, res, next) {
  try {
    const doc = await Document.findById(req.params.id);
    if (!doc) {
      return res.status(404).json({
        success: false,
        message: 'Document not found.',
      });
    }

    const isOwner = doc.userId && String(doc.userId) === String(req.user._id);
    if (doc.isShared || !isOwner) {
      return res.status(403).json({
        success: false,
        message: 'Only the owner of a private brochure can retry processing.',
      });
    }

    if (doc.processingStatus === 'Processing') {
      return res.status(409).json({
        success: false,
        message: 'Document is currently processing.',
      });
    }

    doc.processingStatus = 'Pending';
    doc.errorMessage = null;
    await doc.save();

    setImmediate(() => {
      processDocument(doc._id).catch((err) => {
        console.error(`[Retry Ingestion Error] Document ${doc._id}:`, err.message);
      });
    });

    return res.status(202).json({
      success: true,
      message: 'Document reprocessing started.',
      document: doc,
    });
  } catch (err) {
    return next(err);
  }
}
