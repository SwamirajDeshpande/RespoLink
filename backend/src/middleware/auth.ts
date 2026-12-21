import type { RequestHandler } from 'express';
import { loadAuthUser, verifyAccessToken, type Role, type StaffRole } from '../modules/auth/authService';
import { forbidden, unauthorized } from '../utils/http';

function bearer(header: string | undefined): string | null {
  if (!header) return null;
  const [scheme, token] = header.split(' ');
  return scheme?.toLowerCase() === 'bearer' && token ? token : null;
}

/** Attach req.user when a valid access token is present; never rejects. */
export const optionalAuth: RequestHandler = (req, _res, next) => {
  const token = bearer(req.headers.authorization);
  if (!token) return next();
  try {
    const { userId } = verifyAccessToken(token);
    const user = loadAuthUser(userId);
    if (user && user.status === 'ACTIVE') req.user = user;
  } catch {
    /* treated as anonymous */
  }
  next();
};

/** Require a valid, active account. The user is re-loaded from the DB so suspensions apply immediately. */
export const requireAuth: RequestHandler = (req, _res, next) => {
  const token = bearer(req.headers.authorization);
  if (!token) return next(unauthorized());
  try {
    const { userId } = verifyAccessToken(token);
    const user = loadAuthUser(userId);
    if (!user) return next(unauthorized('Account no longer exists'));
    if (user.status !== 'ACTIVE') return next(forbidden('This account is suspended'));
    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
};

export function requireRole(...roles: Role[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) return next(unauthorized());
    if (!roles.includes(req.user.role)) return next(forbidden());
    next();
  };
}

/** Provider staff of any organisation, optionally restricted to certain staff roles. */
export function requireStaff(...staffRoles: StaffRole[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) return next(unauthorized());
    const staff = req.user.staff;
    if (req.user.role !== 'PROVIDER' || !staff) return next(forbidden('Provider staff account required'));
    if (staffRoles.length && !staffRoles.includes(staff.staffRole)) {
      return next(forbidden(`This action needs one of these staff roles: ${staffRoles.join(', ')}`));
    }
    next();
  };
}

/** Backend-enforced verification gate: operational actions need an admin-verified organisation. */
export const requireVerifiedOrg: RequestHandler = (req, _res, next) => {
  const staff = req.user?.staff;
  if (!staff) return next(forbidden('Provider staff account required'));
  if (staff.orgVerification !== 'VERIFIED') {
    return next(forbidden(`Your organisation is ${staff.orgVerification.replace('_', ' ').toLowerCase()}. Only verified providers can receive or handle requests.`));
  }
  next();
};
