import { z } from 'zod';
import { ChatPromptTemplate } from '@langchain/core/prompts';
import Document from '../models/Document.js';
import VehicleAsset from '../models/VehicleAsset.js';
import Message from '../models/Message.js';
import Conversation from '../models/Conversation.js';
import { createChatModel, getActiveAiProvider, getXaiConfig } from '../config/gemini.js';
import { generateQueryEmbedding } from './embeddingService.js';
import { hybridRetrieveChunks } from './vectorSearchService.js';
import { getAllPricingContextText, getPriceForModel } from './pricingService.js';

const KNOWN_MODELS = [
  'Creta Electric',
  'Creta N Line',
  'i20 N Line',
  'Venue N Line',
  'Grand i10 Nios',
  'Kona Electric',
  'IONIQ 5',
  'Alcazar',
  'Creta',
  'Bayon',
  'i20',
  'Aura',
  'Exter',
  'Venue',
  'Verna',
  'Tucson',
];

const KNOWN_VARIANTS = [
  'Executive',
  'Prestige',
  'Platinum',
  'Signature',
  'Lounge',
  'King',
  'Excellence',
  'Smart (O)',
  'Corporate',
  'Knight',
  'Adventure',
  'Magna',
  'Sportz',
  'Asta',
  'Era',
  'HX 2',
  'HX 3',
  'HX 3+',
  'HX 4',
  'HX 4+',
  'HX 5',
  'HX 6',
  'HX 7',
  'HX 8',
  'HX 10',
  'SX(O)',
  'SX Tech',
  'SX',
  'S(O)',
  'EX',
  'N6',
  'N8',
  'N10',
];

// Zod schema factory compatible with Gemini OpenAPI response_schema (no $ref, nullable, or exclusiveMinimum)
function makeCitationSchema() {
  return z.object({
    documentId: z.string(),
    documentName: z.string(),
    vehicleModel: z.string().optional().default('Hyundai'),
    pageNumber: z.number().int(),
    sectionName: z.string().optional().default('General'),
    excerpt: z.string().optional().default(''),
  });
}

const SpecCategorySchema = z.object({
  category: z.string(),
  items: z.array(
    z.object({
      label: z.string(),
      value: z.string(),
      sourcePage: z.number().int().optional(),
    })
  ),
});

const VehicleRecommendationSchema = z.object({
  vehicleModel: z.string(),
  modelYear: z.string().optional(),
  tagline: z.string().optional().default(''),
  reasoning: z.string(),
  tradeOffs: z.array(z.string()).default([]),
  engineSpecs: z.object({
    engineType: z.string().default('Not specified in brochure'),
    fuelType: z.string().default('Not specified in brochure'),
    power: z.string().default('Not specified in brochure'),
    torque: z.string().default('Not specified in brochure'),
    transmission: z.string().default('Not specified in brochure'),
    seatingCapacity: z.string().default('Not specified in brochure'),
  }),
  features: z.object({
    safety: z.array(z.string()).default([]),
    comfort: z.array(z.string()).default([]),
    technology: z.array(z.string()).default([]),
  }),
  specificationsTable: z.array(SpecCategorySchema).default([]),
  citations: z.array(makeCitationSchema()).default([]),
});

const ComparisonTableSchema = z
  .object({
    title: z.string(),
    columns: z.array(z.string()),
    rows: z.array(
      z.object({
        category: z.string(),
        feature: z.string(),
        values: z.array(z.string()),
        sourceReference: z.string().optional().default(''),
      })
    ),
  })
  .optional();

export const RagStructuredResponseSchema = z.object({
  intent: z.enum([
    'feature_explanation',
    'vehicle_comparison',
    'variant_comparison',
    'recommendation',
    'general',
  ]),
  insufficientEvidence: z.boolean().default(false),
  answerMarkdown: z.string(),
  recommendations: z.array(VehicleRecommendationSchema).default([]),
  comparisonTable: ComparisonTableSchema,
  sourceReferences: z.array(makeCitationSchema()).default([]),
});

/**
 * Detect vehicles, variants, and question intent from query + recent conversation context.
 */
