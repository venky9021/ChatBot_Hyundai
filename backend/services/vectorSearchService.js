import mongoose from 'mongoose';
import DocumentChunk from '../models/DocumentChunk.js';

export function getVectorIndexName() {
  return process.env.VECTOR_INDEX_NAME || 'hyundai_vector_index';
}

/**
 * Build MongoDB Atlas $vectorSearch pre-filter enforcing user ownership or shared brochure access.
 */
export function buildVectorAccessFilter({
  userId,
  vehicleModel,
  modelYear,
  variantName,
  documentIds,
}) {
  const userObjectId = typeof userId === 'string' ? new mongoose.Types.ObjectId(userId) : userId;

  const conditions = [
    {
      $or: [{ isShared: { $eq: true } }, { userId: { $eq: userObjectId } }],
    },
  ];

  if (vehicleModel) {
    conditions.push({ vehicleModel: { $eq: vehicleModel } });
  }

  if (modelYear) {
    conditions.push({ modelYear: { $eq: String(modelYear) } });
  }

  if (variantName) {
    conditions.push({ variantName: { $eq: variantName } });
  }

  if (Array.isArray(documentIds) && documentIds.length > 0) {
    const objIds = documentIds.map((id) =>
      typeof id === 'string' ? new mongoose.Types.ObjectId(id) : id
    );
    conditions.push({ documentId: { $in: objIds } });
  }

  return conditions.length === 1 ? conditions[0] : { $and: conditions };
}

/**
 * Semantic retrieval using MongoDB Atlas $vectorSearch aggregation stage.
 */
export async function semanticVectorSearch({
  queryVector,
  userId,
  vehicleModel = null,
  modelYear = null,
  variantName = null,
  documentIds = null,
  limit = 10,
}) {
  if (!Array.isArray(queryVector) || queryVector.length === 0) {
    throw new Error('queryVector must be a non-empty embedding array.');
  }

  const indexName = getVectorIndexName();
  const filter = buildVectorAccessFilter({
    userId,
    vehicleModel,
    modelYear,
    variantName,
    documentIds,
  });

  const pipeline = [
    {
      $vectorSearch: {
        index: indexName,
        path: 'embedding',
        queryVector,
        numCandidates: Math.max(limit * 12, 120),
        limit,
        filter,
      },
    },
    {
      $project: {
        _id: 1,
        documentId: 1,
        userId: 1,
        vehicleModel: 1,
        modelYear: 1,
        variantName: 1,
        documentName: 1,
        pageNumber: 1,
        sectionName: 1,
        content: 1,
        isShared: 1,
        metadata: 1,
        score: { $meta: 'vectorSearchScore' },
      },
    },
  ];

  try {
    return await DocumentChunk.aggregate(pipeline);
  } catch (err) {
    if (/index|vectorSearch|PlanExecutor/i.test(err.message || '')) {
      const enhanced = new Error(
        `MongoDB Atlas Vector Search failed on index "${indexName}". Ensure the Atlas Vector Search index is created and Active on the "documentChunks" collection. Original error: ${err.message}`
      );
      enhanced.statusCode = 503;
      throw enhanced;
    }
    throw err;
  }
}

/**
 * Supplement vector retrieval with keyword/variant matching under identical document access controls.
 */
export async function keywordSearchChunks({
  query,
  userId,
  vehicleModel = null,
  variantName = null,
  documentIds = null,
  limit = 6,
}) {
  const userObjectId = typeof userId === 'string' ? new mongoose.Types.ObjectId(userId) : userId;

  const baseAccess = {
    $or: [{ isShared: true }, { userId: userObjectId }],
  };

  const andConditions = [baseAccess];

  if (vehicleModel) {
    andConditions.push({ vehicleModel: new RegExp(`^${vehicleModel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') });
  }

  if (Array.isArray(documentIds) && documentIds.length > 0) {
    const objIds = documentIds.map((id) =>
      typeof id === 'string' ? new mongoose.Types.ObjectId(id) : id
    );
    andConditions.push({ documentId: { $in: objIds } });
  }

  // Extract high-signal tokens (variants, engine displacements, spec keywords)
  const stopWords = new Set([
    'what', 'which', 'compare', 'between', 'hyundai', 'tell', 'about', 'features',
    'specs', 'specifications', 'with', 'best', 'recommend', 'should', 'would', 'their',
  ]);
  const tokens = (query || '')
    .replace(/[^\w\s().+-]/g, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !stopWords.has(t.toLowerCase()));

  if (variantName) {
    tokens.unshift(variantName);
  }

  if (tokens.length === 0) return [];

  const pattern = tokens
    .slice(0, 6)
    .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('|');

  andConditions.push({
    $or: [
      { content: { $regex: pattern, $options: 'i' } },
      { variantName: { $regex: pattern, $options: 'i' } },
      { sectionName: { $regex: pattern, $options: 'i' } },
    ],
  });

  const docs = await DocumentChunk.find({ $and: andConditions })
    .select(
      '_id documentId userId vehicleModel modelYear variantName documentName pageNumber sectionName content isShared metadata'
    )
    .limit(limit)
    .lean();

  return docs.map((d) => ({ ...d, score: 0.65, matchedBy: 'keyword' }));
}

/**
 * Hybrid retrieval combining MongoDB Atlas $vectorSearch and keyword supplementation.
 */
export async function hybridRetrieveChunks({
  query,
  queryVector,
  userId,
  vehicleModel = null,
  modelYear = null,
  variantName = null,
  documentIds = null,
  limit = 10,
}) {
  const [vectorHits, keywordHits] = await Promise.all([
    semanticVectorSearch({
      queryVector,
      userId,
      vehicleModel,
      modelYear,
      variantName,
      documentIds,
      limit,
    }),
    keywordSearchChunks({
      query,
      userId,
      vehicleModel,
      variantName,
      documentIds,
      limit: Math.min(6, limit),
    }),
  ]);

  const merged = new Map();

  for (const hit of vectorHits) {
    merged.set(String(hit._id), { ...hit, matchedBy: 'vector' });
  }

  for (const hit of keywordHits) {
    const key = String(hit._id);
    if (merged.has(key)) {
      const existing = merged.get(key);
      existing.score = Math.min(1, (existing.score || 0.7) + 0.08);
      existing.matchedBy = 'vector+keyword';
    } else {
      merged.set(key, hit);
    }
  }

  return [...merged.values()]
    .sort((a, b) => (b.score || 0) - (a.score || 0))
    .slice(0, limit + 4);
}
