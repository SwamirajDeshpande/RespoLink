import type { AuthUser } from '../modules/auth/authService';

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      valid?: { body?: any; query?: any; params?: any };
    }
  }
}

export {};
