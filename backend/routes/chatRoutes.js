import { Router } from 'express';
import {
  createConversation,
  deleteConversation,
  getConversationMessages,
  listConversations,
  sendChatMessage,
} from '../controllers/chatController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = Router();

router.post('/chat', protect, sendChatMessage);
router.post('/conversations', protect, createConversation);
router.get('/conversations', protect, listConversations);
router.get('/conversations/:id/messages', protect, getConversationMessages);
router.delete('/conversations/:id', protect, deleteConversation);

export default router;
