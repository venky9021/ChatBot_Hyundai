import mongoose from 'mongoose';

let gridFSBucket = null;

/**
 * Connect to MongoDB Atlas via Mongoose and initialize the GridFS bucket
 * used to store uploaded PDF brochures and extracted vehicle images.
 */
export async function connectDatabase() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error('MONGODB_URI environment variable is not set.');
  }

  mongoose.set('strictQuery', true);

  await mongoose.connect(uri, {
    maxPoolSize: 20,
    serverSelectionTimeoutMS: 10000,
    socketTimeoutMS: 45000,
  });

  const db = mongoose.connection.db;
  gridFSBucket = new mongoose.mongo.GridFSBucket(db, {
    bucketName: 'hyundai_assets',
  });

  return mongoose.connection;
}

/**
 * Return the initialized GridFSBucket instance.
 */
export function getGridFSBucket() {
  if (!gridFSBucket && mongoose.connection.readyState === 1) {
    gridFSBucket = new mongoose.mongo.GridFSBucket(mongoose.connection.db, {
      bucketName: 'hyundai_assets',
    });
  }

  if (!gridFSBucket) {
    throw new Error('GridFSBucket is not initialized. Connect to MongoDB first.');
  }

  return gridFSBucket;
}

/**
 * Gracefully close the MongoDB connection.
 */
export async function closeDatabase() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.connection.close();
  }
  gridFSBucket = null;
}
