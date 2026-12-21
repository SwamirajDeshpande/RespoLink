import { Router } from 'express';
import { z } from 'zod';
import { getDb, nowIso, parseJson } from '../../db/database';
import { requireAuth, requireRole } from '../../middleware/auth';
import { cleanText, idParam, lat, lng, validate } from '../../middleware/validate';
import { audit } from '../../services/audit';
import { notifyOrgStaff } from '../../services/notifications';
import { createTrafficSnapshot, trafficStatus } from '../../services/trafficService';
import { realtime } from '../../sockets/realtime';
import { conflict, handler, notFound, ok } from '../../utils/http';
import { mapCategory } from '../matching/matchingService';
import { orgView } from '../providers/providerRoutes';

export const adminRouter = Router();
adminRouter.use(requireAuth, requireRole('ADMIN'));

function orgRow(o: Record<string, unknown>) {
  return {
    id: o.id, name: o.name, orgType: o.org_type, licenseNumber: o.license_number, address: o.address, phone: o.phone, email: o.email,
    verificationStatus: o.verification_status, verificationNote: o.verification_note, availability: o.availability_status,
    availabilityUpdatedAt: o.availability_updated_at, isDemo: !!o.is_demo, createdAt: o.created_at, verifiedAt: o.verified_at,
    documents: parseJson(o.documents_json as string, []), lat: o.lat, lng: o.lng, ownerName: o.owner_name, ownerEmail: o.owner_email,
    units: o.units, facilities: o.facilities,
  };
}

const ORG_SELECT = `SELECT o.*, u.name AS owner_name, u.email AS owner_email,
   (SELECT COUNT(*) FROM emergency_units WHERE org_id = o.id) AS units,
   (SELECT COUNT(*) FROM facilities WHERE org_id = o.id) AS facilities
   FROM provider_organizations o JOIN users u ON u.id = o.owner_user_id`;

adminRouter.get(
  '/providers/pending',
  handler(async (_req, res) => {
    ok(res, getDb().all(`${ORG_SELECT} WHERE o.verification_status = 'PENDING_VERIFICATION' ORDER BY o.created_at`).map(orgRow));
  }),
);

adminRouter.get(
  '/providers',
  validate(z.object({ status: z.enum(['PENDING_VERIFICATION', 'VERIFIED', 'REJECTED', 'SUSPENDED']).optional() }), 'query'),
  handler(async (req, res) => {
    const { status } = req.valid!.query;
    const rows = status ? getDb().all(`${ORG_SELECT} WHERE o.verification_status = ? ORDER BY o.name`, [status]) : getDb().all(`${ORG_SELECT} ORDER BY o.name`);
    ok(res, rows.map(orgRow));
  }),
);

adminRouter.get(
  '/providers/:id',
  validate(idParam, 'params'),
  handler(async (req, res) => {
    const id = req.valid!.params.id as number;
    if (!getDb().get('SELECT 1 FROM provider_organizations WHERE id = ?', [id])) throw notFound('Organisation');
    ok(res, orgView(id));
  }),
);

const decisionSchema = z.object({ note: cleanText(500).optional().nullable() });

function setVerification(orgId: number, status: 'VERIFIED' | 'REJECTED' | 'SUSPENDED', adminId: number, note: string | null, allowedFrom: string[]) {
  const db = getDb();
  const o = db.get('SELECT * FROM provider_organizations WHERE id = ?', [orgId]);
  if (!o) throw notFound('Organisation');
  if (!allowedFrom.includes(o.verification_status)) throw conflict(`Organisation is ${o.verification_status}; cannot change to ${status}`);
  const ts = nowIso();
  db.run(
    `UPDATE provider_organizations SET verification_status = ?, verification_note = ?, verified_at = CASE WHEN ? = 'VERIFIED' THEN ? ELSE verified_at END,
            verified_by = CASE WHEN ? = 'VERIFIED' THEN ? ELSE verified_by END,
            availability_status = CASE WHEN ? = 'VERIFIED' THEN 'AVAILABLE' ELSE 'OFFLINE' END, availability_updated_at = ?, updated_at = ? WHERE id = ?`,
    [status, note, status, ts, status, adminId, status, ts, ts, orgId],
  );
  // Withdraw live offers to an organisation that is no longer verified.
  if (status !== 'VERIFIED') {
    const offers = db.all(`SELECT id, request_id FROM request_offers WHERE org_id = ? AND status = 'PENDING'`, [orgId]);
    for (const off of offers) {
      db.run(`UPDATE request_offers SET status = 'WITHDRAWN', responded_at = ?, reason = 'Organisation suspended' WHERE id = ?`, [ts, off.id]);
    }
    if (offers.length) {
      // Lazy import avoids a module cycle (requests -> matching -> admin).
      import('../requests/requestService').then(({ offerNext }) => offers.forEach((off) => offerNext(off.request_id, adminId)));
    }
  }
  audit(adminId, `PROVIDER_${status}`, 'organization', orgId, { note, previous: o.verification_status });
  const titles = { VERIFIED: 'Organisation verified', REJECTED: 'Registration rejected', SUSPENDED: 'Organisation suspended' };
  notifyOrgStaff(orgId, { type: `ORG_${status}`, title: titles[status], body: note ?? '' });
  realtime.toOrg(orgId, 'org:updated', { verificationStatus: status });
  realtime.toAdmins('admin:activity', { type: `PROVIDER_${status}`, orgId, at: ts });
  return orgView(orgId);
}