export function analyzeUserQuery(query, recentMessages = []) {
  const historyText = recentMessages
    .slice(-4)
    .map((m) => m.content)
    .join('\n');

  const extractModels = (text) => {
    const found = [];
    for (const model of KNOWN_MODELS) {
      const escaped = model.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (new RegExp(`\\b${escaped}\\b`, 'i').test(text)) {
        // Avoid duplicating 'Creta' if 'Creta N Line' already matched
        if (!found.some((m) => m.toLowerCase().includes(model.toLowerCase()))) {
          found.push(model);
        }
      }
    }
    return found;
  };

  let requestedModels = extractModels(query);
  if (requestedModels.length === 0 && historyText) {
    requestedModels = extractModels(historyText).slice(0, 2);
  }

  const requestedVariants = [];
  for (const variant of KNOWN_VARIANTS) {
    const escaped = variant.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp(`\\b${escaped}\\b`, 'i').test(query)) {
      requestedVariants.push(variant);
    }
  }

  const lower = query.toLowerCase();
  let intent = 'general';
  if (
    requestedModels.length >= 2 &&
    /\b(vs|versus|compare|comparison|difference|better|between)\b/i.test(lower)
  ) {
    intent = 'vehicle_comparison';
  } else if (
    (requestedVariants.length >= 2 || /\bvariants?|trims?\b/i.test(lower)) &&
    /\b(vs|versus|compare|comparison|difference|between)\b/i.test(lower)
  ) {
    intent = 'variant_comparison';
  } else if (
    /\b(recommend|suggest|which\s+(?:car|suv|sedan|hatchback|model|one)|best\s+for|should\s+i\s+buy|looking\s+for|budget|family)\b/i.test(
      lower
    )
  ) {
    intent = 'recommendation';
  } else if (
    /\b(feature|explain|safety|adas|sunroof|engine|mileage|spec|interior|exterior|colour|color|seating|tech)\b/i.test(
      lower
    )
  ) {
    intent = 'feature_explanation';
  }

  return {
    requestedModels,
    requestedVariants,
    intent,
  };
}

/**
 * Retrieve evidence separately per vehicle/variant when comparing, or broadly otherwise.
 */
async function retrieveGroundedEvidence({
  query,
  userId,
  analysis,
  accessibleDocs,
  documentIds = null,
}) {
  const { requestedModels, requestedVariants, intent } = analysis;
  const accessibleModelNames = new Set(
    accessibleDocs.map((d) => d.vehicleModel).filter(Boolean)
  );

  const matchedStoredModels = requestedModels.filter((m) =>
    [...accessibleModelNames].some((am) => am.toLowerCase() === m.toLowerCase())
  );

  // Map requested model names to exact stored casing in MongoDB
  const exactModels = matchedStoredModels.map((reqModel) => {
    const found = [...accessibleModelNames].find(
      (am) => am.toLowerCase() === reqModel.toLowerCase()
    );
    return found || reqModel;
  });

  if (
    (intent === 'vehicle_comparison' || intent === 'recommendation') &&
    exactModels.length >= 2
  ) {
    const perVehicleResults = await Promise.all(
      exactModels.map(async (model) => {
        const subQuery = `${model} ${query}`;
        const subVector = await generateQueryEmbedding(subQuery);
        return hybridRetrieveChunks({
          query: subQuery,
          queryVector: subVector,
          userId,
          vehicleModel: model,
          documentIds,
          limit: 7,
        });
      })
    );
    return mergeUniqueChunks(perVehicleResults.flat());
  }

  if (intent === 'variant_comparison' && requestedVariants.length >= 2) {
    const targetModel = exactModels.length === 1 ? exactModels[0] : null;
    const perVariantResults = await Promise.all(
      requestedVariants.slice(0, 4).map(async (variant) => {
        const subQuery = `${targetModel ? `${targetModel} ` : ''}${variant} variant features specifications`;
        const subVector = await generateQueryEmbedding(subQuery);
        return hybridRetrieveChunks({
          query: subQuery,
          queryVector: subVector,
          userId,
          vehicleModel: targetModel,
          documentIds,
          limit: 6,
        });
      })
    );
    return mergeUniqueChunks(perVariantResults.flat());
  }

  const queryVector = await generateQueryEmbedding(query);
  const singleModel = exactModels.length === 1 ? exactModels[0] : null;

  return hybridRetrieveChunks({
    query,
    queryVector,
    userId,
    vehicleModel: singleModel,
    documentIds,
    limit: 12,
  });
}

function mergeUniqueChunks(chunks) {
  const map = new Map();
  for (const chunk of chunks) {
    const key = String(chunk._id);
    if (!map.has(key) || (chunk.score || 0) > (map.get(key).score || 0)) {
      map.set(key, chunk);
    }
  }
  return [...map.values()].sort((a, b) => (b.score || 0) - (a.score || 0));
}

/**
 * Attach verified VehicleAsset images and exterior colours from MongoDB to recommended vehicles.
 */
