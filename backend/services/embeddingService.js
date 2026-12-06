import {
  createDirectGeminiClient,
  createEmbeddingsClient,
  getActiveAiProvider,
  getGeminiConfig,
  getXaiConfig,
} from '../config/gemini.js';

const MAX_RETRIES = 3;
const BATCH_SIZE = 20;

async function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function withRetry(fn) {
  let lastError;
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt += 1) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const isTransient =
        err?.status === 429 ||
        err?.status === 503 ||
        /rate|quota|temporarily|timeout|429|503/i.test(err?.message || '');
      if (!isTransient || attempt === MAX_RETRIES) {
        throw err;
      }
      await sleep(attempt * 1200);
    }
  }
  throw lastError;
}

async function requestXaiEmbeddings(inputs) {
  const { apiKey, baseUrl, embeddingModel } = getXaiConfig();
  const res = await fetch(`${baseUrl}/embeddings`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: embeddingModel,
      input: inputs,
    }),
  });

  const data = await res.json();
  if (!res.ok) {
    const err = new Error(data?.error || `xAI Embeddings API error (${res.status})`);
    err.status = res.status;
    throw err;
  }

  return (data.data || [])
    .sort((a, b) => a.index - b.index)
    .map((item) => item.embedding);
}

/**
 * Generate a single query embedding vector matching EMBEDDING_DIMENSIONS.
 */
export async function generateQueryEmbedding(queryText) {
  if (!queryText || !queryText.trim()) {
    throw new Error('Cannot generate embedding for empty query text.');
  }

  const provider = getActiveAiProvider();

  if (provider === 'xai') {
    const vectors = await withRetry(() => requestXaiEmbeddings([queryText]));
    if (!vectors[0]?.length) {
      throw new Error('xAI Embeddings returned an empty vector.');
    }
    return vectors[0];
  }

  const { embeddingModel, embeddingDimensions } = getGeminiConfig();

  const embedding = await withRetry(async () => {
    try {
      const client = createDirectGeminiClient();
      const model = client.getGenerativeModel({ model: embeddingModel });
      const result = await model.embedContent({
        content: { role: 'user', parts: [{ text: queryText }] },
        ...(embeddingDimensions ? { outputDimensionality: embeddingDimensions } : {}),
      });
      return result.embedding.values;
    } catch {
      const lcEmbeddings = createEmbeddingsClient();
      return await lcEmbeddings.embedQuery(queryText);
    }
  });

  if (!Array.isArray(embedding) || embedding.length === 0) {
    throw new Error('Gemini Embeddings returned an empty vector.');
  }

  return embedding;
}

/**
 * Generate embeddings in batches for an array of document chunk texts.
 */
export async function generateDocumentEmbeddings(texts = []) {
  if (texts.length === 0) return [];

  const provider = getActiveAiProvider();
  const vectors = [];

  if (provider === 'xai') {
    for (let i = 0; i < texts.length; i += BATCH_SIZE) {
      const batch = texts.slice(i, i + BATCH_SIZE);
      const batchVectors = await withRetry(() => requestXaiEmbeddings(batch));
      vectors.push(...batchVectors);
    }
    return vectors;
  }

  const { embeddingModel, embeddingDimensions } = getGeminiConfig();

  for (let i = 0; i < texts.length; i += BATCH_SIZE) {
    const batch = texts.slice(i, i + BATCH_SIZE);

    const batchVectors = await withRetry(async () => {
      try {
        const client = createDirectGeminiClient();
        const model = client.getGenerativeModel({ model: embeddingModel });
        const requests = batch.map((text) => ({
          content: { role: 'user', parts: [{ text }] },
          ...(embeddingDimensions ? { outputDimensionality: embeddingDimensions } : {}),
        }));
        const res = await model.batchEmbedContents({ requests });
        return res.embeddings.map((e) => e.values);
      } catch {
        const lcEmbeddings = createEmbeddingsClient();
        return await lcEmbeddings.embedDocuments(batch);
      }
    });

    vectors.push(...batchVectors);
  }

  return vectors;
}
