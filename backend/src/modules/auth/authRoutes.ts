import { Router, type Response } from 'express';
import { z } from 'zod';
import { config } from '../../config';
import { requireAuth } from '../../middleware/auth';
import { authLimiter } from '../../middleware/rateLimit';
import { cleanText, phone, validate } from '../../middleware/validate';
import { handler, ok, unauthorized } from '../../utils/http';
import { audit } from '../../services/audit';
import {
  authenticateCredentials, createUser, issueRefreshToken, loadAuthUser, revokeRefreshToken, rotateRefreshToken, signAccessToken, type AuthUser,
} from './authService';

export const REFRESH_COOKIE = 'rl_refresh';

export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128)
  .regex(/[A-Za-z]/, 'Password must contain a letter')
  .regex(/[0-9]/, 'Password must contain a number');

const registerSchema = z.object({
  name: cleanText(80).pipe(z.string().min(2, 'Name is required')),
  email: z.email().max(120),
  phone: phone.optional().nullable(),
  password: passwordSchema,
});

const loginSchema = z.object({ email: z.email(), password: z.string().min(1).max(128) });

/** Issue an access token + rotate the refresh cookie. */
export function startSession(res: Response, user: AuthUser) {
  const { token, expiresAt } = issueRefreshToken(user.id);
  res.cookie(REFRESH_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.env === 'production', // dev LAN demo runs over plain HTTP too; production must be HTTPS
    path: '/api/auth',
    expires: new Date(expiresAt),
  });
  // The refresh token is also returned in the body so a browser tab can keep its own session
  // (sessionStorage), which lets a demo run different roles in different tabs of one browser.
  return { user, accessToken: signAccessToken(user), refreshToken: token, expiresIn: config.auth.accessTokenTtlSeconds };
}

export const authRouter = Router();

authRouter.post(
  '/register',
  authLimiter,
  validate(registerSchema),
  handler(async (req, res) => {
    const body = req.valid!.body as z.infer<typeof registerSchema>;
    const id = await createUser({ ...body, role: 'USER' });
    audit(id, 'USER_REGISTERED', 'user', id);
    ok(res, startSession(res, loadAuthUser(id)!), 201);
  }),
);

authRouter.post(
  '/login',
  authLimiter,
  validate(loginSchema),
  handler(async (req, res) => {
    const { email, password } = req.valid!.body as z.infer<typeof loginSchema>;
    const user = await authenticateCredentials(email, password);
    ok(res, startSession(res, user));
  }),
);

authRouter.post(
  '/refresh',
  authLimiter,
  handler(async (req, res) => {
    const token = (typeof req.body?.refreshToken === 'string' && req.body.refreshToken) || req.cookies?.[REFRESH_COOKIE];
    if (!token) throw unauthorized('No refresh session');
    const rotated = rotateRefreshToken(token);
    const user = loadAuthUser(rotated.userId);
    if (!user || user.status !== 'ACTIVE') throw unauthorized('Account unavailable');
    res.cookie(REFRESH_COOKIE, rotated.token, { httpOnly: true, sameSite: 'lax', secure: config.env === 'production', path: '/api/auth', expires: new Date(rotated.expiresAt) });
    ok(res, { user, accessToken: signAccessToken(user), refreshToken: rotated.token, expiresIn: config.auth.accessTokenTtlSeconds });
  }),
);

authRouter.post(
  '/logout',
  handler(async (req, res) => {
    const token = (typeof req.body?.refreshToken === 'string' && req.body.refreshToken) || req.cookies?.[REFRESH_COOKIE];
    if (token) revokeRefreshToken(token);
    res.clearCookie(REFRESH_COOKIE, { path: '/api/auth' });
    ok(res, { loggedOut: true });
  }),
);

authRouter.get(
  '/me',
  requireAuth,
  handler(async (req, res) => ok(res, { user: req.user })),
);
