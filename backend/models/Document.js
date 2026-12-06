import mongoose from 'mongoose';

const documentSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    documentName: {
      type: String,
      required: [true, 'Document name is required'],
      trim: true,
      maxlength: 255,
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
    },
    fileId: {
      type: mongoose.Schema.Types.ObjectId,
      required: [true, 'GridFS fileId is required'],
    },
    fileSize: {
      type: Number,
      required: [true, 'File size is required'],
      min: 1,
    },
    fileHash: {
      type: String,
      required: [true, 'File hash is required'],
    },
    pageCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    processingStatus: {
      type: String,
      enum: ['Pending', 'Processing', 'Ready', 'Failed'],
      default: 'Pending',
      index: true,
    },
    chunkCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    errorMessage: {
      type: String,
      default: null,
    },
    isShared: {
      type: Boolean,
      default: false,
      index: true,
    },
  },
  {
    timestamps: {
      createdAt: 'uploadedAt',
      updatedAt: 'updatedAt',
    },
    collection: 'documents',
  }
);

// Prevent duplicate brochure uploads per user, and prevent duplicate shared seed documents
documentSchema.index(
  { userId: 1, fileHash: 1 },
  { unique: true, partialFilterExpression: { isShared: false } }
);
documentSchema.index(
  { fileHash: 1 },
  { unique: true, partialFilterExpression: { isShared: true } }
);
documentSchema.index({ userId: 1, isShared: 1, uploadedAt: -1 });

const Document = mongoose.model('Document', documentSchema);
export default Document;
