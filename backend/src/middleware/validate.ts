import type { RequestHandler } from 'express';
import { z, type ZodType } from 'zod';
import { badRequest } from '../utils/http';

type Source = 'body' | 'query' | 'params';

/**
 * Validate and coerce a request part with a zod schema.
 * The parsed value is stored on `req.valid[source]` (Express 5 makes req.query read-only).
 */
export function validate(schema: ZodType, source: Source = 'body'): RequestHandler {
  return (req, _res, next) => {
    const result = schema.safeParse(req[source] ?? {});
    if (!result.success) {
      const issues = result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
      return next(badRequest('Validation failed', issues));
    }
    req.valid = { ...(req.valid ?? {}), [source]: result.data };
    next();
  };
}

// Reusable schema pieces -----------------------------------------------------

/** Trim strings and strip control characters / angle brackets (basic sanitisation; React escapes on output too). */
export const cleanText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    // eslint-disable-next-line no-control-regex
    .transform((s) => s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F<>]/g, ''));

export const phone = z
  .string()
  .trim()
  .regex(/^\+?[0-9 ()-]{6,20}$/, 'Enter a valid phone number');

export const lat = z.coerce.number().min(-90).max(90);
export const lng = z.coerce.number().min(-180).max(180);
export const latLng = z.object({ lat, lng });
export const idParam = z.object({ id: z.coerce.number().int().positive() });
export const codeList = z.array(z.string().trim().toUpperCase().regex(/^[A-Z0-9_]{1,40}$/)).max(30);