async function attachVerifiedAssetsToRecommendations(recommendations, accessibleDocs) {
  if (!Array.isArray(recommendations) || recommendations.length === 0) {
    return [];
  }

  const docIds = accessibleDocs.map((d) => d._id);
  const allAssets = await VehicleAsset.find({ documentId: { $in: docIds } }).lean();

  return recommendations.map((rec) => {
    const modelAssets = allAssets.filter(
      (a) => a.vehicleModel?.toLowerCase() === rec.vehicleModel?.toLowerCase()
    );

    const heroAsset =
      modelAssets.find((a) => a.imageFileId && !a.colourName) ||
      modelAssets.find((a) => a.imageFileId) ||
      null;

    const colourMap = new Map();
    for (const asset of modelAssets) {
      if (!asset.colourName) continue;
      const key = asset.colourName.toLowerCase();
      if (!colourMap.has(key) || (!colourMap.get(key).hasVerifiedImage && asset.imageFileId)) {
        colourMap.set(key, {
          colourName: asset.colourName,
          colourHex: asset.colourHex || '#64748B',
          assetId: asset.imageFileId ? String(asset._id) : null,
          hasVerifiedImage: Boolean(asset.imageFileId),
          sourcePage: asset.sourcePage,
        });
      }
    }

    return {
      ...rec,
      primaryImageAssetId: heroAsset ? String(heroAsset._id) : null,
      availableColours: [...colourMap.values()],
      exShowroomPrice: getPriceForModel(rec.vehicleModel),
    };
  });
}

/**
 * Verify citations against actual retrieved chunks so the LLM cannot invent page numbers or documents.
 */
function sanitizeCitations(citations = [], retrievedChunks = []) {
  const validDocMap = new Map();
  for (const c of retrievedChunks) {
    validDocMap.set(String(c.documentId), c.documentName);
  }

  const deduped = new Map();
  for (const cit of citations) {
    const matchedChunk = retrievedChunks.find(
      (c) =>
        (String(c.documentId) === String(cit.documentId) ||
          c.documentName?.toLowerCase() === cit.documentName?.toLowerCase()) &&
        Number(c.pageNumber) === Number(cit.pageNumber)
    );

    if (!matchedChunk) continue;

    const key = `${matchedChunk.documentId}_${matchedChunk.pageNumber}_${cit.sectionName || ''}`;
    if (!deduped.has(key)) {
      deduped.set(key, {
        documentId: String(matchedChunk.documentId),
        documentName: matchedChunk.documentName,
        vehicleModel: matchedChunk.vehicleModel || cit.vehicleModel || 'Hyundai',
        pageNumber: matchedChunk.pageNumber,
        sectionName: cit.sectionName || matchedChunk.sectionName || 'General',
        excerpt: cit.excerpt || matchedChunk.content.slice(0, 180),
      });
    }
  }

  // Always fall back to top retrieved chunks if model omitted explicit sourceReferences
  if (deduped.size === 0 && retrievedChunks.length > 0) {
    for (const chunk of retrievedChunks.slice(0, 5)) {
      const key = `${chunk.documentId}_${chunk.pageNumber}_${chunk.sectionName}`;
      if (!deduped.has(key)) {
        deduped.set(key, {
          documentId: String(chunk.documentId),
          documentName: chunk.documentName,
          vehicleModel: chunk.vehicleModel || 'Hyundai',
          pageNumber: chunk.pageNumber,
          sectionName: chunk.sectionName || 'General',
          excerpt: chunk.content.replace(/^\[.*?\]\s*/, '').slice(0, 180),
        });
      }
    }
  }

  return [...deduped.values()];
}

const SYSTEM_PROMPT = `You are the official Hyundai Automotive AI Sales & Brochure Advisor.
You MUST answer customer questions strictly and exclusively using the retrieved Hyundai brochure excerpts and the verified online ex-showroom pricing table provided below.

CRITICAL GROUNDING RULES:
1. NEVER invent vehicle specifications, variant names, exterior colours, prices, mileage figures, dimensions, or features.
2. When mentioning prices, ONLY cite the exact verified ex-showroom India price range from the "Verified Online Ex-Showroom Pricing" section below, clearly labeling it as indicative online ex-showroom pricing (not from the PDF brochure).
3. If the retrieved brochure excerpts do not contain the information needed to answer the question (or a specific attribute), explicitly state that the uploaded brochures do not contain that requested information and set "insufficientEvidence": true when the core question cannot be answered.
4. Every technical specification, variant, colour, or feature claim in "answerMarkdown", "recommendations", and "comparisonTable" must be backed by the exact page numbers and document IDs present in the retrieved excerpts.
5. For vehicle recommendations (or when recommending between models such as i20 vs Aura, or showcasing a recommended vehicle), populate "recommendations" with complete verified engine specs, safety/comfort/technology features, categorized "specificationsTable", clear "reasoning", and honest "tradeOffs".
6. For vehicle comparisons (e.g., Alcazar vs Creta) or variant comparisons (e.g., Alcazar Prestige vs Signature), populate "comparisonTable" with clean aligned columns and rows citing source pages (e.g., "Alcazar p.14 / Creta p.11").
7. Format "answerMarkdown" cleanly in Markdown with inline citations like [Hyundai_Alcazar_Brochure.pdf, p. 12].

Retrieved Brochure Context:
{context}

Verified Online Ex-Showroom Pricing (India):
{pricing}

Recent Conversation History:
{history}`;

