import type { RequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';
import { config } from '../config';

const passthrough: RequestHandler = (_req, _res, next) => next();

function limiter(limit: number, message: string): RequestHandler {
  if (!config.rateLimit.enabled) return passthrough;
  return rateLimit({
    windowMs: 60_000,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { success: false, error: { code: 'RATE_LIMITED', message } },
  });
}

export const generalLimiter = limiter(config.rateLimit.generalPerMinute, 'Too many requests. Please slow down.');
export const authLimiter = limiter(config.rateLimit.authPerMinute, 'Too many sign-in attempts. Try again in a minute.');
export const requestLimiter = limiter(
  config.rateLimit.requestsPerMinute,
  'Too many emergency requests from this device. If this is a real emergency, call the emergency number now.',
);