adminRouter.put('/providers/:id/verify', validate(idParam, 'params'), validate(decisionSchema), handler(async (req, res) => {
  ok(res, setVerification(req.valid!.params.id, 'VERIFIED', req.user!.id, req.valid!.body.note ?? null, ['PENDING_VERIFICATION', 'REJECTED', 'SUSPENDED']));
}));
adminRouter.put('/providers/:id/reject', validate(idParam, 'params'), validate(decisionSchema), handler(async (req, res) => {
  ok(res, setVerification(req.valid!.params.id, 'REJECTED', req.user!.id, req.valid!.body.note ?? null, ['PENDING_VERIFICATION']));
}));
adminRouter.put('/providers/:id/suspend', validate(idParam, 'params'), validate(decisionSchema), handler(async (req, res) => {
  ok(res, setVerification(req.valid!.params.id, 'SUSPENDED', req.user!.id, req.valid!.body.note ?? null, ['VERIFIED']));
}));

adminRouter.get(
  '/users',
  handler(async (_req, res) => {
    const rows = getDb().all(
      `SELECT u.id, u.name, u.email, u.phone, u.role, u.status, u.created_at, ps.staff_role, o.name AS org_name
         FROM users u LEFT JOIN provider_staff ps ON ps.user_id = u.id LEFT JOIN provider_organizations o ON o.id = ps.org_id ORDER BY u.id`,
    );
    ok(res, rows.map((u) => ({ id: u.id, name: u.name, email: u.email, phone: u.phone, role: u.role, status: u.status, createdAt: u.created_at, staffRole: u.staff_role, orgName: u.org_name })));
  }),
);

adminRouter.put(
  '/users/:id/status',
  validate(idParam, 'params'),
  validate(z.object({ status: z.enum(['ACTIVE', 'SUSPENDED']) })),
  handler(async (req, res) => {
    const id = req.valid!.params.id as number;
    if (id === req.user!.id) throw conflict('You cannot suspend your own account');
    if (!getDb().run('UPDATE users SET status = ?, updated_at = ? WHERE id = ?', [req.valid!.body.status, nowIso(), id]).changes) throw notFound('User');
    if (req.valid!.body.status === 'SUSPENDED') getDb().run('UPDATE refresh_tokens SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL', [nowIso(), id]);
    audit(req.user!.id, `USER_${req.valid!.body.status}`, 'user', id);
    ok(res, { id, status: req.valid!.body.status });
  }),
);

adminRouter.get(
  '/requests',
  validate(z.object({ status: z.string().optional(), limit: z.coerce.number().int().min(1).max(500).default(100) }), 'query'),
  handler(async (req, res) => {
    const { status, limit } = req.valid!.query;
    const rows = getDb().all(
      `SELECT r.id, r.public_code, r.status, r.category_code, c.name AS category_name, c.color, r.created_at, r.updated_at, r.accepted_at, r.closed_at,
              r.lat, r.lng, r.address, r.user_id IS NULL AS is_guest, org.name AS org_name, u.call_sign,
              (SELECT COUNT(*) FROM request_offers WHERE request_id = r.id) AS offers
         FROM emergency_requests r JOIN service_categories c ON c.code = r.category_code
         LEFT JOIN service_assignments a ON a.request_id = r.id LEFT JOIN provider_organizations org ON org.id = a.org_id
         LEFT JOIN emergency_units u ON u.id = a.unit_id
        WHERE (? IS NULL OR r.status = ?) ORDER BY r.id DESC LIMIT ?`,
      [status ?? null, status ?? null, limit],
    );
    ok(res, rows.map((r) => ({
      id: r.id, publicCode: r.public_code, status: r.status, category: { code: r.category_code, name: r.category_name, color: r.color },
      createdAt: r.created_at, updatedAt: r.updated_at, acceptedAt: r.accepted_at, closedAt: r.closed_at, location: { lat: r.lat, lng: r.lng, address: r.address },
      isGuest: !!r.is_guest, providerName: r.org_name, unitCallSign: r.call_sign, offers: r.offers,
    })));
  }),
);

