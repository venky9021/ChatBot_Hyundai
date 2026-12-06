import jwt from 'jsonwebtoken';
import rateLimit from 'express-rate-limit';
import User from '../models/User.js';

export const AUTH_COOKIE_NAME = 'hyundai_token';

/**
 * Parse duration strings like '1d', '12h', '30m' into milliseconds for cookie maxAge.
 */
export function parseDurationToMs(expiresIn = '1d') {
  if (typeof expiresIn === 'number') {
    return expiresIn * 1000;
  }
  const match = String(expiresIn).trim().match(/^(\d+)([smhd])$/i);
  if (!match) {
    return 24 * 60 * 60 * 1000;
  }
  const value = Number(match[1]);
  const unit = match[2].toLowerCase();
  const multipliers = {
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
  };
  return value * multipliers[unit];
}

function resolveCookieSameSite(isProduction) {
  if (!isProduction) return 'lax';
  if (process.env.COOKIE_SAME_SITE) return process.env.COOKIE_SAME_SITE;
  const frontendUrl = process.env.FRONTEND_URL?.trim().replace(/\/+$/, '');
  const renderUrl = process.env.RENDER_EXTERNAL_URL?.trim().replace(/\/+$/, '');
  if (frontendUrl && frontendUrl !== renderUrl) {
    return 'none';
  }
  return 'lax';
}

export function getAuthCookieOptions() {
  const isProduction = process.env.NODE_ENV === 'production';
  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: resolveCookieSameSite(isProduction),
    maxAge: parseDurationToMs(process.env.JWT_EXPIRES_IN || '1d'),
    path: '/',
  };
}

export function signAuthToken(userId) {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET environment variable is not set.');
  }
  return jwt.sign({ userId: String(userId) }, secret, {
    expiresIn: process.env.JWT_EXPIRES_IN || '1d',
  });
}

/**
 * Express middleware enforcing authenticated HTTP-only JWT cookie sessions.
 */
export async function protect(req, res, next) {
  try {
    const token = req.cookies?.[AUTH_COOKIE_NAME];
    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required. Please sign in.',
      });
    }

    const secret = process.env.JWT_SECRET;
    if (!secret) {
      throw new Error('JWT_SECRET environment variable is not set.');
    }

    const decoded = jwt.verify(token, secret);
    const user = await User.findById(decoded.userId);
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Session invalid or user no longer exists.',
      });
    }

    req.user = user;
    return next();
  } catch (err) {
    if (err.name === 'TokenExpiredError' || err.name === 'JsonWebTokenError') {
      return res.status(401).json({
        success: false,
        message: 'Session expired or invalid. Please sign in again.',
      });
    }
    return next(err);
  }
}

/**
 * Rate limiter protecting authentication endpoints against brute-force attempts.
 */
export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test',
  message: {
    success: false,
    message: 'Too many authentication attempts. Please try again after 15 minutes.',
  },
});
