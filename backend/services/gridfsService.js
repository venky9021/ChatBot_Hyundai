import { Readable } from 'stream';
import mongoose from 'mongoose';
import { getGridFSBucket } from '../config/database.js';

/**
 * Upload a Buffer into MongoDB GridFS and return the created file ObjectId.
 */
export async function uploadBufferToGridFS(buffer, filename, contentType, metadata = {}) {
  const bucket = getGridFSBucket();

  return new Promise((resolve, reject) => {
    const uploadStream = bucket.openUploadStream(filename, {
      contentType,
      metadata,
    });

    const readable = Readable.from(buffer);
    readable
      .pipe(uploadStream)
      .on('error', reject)
      .on('finish', () => {
        resolve(uploadStream.id);
      });
  });
}

/**
 * Retrieve a GridFS file document metadata + readable download stream.
 */
export async function getFileStreamFromGridFS(fileId) {
  const bucket = getGridFSBucket();
  const objectId = typeof fileId === 'string' ? new mongoose.Types.ObjectId(fileId) : fileId;

  const files = await bucket.find({ _id: objectId }).limit(1).toArray();
  if (!files || files.length === 0) {
    return null;
  }

  const file = files[0];
  const stream = bucket.openDownloadStream(objectId);
  return { file, stream };
}

/**
 * Download an entire GridFS file into a Node.js Buffer.
 */
export async function getBufferFromGridFS(fileId) {
  const result = await getFileStreamFromGridFS(fileId);
  if (!result) {
    throw new Error(`GridFS file not found: ${fileId}`);
  }

  return new Promise((resolve, reject) => {
    const chunks = [];
    result.stream
      .on('data', (chunk) => chunks.push(chunk))
      .on('error', reject)
      .on('end', () => resolve(Buffer.concat(chunks)));
  });
}

/**
 * Delete a file from GridFS if it exists.
 */
export async function deleteFileFromGridFS(fileId) {
  if (!fileId) return;
  const bucket = getGridFSBucket();
  const objectId = typeof fileId === 'string' ? new mongoose.Types.ObjectId(fileId) : fileId;

  const files = await bucket.find({ _id: objectId }).limit(1).toArray();
  if (files.length > 0) {
    await bucket.delete(objectId);
  }
}