adminRouter.get(
  '/analytics',
  handler(async (_req, res) => {
    const db = getDb();
    const one = (sql: string) => db.get<{ n: number }>(sql)!.n;
    const byStatus = db.all('SELECT status, COUNT(*) AS n FROM emergency_requests GROUP BY status');
    const byCategory = db.all('SELECT category_code AS code, COUNT(*) AS n FROM emergency_requests GROUP BY category_code ORDER BY n DESC');
    const acceptance = db.get(
      `SELECT AVG((julianday(accepted_at) - julianday(created_at)) * 86400) AS avg_s, COUNT(*) AS n FROM emergency_requests WHERE accepted_at IS NOT NULL`,
    );
    const offers = db.all('SELECT status, COUNT(*) AS n FROM request_offers GROUP BY status');
    const routing = db.get('SELECT COUNT(*) AS n, AVG(compute_ms) AS avg_ms, MAX(compute_ms) AS max_ms, AVG(settled_count) AS avg_settled FROM route_calculations');
    const daily = db.all(
      `SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS n FROM emergency_requests WHERE created_at >= date('now', '-13 days') GROUP BY day ORDER BY day`,
    );
    const availability = db.all(
      `SELECT o.id, o.name, o.org_type, o.availability_status, o.availability_updated_at, o.is_demo,
              (SELECT COUNT(*) FROM emergency_units WHERE org_id = o.id AND status = 'AVAILABLE') AS units_available,
              (SELECT COUNT(*) FROM emergency_units WHERE org_id = o.id) AS units_total
         FROM provider_organizations o WHERE o.verification_status = 'VERIFIED' ORDER BY o.org_type, o.name`,
    );
    ok(res, {
      totals: {
        users: one(`SELECT COUNT(*) AS n FROM users WHERE role = 'USER'`),
        organizations: one('SELECT COUNT(*) AS n FROM provider_organizations'),
        verified: one(`SELECT COUNT(*) AS n FROM provider_organizations WHERE verification_status = 'VERIFIED'`),
        pending: one(`SELECT COUNT(*) AS n FROM provider_organizations WHERE verification_status = 'PENDING_VERIFICATION'`),
        facilities: one('SELECT COUNT(*) AS n FROM facilities'),
        units: one('SELECT COUNT(*) AS n FROM emergency_units'),
        activeRequests: one(`SELECT COUNT(*) AS n FROM emergency_requests WHERE status NOT IN ('COMPLETED','CANCELLED','NO_PROVIDER')`),
        totalRequests: one('SELECT COUNT(*) AS n FROM emergency_requests'),
      },
      byStatus,
      byCategory,
      offers,
      averageAcceptanceSeconds: acceptance?.avg_s ?? null,
      acceptedRequests: acceptance?.n ?? 0,
      routing: { calculations: routing?.n ?? 0, avgComputeMs: routing?.avg_ms ?? null, maxComputeMs: routing?.max_ms ?? null, avgSettledNodes: routing?.avg_settled ?? null },
      daily,
      availability: availability.map((a) => ({
        id: a.id, name: a.name, orgType: a.org_type, availability: a.availability_status, updatedAt: a.availability_updated_at, isDemo: !!a.is_demo,
        unitsAvailable: a.units_available, unitsTotal: a.units_total,
      })),
    });
  }),
);

// Service catalogue management -----------------------------------------------------------------

const categorySchema = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9_]{2,30}$/),
  name: cleanText(60).pipe(z.string().min(2)),
  description: cleanText(300).default(''),
  icon: z.string().trim().max(30).default('siren'),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#dc2626'),
  dispatchMode: z.enum(['UNIT', 'FACILITY']),
  fulfilledBy: z.string().trim().toUpperCase().optional(),
  needsDestination: z.boolean().default(false),
  capabilities: z.array(z.object({ code: z.string().trim().toUpperCase().regex(/^[A-Z0-9_]{1,40}$/), label: cleanText(60) })).max(40).default([]),
  sortOrder: z.coerce.number().int().default(100),
  active: z.boolean().default(true),
});

