import multer from 'multer';
import path from 'path';

const maxFileSizeMb = Number(process.env.MAX_FILE_SIZE_MB || 25);

const storage = multer.memoryStorage();

function pdfFileFilter(req, file, cb) {
  const ext = path.extname(file.originalname || '').toLowerCase();
  const isPdfMime = file.mimetype === 'application/pdf';
  if (ext !== '.pdf' || !isPdfMime) {
    const err = new Error('Only valid PDF files (.pdf) are allowed.');
    err.statusCode = 400;
    return cb(err, false);
  }
  return cb(null, true);
}

export const uploadPdf = multer({
  storage,
  limits: {
    fileSize: maxFileSizeMb * 1024 * 1024,
    files: 1,
  },
  fileFilter: pdfFileFilter,
});

/**
 * Verify PDF magic bytes (%PDF-) on the uploaded buffer to prevent spoofed file extensions.
 */
export function verifyPdfSignature(req, res, next) {
  if (!req.file || !req.file.buffer) {
    return res.status(400).json({
      success: false,
      message: 'A PDF brochure file is required.',
    });
  }

  const header = req.file.buffer.subarray(0, 5).toString('ascii');
  if (header !== '%PDF-') {
    return res.status(400).json({
      success: false,
      message: 'Invalid PDF signature. Uploaded file does not begin with %PDF- header.',
    });
  }

  return next();
}
