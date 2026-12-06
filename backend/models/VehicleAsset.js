import mongoose from 'mongoose';

const vehicleAssetSchema = new mongoose.Schema(
  {
    documentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Document',
      required: true,
      index: true,
    },
    vehicleModel: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    modelYear: {
      type: String,
      default: null,
      trim: true,
    },
    variantName: {
      type: String,
      default: null,
      trim: true,
    },
    colourName: {
      type: String,
      default: null,
      trim: true,
    },
    colourHex: {
      type: String,
      default: null,
      trim: true,
    },
    imageFileId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },
    sourcePage: {
      type: Number,
      required: true,
      min: 1,
    },
  },
  {
    timestamps: {
      createdAt: true,
      updatedAt: false,
    },
    collection: 'vehicleAssets',
  }
);

vehicleAssetSchema.index({ documentId: 1, vehicleModel: 1, colourName: 1 });

const VehicleAsset = mongoose.model('VehicleAsset', vehicleAssetSchema);
export default VehicleAsset;
