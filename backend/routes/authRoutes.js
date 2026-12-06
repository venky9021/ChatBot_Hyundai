import { Router } from 'express';
import { getMe, login, logout, register } from '../controllers/authController.js';
import { authRateLimiter, protect } from '../middleware/authMiddleware.js';

const router = Router();

router.post('/register', authRateLimiter, register);
router.post('/login', authRateLimiter, login);
router.post('/logout', logout);
router.get('/me', protect, getMe);

export default router;
