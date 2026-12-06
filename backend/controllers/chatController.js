import { z } from 'zod';
import Conversation from '../models/Conversation.js';
import Message from '../models/Message.js';
import { executeRagChat } from '../services/ragService.js';

const chatRequestSchema = z.object({
  message: z.string().trim().min(1, 'Message cannot be empty').max(4000),
  conversationId: z.string().nullable().optional(),
  documentIds: z.array(z.string()).nullable().optional(),
});

const createConversationSchema = z.object({
  title: z.string().trim().min(1).max(140).optional(),
});

export async function sendChatMessage(req, res, next) {
  try {
    const { message, conversationId, documentIds } = chatRequestSchema.parse(req.body);

    const result = await executeRagChat({
      userId: req.user._id,
      conversationId: conversationId || null,
      userMessage: message,
      documentIds: documentIds || null,
    });

    return res.status(200).json({
      success: true,
      conversation: result.conversation,
      userMessage: result.userMessage,
      assistantMessage: result.assistantMessage,
    });
  } catch (err) {
    return next(err);
  }
}

export async function createConversation(req, res, next) {
  try {
    const parsed = createConversationSchema.parse(req.body || {});
    const conversation = await Conversation.create({
      userId: req.user._id,
      title: parsed.title || 'New Hyundai Inquiry',
    });

    return res.status(201).json({
      success: true,
      conversation,
    });
  } catch (err) {
    return next(err);
  }
}

export async function listConversations(req, res, next) {
  try {
    const conversations = await Conversation.find({ userId: req.user._id })
      .sort({ updatedAt: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      conversations,
    });
  } catch (err) {
    return next(err);
  }
}

export async function getConversationMessages(req, res, next) {
  try {
    const conversation = await Conversation.findOne({
      _id: req.params.id,
      userId: req.user._id,
    }).lean();

    if (!conversation) {
      return res.status(404).json({
        success: false,
        message: 'Conversation not found or access denied.',
      });
    }

    const messages = await Message.find({ conversationId: conversation._id })
      .sort({ createdAt: 1 })
      .lean();

    return res.status(200).json({
      success: true,
      conversation,
      messages,
    });
  } catch (err) {
    return next(err);
  }
}

export async function deleteConversation(req, res, next) {
  try {
    const conversation = await Conversation.findOne({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!conversation) {
      return res.status(404).json({
        success: false,
        message: 'Conversation not found or access denied.',
      });
    }

    await Message.deleteMany({ conversationId: conversation._id });
    await Conversation.deleteOne({ _id: conversation._id });

    return res.status(200).json({
      success: true,
      message: 'Conversation deleted successfully.',
    });
  } catch (err) {
    return next(err);
  }
}
