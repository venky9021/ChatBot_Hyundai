import { RecursiveCharacterTextSplitter } from '@langchain/textsplitters';
import Document from '../models/Document.js';
import DocumentChunk from '../models/DocumentChunk.js';
import VehicleAsset from '../models/VehicleAsset.js';
import {
  deleteFileFromGridFS,
  getBufferFromGridFS,
  uploadBufferToGridFS,
} from './gridfsService.js';
import { detectVariantsInText, parseHyundaiBrochurePdf } from './pdfService.js';
import { generateDocumentEmbeddings } from './embeddingService.js';

const textSplitter = new RecursiveCharacterTextSplitter({
  chunkSize: 1100,
  chunkOverlap: 180,
  separators: ['\n### ', '\n## ', '\n\n', '\n', '. ', ' ', ''],
});

/**
 * Split oversized Markdown tables on row boundaries while preserving the table header + separator.
 */
function splitMarkdownTableKeepingHeaders(tableText, maxChars = 1500) {
  if (tableText.length <= maxChars) return [tableText];

  const lines = tableText.split('\n');
  if (lines.length < 3) return [tableText];

  const headerBlock = `${lines[0]}\n${lines[1]}`;
  const rows = lines.slice(2);
  const chunks = [];
  let current = [headerBlock];
  let currentLen = headerBlock.length;

  for (const row of rows) {
    if (currentLen + row.length + 1 > maxChars && current.length > 1) {
      chunks.push(current.join('\n'));
      current = [headerBlock, row];
      currentLen = headerBlock.length + row.length + 1;
    } else {
      current.push(row);
      currentLen += row.length + 1;
    }
  }

  if (current.length > 1) {
    chunks.push(current.join('\n'));
  }

  return chunks;
}

/**
 * Build meaningful, page-preserving chunks from parsed brochure pages.
 */
async function buildChunksForDocument(doc, parsedPdf) {
  const rawChunks = [];

  for (const page of parsedPdf.pages) {
    const blocks =
      page.blocks && page.blocks.length > 0
        ? page.blocks
        : page.structuredText
          ? [{ type: 'text', sectionName: 'General', text: page.structuredText }]
          : [];

    for (const block of blocks) {
      const text = block.text?.trim();
      if (!text || text.length < 15) continue;

      const pieces =
        block.type === 'table'
          ? splitMarkdownTableKeepingHeaders(text, 1500)
          : await textSplitter.splitText(text);

      for (const piece of pieces) {
        const cleanedPiece = piece.trim();
        if (cleanedPiece.length < 15) continue;

        const pieceVariants = detectVariantsInText(cleanedPiece);
        const primaryVariant =
          pieceVariants.length === 1
            ? pieceVariants[0]
            : pieceVariants.length > 1
              ? pieceVariants.join(', ')
              : null;

        const enrichedContent = `[Vehicle: ${parsedPdf.vehicleModel}${parsedPdf.modelYear ? ` ${parsedPdf.modelYear}` : ''} | Document: ${doc.documentName} | Page: ${page.pageNumber} | Section: ${block.sectionName}]\n${cleanedPiece}`;

        rawChunks.push({
          documentId: doc._id,
          userId: doc.userId || null,
          vehicleModel: parsedPdf.vehicleModel,
          modelYear: parsedPdf.modelYear || doc.modelYear || null,
          variantName: primaryVariant,
          documentName: doc.documentName,
          pageNumber: page.pageNumber,
          sectionName: block.sectionName || 'General',
          content: enrichedContent,
          isShared: Boolean(doc.isShared),
          metadata: {
            chunkIndex: rawChunks.length,
            chunkType: block.type || 'text',
            variantsMentioned: pieceVariants,
            coloursMentioned: (page.colours || []).map((c) => c.colourName),
            fileHash: doc.fileHash,
          },
        });
      }
    }
  }

  return rawChunks;
}

/**
 * Clean up any partial chunks and extracted image assets for a document so retries are idempotent.
 */
export async function cleanupDocumentArtifacts(documentId) {
  await DocumentChunk.deleteMany({ documentId });

  const existingAssets = await VehicleAsset.find({ documentId });
  for (const asset of existingAssets) {
    if (asset.imageFileId) {
      try {
        await deleteFileFromGridFS(asset.imageFileId);
      } catch {
        // Ignore missing GridFS blob during cleanup
      }
    }
  }
  await VehicleAsset.deleteMany({ documentId });
}