adminRouter.get('/categories', handler(async (_req, res) => ok(res, getDb().all('SELECT * FROM service_categories ORDER BY sort_order').map(mapCategory))));

adminRouter.post(
  '/categories',
  validate(categorySchema),
  handler(async (req, res) => {
    const c = req.valid!.body as z.infer<typeof categorySchema>;
    if (getDb().get('SELECT 1 FROM service_categories WHERE code = ?', [c.code])) throw conflict('Category code already exists');
    const id = getDb().run(
      `INSERT INTO service_categories (code, name, description, icon, color, dispatch_mode, fulfilled_by, needs_destination, capabilities_json, sort_order, active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [c.code, c.name, c.description, c.icon, c.color, c.dispatchMode, c.fulfilledBy ?? c.code, c.needsDestination, JSON.stringify(c.capabilities), c.sortOrder, c.active],
    ).lastInsertRowid;
    audit(req.user!.id, 'CATEGORY_CREATED', 'service_category', id, { code: c.code });
    ok(res, mapCategory(getDb().get('SELECT * FROM service_categories WHERE id = ?', [id])!), 201);
  }),
);

adminRouter.put(
  '/categories/:id',
  validate(idParam, 'params'),
  validate(categorySchema.partial().omit({ code: true })),
  handler(async (req, res) => {
    const id = req.valid!.params.id as number;
    const cur = getDb().get('SELECT * FROM service_categories WHERE id = ?', [id]);
    if (!cur) throw notFound('Category');
    const c = req.valid!.body as Partial<z.infer<typeof categorySchema>>;
    getDb().run(
      `UPDATE service_categories SET name = ?, description = ?, icon = ?, color = ?, dispatch_mode = ?, fulfilled_by = ?, needs_destination = ?, capabilities_json = ?, sort_order = ?, active = ? WHERE id = ?`,
      [c.name ?? cur.name, c.description ?? cur.description, c.icon ?? cur.icon, c.color ?? cur.color, c.dispatchMode ?? cur.dispatch_mode, c.fulfilledBy ?? cur.fulfilled_by,
        c.needsDestination ?? !!cur.needs_destination, c.capabilities ? JSON.stringify(c.capabilities) : cur.capabilities_json, c.sortOrder ?? cur.sort_order, c.active ?? !!cur.active, id],
    );
    audit(req.user!.id, 'CATEGORY_UPDATED', 'service_category', id, { fields: Object.keys(c) });
    ok(res, mapCategory(getDb().get('SELECT * FROM service_categories WHERE id = ?', [id])!));
  }),
);

// Traffic simulation control ----------------------------------------------------------------------

adminRouter.get('/traffic', handler(async (_req, res) => ok(res, trafficStatus())));

adminRouter.post(
  '/traffic',
  validate(
    z.object({
      preset: z.enum(['FREE_FLOW', 'LIGHT', 'MODERATE', 'PEAK', 'TIME_OF_DAY']),
      label: cleanText(100).optional(),
      seed: z.coerce.number().int().min(0).max(1e9).optional(),
      hotspots: z.array(z.object({ lat, lng, radiusM: z.coerce.number().min(50).max(5000), factor: z.coerce.number().min(0.15).max(1), label: cleanText(60).optional() })).max(10).default([]),
    }),
  ),
  handler(async (req, res) => ok(res, createTrafficSnapshot(req.valid!.body, req.user!.id), 201)),
);

adminRouter.get(
  '/audit-logs',
  validate(z.object({ limit: z.coerce.number().int().min(1).max(500).default(100) }), 'query'),
  handler(async (req, res) => {
    const rows = getDb().all(
      `SELECT l.*, u.name AS actor_name FROM audit_logs l LEFT JOIN users u ON u.id = l.actor_user_id ORDER BY l.id DESC LIMIT ?`,
      [req.valid!.query.limit],
    );
    ok(res, rows.map((l) => ({ id: l.id, actor: l.actor_name ?? 'System', action: l.action, entityType: l.entity_type, entityId: l.entity_id, details: parseJson(l.details_json, {}), createdAt: l.created_at })));
  }),
);
