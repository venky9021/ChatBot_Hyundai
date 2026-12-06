import 'dotenv/config';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { connectDatabase, closeDatabase } from '../config/database.js';
import Document from '../models/Document.js';
import { uploadBufferToGridFS } from '../services/gridfsService.js';
import {
  computeBufferHash,
  detectModelYear,
  detectVehicleModel,
} from '../services/pdfService.js';
import { processDocument } from '../services/ingestionService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DOCUMENTS_DIR = path.resolve(__dirname, '../../documents');

const PRIORITY_BROCHURES = [
  'Hyundai_Alcazar_Brochure.pdf',
  'Hyundai_Creta_Brochure.pdf',
  'Hyundai_i20_Brochure.pdf',
  'Hyundai_Aura_Brochure.pdf',
];

async function discoverBrochureFiles() {
  const entries = await fs.readdir(DOCUMENTS_DIR, { withFileTypes: true });
  const pdfFiles = entries
    .filter((e) => e.isFile() && e.name.toLowerCase().endsWith('.pdf'))
    .map((e) => e.name);

  const prioritySet = new Set(PRIORITY_BROCHURES);
  const orderedPriority = PRIORITY_BROCHURES.filter((name) => pdfFiles.includes(name));
  const remaining = pdfFiles.filter((name) => !prioritySet.has(name)).sort();
  return [...orderedPriority, ...remaining];
}

async function seedBrochures() {
  console.log('Connecting to MongoDB Atlas...');
  await connectDatabase();

  const brochureFiles = await discoverBrochureFiles();
  if (brochureFiles.length === 0) {
    console.warn(`No PDF brochures found in ${DOCUMENTS_DIR}`);
  }

  let seededCount = 0;
  let skippedCount = 0;
  let failedCount = 0;

  for (const filename of brochureFiles) {
    const filePath = path.join(DOCUMENTS_DIR, filename);

    let buffer;
    try {
      buffer = await fs.readFile(filePath);
    } catch {
      console.warn(`[MISSING] ${filename} could not be read from ${DOCUMENTS_DIR}`);
      failedCount += 1;
      continue;
    }

    const signature = buffer.subarray(0, 5).toString('ascii');
    if (signature !== '%PDF-') {
      console.error(`[INVALID] ${filename} does not have a valid %PDF- signature.`);
      failedCount += 1;
      continue;
    }

    const fileHash = computeBufferHash(buffer);

    // Prevent duplicate ingestion using SHA-256 file hash
    let doc = await Document.findOne({ isShared: true, fileHash });

    if (doc && doc.processingStatus === 'Ready') {
      console.log(
        `[SKIP] ${filename} is already indexed and Ready (hash: ${fileHash.slice(0, 12)}...).`
      );
      skippedCount += 1;
      continue;
    }

    if (!doc) {
      const fileId = await uploadBufferToGridFS(buffer, filename, 'application/pdf', {
        isShared: true,
        fileHash,
      });

      doc = await Document.create({
        userId: null,
        documentName: filename,
        vehicleModel: detectVehicleModel(filename, ''),
        modelYear: detectModelYear(filename, ''),
        fileId,
        fileSize: buffer.length,
        fileHash,
        processingStatus: 'Pending',
        isShared: true,
      });
    }

    console.log(`[PROCESS] Indexing ${filename} through PDF + Gemini Embeddings pipeline...`);
    try {
      const updated = await processDocument(doc._id);
      console.log(
        `[READY] ${filename} -> Model: ${updated.vehicleModel}, Pages: ${updated.pageCount}, Chunks: ${updated.chunkCount}`
      );
      seededCount += 1;
    } catch (err) {
      console.error(`[FAILED] ${filename}: ${err.message}`);
      failedCount += 1;
    }
  }

  console.log('\n--- Brochure Seeding Summary ---');
  console.log(`Total Found: ${brochureFiles.length}`);
  console.log(`Seeded:      ${seededCount}`);
  console.log(`Skipped:     ${skippedCount}`);
  console.log(`Failed:      ${failedCount}`);

  await closeDatabase();

  if (failedCount > 0) {
    process.exit(1);
  }
}

seedBrochures().catch(async (err) => {
  console.error('Fatal error during brochure seeding:', err);
  await closeDatabase();
  process.exit(1);
});