/**
 * Persist extracted vehicle images to GridFS and register verified brochure colours as VehicleAsset records.
 */
async function storeVehicleAssets(doc, parsedPdf) {
  const assetsToCreate = [];
  const colourLinkedImages = new Map();
  let primaryHeroFileId = null;

  for (let idx = 0; idx < parsedPdf.extractedImages.length; idx += 1) {
    const img = parsedPdf.extractedImages[idx];
    const safeModel = parsedPdf.vehicleModel.replace(/\s+/g, '_');
    const filename = `${safeModel}_p${img.sourcePage}_img${idx + 1}.png`;

    const imageFileId = await uploadBufferToGridFS(img.buffer, filename, 'image/png', {
      documentId: String(doc._id),
      vehicleModel: parsedPdf.vehicleModel,
      sourcePage: img.sourcePage,
      colourName: img.colourName || null,
    });

    if (!primaryHeroFileId) {
      primaryHeroFileId = imageFileId;
    }

    if (img.colourName) {
      colourLinkedImages.set(img.colourName.toLowerCase(), {
        imageFileId,
        sourcePage: img.sourcePage,
      });
    } else {
      assetsToCreate.push({
        documentId: doc._id,
        vehicleModel: parsedPdf.vehicleModel,
        modelYear: parsedPdf.modelYear || doc.modelYear || null,
        variantName: null,
        colourName: null,
        colourHex: null,
        imageFileId,
        sourcePage: img.sourcePage,
      });
    }
  }

  for (const colour of parsedPdf.colours) {
    const matchedImage = colourLinkedImages.get(colour.colourName.toLowerCase());
    assetsToCreate.push({
      documentId: doc._id,
      vehicleModel: parsedPdf.vehicleModel,
      modelYear: parsedPdf.modelYear || doc.modelYear || null,
      variantName: null,
      colourName: colour.colourName,
      colourHex: colour.colourHex || null,
      imageFileId: matchedImage ? matchedImage.imageFileId : null,
      sourcePage: matchedImage ? matchedImage.sourcePage : colour.sourcePage,
    });
  }

  if (assetsToCreate.length > 0) {
    await VehicleAsset.insertMany(assetsToCreate);
  }

  return assetsToCreate.length;
}

/**
 * Recoverable PDF ingestion pipeline:
 * GridFS PDF -> PDF.js/pdf-parse layout extraction -> assets -> chunks -> Gemini embeddings -> MongoDB.
 */
export async function processDocument(documentId) {
  const doc = await Document.findById(documentId);
  if (!doc) {
    throw new Error(`Document not found: ${documentId}`);
  }

  doc.processingStatus = 'Processing';
  doc.errorMessage = null;
  await doc.save();

  try {
    // Idempotent cleanup prevents duplicate chunks or orphaned assets on retry
    await cleanupDocumentArtifacts(doc._id);

    const pdfBuffer = await getBufferFromGridFS(doc.fileId);
    const parsedPdf = await parseHyundaiBrochurePdf(pdfBuffer, doc.documentName);

    if (parsedPdf.pageCount === 0) {
      throw new Error('PDF contains zero readable pages.');
    }

    await storeVehicleAssets(doc, parsedPdf);

    const chunkDocs = await buildChunksForDocument(doc, parsedPdf);
    if (chunkDocs.length === 0) {
      throw new Error(
        'No extractable text was found in this PDF. Scanned image-only PDFs without embedded text cannot be indexed.'
      );
    }

    const embeddings = await generateDocumentEmbeddings(chunkDocs.map((c) => c.content));
    const chunksWithEmbeddings = chunkDocs.map((chunk, idx) => ({
      ...chunk,
      embedding: embeddings[idx],
    }));

    await DocumentChunk.insertMany(chunksWithEmbeddings, { ordered: true });

    doc.vehicleModel = parsedPdf.vehicleModel || doc.vehicleModel;
    doc.modelYear = parsedPdf.modelYear || doc.modelYear;
    doc.pageCount = parsedPdf.pageCount;
    doc.chunkCount = chunksWithEmbeddings.length;
    doc.processingStatus = 'Ready';
    doc.errorMessage = null;
    await doc.save();

    return doc;
  } catch (err) {
    doc.processingStatus = 'Failed';
    doc.errorMessage = err.message || 'Unknown error during brochure ingestion.';
    await doc.save();
    throw err;
  }
}
