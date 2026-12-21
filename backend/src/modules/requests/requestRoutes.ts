import { Router, type Request } from 'express';
import { z } from 'zod';
import { optionalAuth, requireAuth, requireRole, requireStaff, requireVerifiedOrg } from '../../middleware/auth';
import { requestLimiter } from '../../middleware/rateLimit';
import { cleanText, codeList, idParam, latLng, phone, validate } from '../../middleware/validate';
import { handler, ok } from '../../utils/http';
import {
  acceptOffer, cancelRequest, createRequest, getRequestView, listUserRequests, rejectOffer, updateStatus, type Viewer,
} from './requestService';

export const requestRouter = Router();

const viewer = (req: Request): Viewer => ({ user: req.user ?? null, guestToken: (req.headers['x-guest-token'] as string | undefined) ?? null });

const createSchema = z.object({
  categoryCode: z.string().trim().toUpperCase(),
  location: latLng,
  address: cleanText(250).optional().nullable(),
  description: cleanText(1000).default(''),
  capabilities: codeList.default([]),
  specialty: z.string().trim().toUpperCase().max(40).optional().nullable(),
  preferredKey: z.string().regex(/^(unit|facility):\d+$/).optional().nullable(),
  contactPhone: phone.optional().nullable(),
  guest: z.object({ name: cleanText(80).pipe(z.string().min(2)), phone }).optional().nullable(),
});

/** Create an emergency request (logged-in user or guest). */
requestRouter.post(
  '/',
  requestLimiter,
  optionalAuth,
  validate(createSchema),
  handler(async (req, res) => {
    const body = req.valid!.body as z.infer<typeof createSchema>;
    const result = createRequest(body, req.user ?? null);
    ok(res, result, 201);
  }),
);

requestRouter.get(
  '/',
  requireAuth,
  requireRole('USER'),
  handler(async (req, res) => ok(res, listUserRequests(req.user!.id))),
);

requestRouter.get(
  '/:id',
  optionalAuth,
  validate(idParam, 'params'),
  handler(async (req, res) => ok(res, getRequestView(req.valid!.params.id, viewer(req)))),
);

requestRouter.post(
  '/:id/cancel',
  optionalAuth,
  validate(idParam, 'params'),
  validate(z.object({ reason: cleanText(300).optional().nullable() })),
  handler(async (req, res) => ok(res, cancelRequest(req.valid!.params.id, viewer(req), req.valid!.body.reason ?? null))),
);

requestRouter.post(
  '/:id/accept',
  requireAuth,
  requireStaff('OWNER', 'DISPATCHER', 'FACILITY_STAFF'),
  requireVerifiedOrg,
  validate(idParam, 'params'),
  handler(async (req, res) => ok(res, acceptOffer(req.valid!.params.id, req.user!))),
);

requestRouter.post(
  '/:id/reject',
  requireAuth,
  requireStaff('OWNER', 'DISPATCHER', 'FACILITY_STAFF'),
  requireVerifiedOrg,
  validate(idParam, 'params'),
  validate(z.object({ reason: cleanText(300).optional().nullable() })),
  handler(async (req, res) => ok(res, rejectOffer(req.valid!.params.id, req.user!, req.valid!.body.reason ?? null))),
);

requestRouter.put(
  '/:id/status',
  requireAuth,
  requireStaff(),
  requireVerifiedOrg,
  validate(idParam, 'params'),
  validate(z.object({ status: z.enum(['EN_ROUTE', 'ARRIVED', 'TRANSPORTING', 'COMPLETED']), note: cleanText(300).optional().nullable() })),
  handler(async (req, res) => ok(res, updateStatus(req.valid!.params.id, req.valid!.body.status, req.user!, req.valid!.body.note ?? null))),
);
