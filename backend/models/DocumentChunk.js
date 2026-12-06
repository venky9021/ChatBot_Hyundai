import mongoose from 'mongoose';

const documentChunkSchema = new mongoose.Schema(
  {
    documentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Document',
      required: true,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    vehicleModel: {
      type: String,
      default: 'Hyundai',
      trim: true,
      index: true,
    },
    modelYear: {
      type: String,
      default: null,
      trim: true,
      index: true,
    },
    variantName: {
      type: String,
      default: null,
      trim: true,
      index: true,
    },
    documentName: {
      type: String,
      required: true,
      trim: true,
    },
    pageNumber: {
      type: Number,
      required: true,
      min: 1,
    },
    sectionName: {
      type: String,
      default: 'General',
      trim: true,
    },
    content: {
      type: String,
      required: true,
    },
    embedding: {
      type: [Number],
      required: true,
    },
    isShared: {
      type: Boolean,
      default: false,
      index: true,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  {
    timestamps: {
      createdAt: true,
      updatedAt: false,
    },
    collection: 'documentChunks',
  }
);

documentChunkSchema.index({ documentId: 1, pageNumber: 1 });
documentChunkSchema.index({ userId: 1, isShared: 1, vehicleModel: 1 });
documentChunkSchema.index(
  { content: 'text', sectionName: 'text', vehicleModel: 'text', variantName: 'text' },
  { name: 'chunk_keyword_text_index' }
);

const DocumentChunk = mongoose.model('DocumentChunk', documentChunkSchema);
export default DocumentChunk;