/**
 * Full RAG execution pipeline for a user chat turn.
 */
export async function executeRagChat({
  userId,
  conversationId,
  userMessage,
  documentIds = null,
}) {
  // 1. Ensure conversation exists & belongs to user
  let conversation;
  if (conversationId) {
    conversation = await Conversation.findOne({ _id: conversationId, userId });
    if (!conversation) {
      const err = new Error('Conversation not found or access denied.');
      err.statusCode = 404;
      throw err;
    }
  } else {
    const title = userMessage.trim().slice(0, 72) || 'New Hyundai Inquiry';
    conversation = await Conversation.create({ userId, title });
  }

  // 2. Load recent conversation history
  const recentMessages = await Message.find({ conversationId: conversation._id })
    .sort({ createdAt: 1 })
    .limit(10)
    .lean();

  // 3. Persist user message immediately
  const savedUserMessage = await Message.create({
    conversationId: conversation._id,
    role: 'user',
    content: userMessage,
  });

  // 4. Find accessible Ready brochures (shared + user's private brochures)
  const docFilter = {
    processingStatus: 'Ready',
    $or: [{ isShared: true }, { userId }],
  };
  if (Array.isArray(documentIds) && documentIds.length > 0) {
    docFilter._id = { $in: documentIds };
  }
  const accessibleDocs = await Document.find(docFilter).lean();

  if (accessibleDocs.length === 0) {
    const emptyResponse = {
      intent: 'general',
      insufficientEvidence: true,
      answerMarkdown:
        'No indexed Hyundai brochures are currently ready in your knowledge base. Please upload a Hyundai PDF brochure or run the brochure seeding script (`npm run seed:brochures`), then try again.',
      recommendations: [],
      comparisonTable: null,
      sourceReferences: [],
    };

    const savedAssistant = await Message.create({
      conversationId: conversation._id,
      role: 'assistant',
      content: emptyResponse.answerMarkdown,
      structuredResponse: emptyResponse,
      sourceReferences: [],
    });

    conversation.updatedAt = new Date();
    await conversation.save();

    return {
      conversation,
      userMessage: savedUserMessage,
      assistantMessage: savedAssistant,
    };
  }

  // 5. Analyze intent, models, and variants
  const analysis = analyzeUserQuery(userMessage, recentMessages);

  // 6. Retrieve grounded chunks using MongoDB Atlas $vectorSearch + keyword supplementation
  const retrievedChunks = await retrieveGroundedEvidence({
    query: userMessage,
    userId,
    analysis,
    accessibleDocs,
    documentIds,
  });

  if (retrievedChunks.length === 0) {
    const noHitResponse = {
      intent: analysis.intent,
      insufficientEvidence: true,
      answerMarkdown:
        'The uploaded Hyundai brochures do not contain sufficient matching information for your query. Please verify that the relevant vehicle brochure is uploaded and indexed.',
      recommendations: [],
      comparisonTable: null,
      sourceReferences: [],
    };

    const savedAssistant = await Message.create({
      conversationId: conversation._id,
      role: 'assistant',
      content: noHitResponse.answerMarkdown,
      structuredResponse: noHitResponse,
      sourceReferences: [],
    });

    conversation.updatedAt = new Date();
    await conversation.save();

    return {
      conversation,
      userMessage: savedUserMessage,
      assistantMessage: savedAssistant,
    };
  }

  // 7. Construct formatted context & history
  const formattedContext = retrievedChunks
    .map(
      (chunk, index) =>
        `[Excerpt ${index + 1}] documentId="${chunk.documentId}" | documentName="${chunk.documentName}" | vehicleModel="${chunk.vehicleModel}" | pageNumber=${chunk.pageNumber} | sectionName="${chunk.sectionName}"\n${chunk.content}`
    )
    .join('\n\n---\n\n');

  const formattedHistory =
    recentMessages.length > 0
      ? recentMessages
          .slice(-6)
          .map((m) => `${m.role === 'user' ? 'Customer' : 'Advisor'}: ${m.content}`)
          .join('\n')
      : 'None';

  const formattedPricing = getAllPricingContextText(analysis.requestedModels);

  // 8. Invoke configured AI provider (Gemini via LangChain.js or xAI Grok) with Zod structured output
  const rawResult = await invokeStructuredRagLlm({
    formattedContext,
    formattedPricing,
    formattedHistory,
    userMessage,
    intentHint: analysis.intent,
  });

  const validated = RagStructuredResponseSchema.parse(rawResult);

  // 9. Attach verified GridFS vehicle images & brochure exterior colours + sanitize citations
  const enrichedRecommendations = await attachVerifiedAssetsToRecommendations(
    validated.recommendations,
    accessibleDocs
  );
  const verifiedCitations = sanitizeCitations(validated.sourceReferences, retrievedChunks);

  const finalStructured = {
    ...validated,
    recommendations: enrichedRecommendations.map((rec) => ({
      ...rec,
      citations: sanitizeCitations(rec.citations, retrievedChunks),
    })),
    sourceReferences: verifiedCitations,
  };

  // 10. Update conversation title if this was the first turn
  if (recentMessages.length === 0) {
    conversation.title = userMessage.trim().slice(0, 72);
  }
  conversation.updatedAt = new Date();
  await conversation.save();

  // 11. Save assistant message
  const savedAssistantMessage = await Message.create({
    conversationId: conversation._id,
    role: 'assistant',
    content: finalStructured.answerMarkdown,
    structuredResponse: finalStructured,
    sourceReferences: verifiedCitations,
  });

  return {
    conversation,
    userMessage: savedUserMessage,
    assistantMessage: savedAssistantMessage,
  };
}

