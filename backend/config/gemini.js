import { ChatGoogleGenerativeAI, GoogleGenerativeAIEmbeddings } from '@langchain/google-genai';
import { GoogleGenerativeAI } from '@google/generative-ai';

export function getActiveAiProvider() {
  if (process.env.GEMINI_API_KEY) return 'gemini';
  if (process.env.XAI_API_KEY) return 'xai';
  throw new Error('Neither GEMINI_API_KEY nor XAI_API_KEY environment variable is set.');
}

export function getGeminiConfig() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY environment variable is not set.');
  }

  return {
    apiKey,
    chatModel: process.env.GEMINI_CHAT_MODEL || 'gemini-3.5-flash-lite',
    embeddingModel: process.env.GEMINI_EMBEDDING_MODEL || 'gemini-embedding-001',
    embeddingDimensions: Number(process.env.EMBEDDING_DIMENSIONS || 768),
  };
}

export function getXaiConfig() {
  const apiKey = process.env.XAI_API_KEY;
  if (!apiKey) {
    throw new Error('XAI_API_KEY environment variable is not set.');
  }

  return {
    apiKey,
    baseUrl: process.env.XAI_BASE_URL || 'https://api.x.ai/v1',
    chatModel: process.env.XAI_CHAT_MODEL || 'grok-3-mini',
    embeddingModel: process.env.XAI_EMBEDDING_MODEL || 'v1',
    embeddingDimensions: Number(process.env.EMBEDDING_DIMENSIONS || 768),
  };
}

/**
 * Create a configured LangChain ChatGoogleGenerativeAI instance.
 */
export function createChatModel(options = {}) {
  const { apiKey, chatModel } = getGeminiConfig();
  return new ChatGoogleGenerativeAI({
    apiKey,
    model: options.model || chatModel,
    temperature: options.temperature ?? 0.1,
    maxOutputTokens: options.maxOutputTokens ?? 4096,
  });
}

/**
 * Create a configured LangChain GoogleGenerativeAIEmbeddings instance.
 */
export function createEmbeddingsClient() {
  const { apiKey, embeddingModel } = getGeminiConfig();
  return new GoogleGenerativeAIEmbeddings({
    apiKey,
    model: embeddingModel,
  });
}

/**
 * Create a direct GoogleGenerativeAI SDK client.
 */
export function createDirectGeminiClient() {
  const { apiKey } = getGeminiConfig();
  return new GoogleGenerativeAI(apiKey);
}