async function invokeStructuredRagLlm({
  formattedContext,
  formattedPricing,
  formattedHistory,
  userMessage,
  intentHint,
}) {
  const provider = getActiveAiProvider();

  if (provider === 'xai') {
    const { apiKey, baseUrl, chatModel } = getXaiConfig();
    const systemText = SYSTEM_PROMPT.replace('{context}', formattedContext)
      .replace('{pricing}', formattedPricing)
      .replace('{history}', formattedHistory);
    const jsonInstruction = `${systemText}

Return ONLY a valid JSON object matching this exact schema:
{
  "intent": "feature_explanation" | "vehicle_comparison" | "variant_comparison" | "recommendation" | "general",
  "insufficientEvidence": boolean,
  "answerMarkdown": string,
  "recommendations": [
    {
      "vehicleModel": string,
      "modelYear": string | null,
      "tagline": string,
      "reasoning": string,
      "tradeOffs": string[],
      "engineSpecs": { "engineType": string, "fuelType": string, "power": string, "torque": string, "transmission": string, "seatingCapacity": string },
      "features": { "safety": string[], "comfort": string[], "technology": string[] },
      "specificationsTable": [{ "category": string, "items": [{ "label": string, "value": string, "sourcePage": number }] }],
      "citations": [{ "documentId": string, "documentName": string, "vehicleModel": string, "pageNumber": number, "sectionName": string, "excerpt": string }]
    }
  ],
  "comparisonTable": { "title": string, "columns": string[], "rows": [{ "category": string, "feature": string, "values": string[], "sourceReference": string }] } | null,
  "sourceReferences": [{ "documentId": string, "documentName": string, "vehicleModel": string, "pageNumber": number, "sectionName": string, "excerpt": string }]
}`;

    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: chatModel,
        temperature: 0.1,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: jsonInstruction },
          {
            role: 'user',
            content: `Customer Question: ${userMessage}\nDetected Intent Hint: ${intentHint}`,
          },
        ],
      }),
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data?.error || `xAI Chat API error (${res.status})`);
    }

    const rawText = data?.choices?.[0]?.message?.content || '{}';
    return JSON.parse(rawText);
  }

  const chatModel = createChatModel({ temperature: 0.1 });
  const structuredLlm = chatModel.withStructuredOutput(RagStructuredResponseSchema);
  const prompt = ChatPromptTemplate.fromMessages([
    ['system', SYSTEM_PROMPT],
    ['human', 'Customer Question: {question}\nDetected Intent Hint: {intentHint}'],
  ]);

  const chain = prompt.pipe(structuredLlm);
  return chain.invoke({
    context: formattedContext,
    pricing: formattedPricing,
    history: formattedHistory,
    question: userMessage,
    intentHint,
  });
}
