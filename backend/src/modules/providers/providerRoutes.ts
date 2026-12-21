import { Router } from 'express';
import { z } from 'zod';
import { getDb, nowIso, parseJson } from '../../db/database';
import { requireAuth, requireStaff } from '../../middleware/auth';
import { authLimiter } from '../../middleware/rateLimit';
import { cleanText, codeList, lat, lng, phone, validate } from '../../middleware/validate';
import { audit } from '../../services/audit';
import { realtime } from '../../sockets/realtime';
import { badRequest, handler, ok } from '../../utils/http';
import { createUser, loadAuthUser } from '../auth/authService';
import { passwordSchema, startSession } from '../auth/authRoutes';
import { getOfferView } from '../requests/requestService';

export const providerRouter = Router();

const registerSchema = z.object({
  organization: z.object({
    name: cleanText(120).pipe(z.string().min(3)),
    orgType: z.string().trim().toUpperCase(),
    licenseNumber: cleanText(60).optional().nullable(),
    description: cleanText(1000).default(''),
    address: cleanText(250).pipe(z.string().min(5)),
    lat,
    lng,
    phone,
    email: z.email(),
    operatingHours: cleanText(80).default('24x7'),
    coverageRadiusKm: z.coerce.number().min(0.5).max(200).default(10),
    services: z.array(z.object({ categoryCode: z.string().trim().toUpperCase(), capabilities: codeList.default([]) })).min(1).max(10),
    documents: z.array(z.object({ name: cleanText(120), reference: cleanText(300) })).max(10).default([]),
  }),
  owner: z.object({
    name: cleanText(80).pipe(z.string().min(2)),
    email: z.email(),
    phone: phone,
    password: passwordSchema,
  }),
});

/** Independent organisation registration. New organisations always start as PENDING_VERIFICATION. */
providerRouter.post(
  '/register',
  authLimiter,
  validate(registerSchema),
  handler(async (req, res) => {
    const { organization: o, owner } = req.valid!.body as z.infer<typeof registerSchema>;
    const db = getDb();
    const orgCategory = db.get('SELECT code FROM service_categories WHERE code = ? AND active = 1', [o.orgType]);
    if (!orgCategory) throw badRequest(`Unknown organisation type ${o.orgType}`);
    const categoryIds = o.services.map((s) => {
      const c = db.get('SELECT id FROM service_categories WHERE code = ? AND active = 1', [s.categoryCode]);
      if (!c) throw badRequest(`Unknown service category ${s.categoryCode}`);
      return { id: c.id as number, capabilities: s.capabilities };
    });

    const userId = await createUser({ name: owner.name, email: owner.email, phone: owner.phone, password: owner.password, role: 'PROVIDER' });
    let orgId: number;
    try {
      orgId = db.tx(() => {
      const id = db.run(
        `INSERT INTO provider_organizations (name, org_type, license_number, description, address, lat, lng, phone, email, operating_hours, documents_json, owner_user_id, availability_status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'OFFLINE')`,
        [o.name, o.orgType, o.licenseNumber ?? null, o.description, o.address, o.lat, o.lng, o.phone, o.email, o.operatingHours, JSON.stringify(o.documents), userId],
      ).lastInsertRowid;
      db.run(`INSERT INTO provider_staff (org_id, user_id, staff_role) VALUES (?, ?, 'OWNER')`, [id, userId]);
      for (const c of categoryIds) db.run('INSERT INTO provider_services (org_id, category_id, capabilities_json) VALUES (?, ?, ?)', [id, c.id, JSON.stringify(c.capabilities)]);
      db.run('INSERT INTO service_areas (org_id, center_lat, center_lng, radius_km) VALUES (?, ?, ?, ?)', [id, o.lat, o.lng, o.coverageRadiusKm]);
      return id;
      });
    } catch (err) {
      // Do not leave an orphan owner account behind if the organisation could not be created.
      db.run('DELETE FROM users WHERE id = ?', [userId]);
      throw err;
    }
    audit(userId, 'PROVIDER_REGISTERED', 'organization', orgId, { name: o.name, orgType: o.orgType });
    realtime.toAdmins('admin:activity', { type: 'PROVIDER_REGISTERED', orgId, name: o.name, at: nowIso() });
    ok(res, { organizationId: orgId, verificationStatus: 'PENDING_VERIFICATION', ...startSession(res, loadAuthUser(userId)!) }, 201);
  }),
);

// Everything below requires a provider staff account ------------------------------------------------
providerRouter.use(requireAuth, requireStaff());

export function orgView(orgId: number) {
  const db = getDb();
  const o = db.get('SELECT * FROM provider_organizations WHERE id = ?', [orgId])!;
  return {
    id: o.id,
    name: o.name,
    orgType: o.org_type,
    licenseNumber: o.license_number,
    description: o.description,
    address: o.address,
    lat: o.lat,
    lng: o.lng,
    phone: o.phone,
    email: o.email,
    operatingHours: o.operating_hours,
    documents: parseJson(o.documents_json, []),
    verificationStatus: o.verification_status,
    verificationNote: o.verification_note,
    verifiedAt: o.verified_at,
    availability: o.availability_status,
    availabilityUpdatedAt: o.availability_updated_at,
    isDemo: !!o.is_demo,
    createdAt: o.created_at,
    services: db
      .all(`SELECT c.code, c.name, ps.capabilities_json FROM provider_services ps JOIN service_categories c ON c.id = ps.category_id WHERE ps.org_id = ?`, [orgId])
      .map((s) => ({ code: s.code, name: s.name, capabilities: parseJson(s.capabilities_json, []) })),
    serviceAreas: db.all('SELECT id, center_lat, center_lng, radius_km, label FROM service_areas WHERE org_id = ?', [orgId]).map((a) => ({ id: a.id, lat: a.center_lat, lng: a.center_lng, radiusKm: a.radius_km, label: a.label })),
  };
}

providerRouter.get(
  '/dashboard',
  handler(async (req, res) => {
    const db = getDb();
    const orgId = req.user!.staff!.orgId;
    const pendingOffers = db.all(`SELECT id FROM request_offers WHERE org_id = ? AND status = 'PENDING' ORDER BY id`, [orgId]).map((o) => getOfferView(o.id));
    const active = db.all(
      `SELECT a.id AS assignment_id, a.request_id, a.unit_id, a.facility_id, r.public_code, r.status, r.category_code, r.description, r.lat, r.lng, r.address, r.created_at,
              u.call_sign
         FROM service_assignments a JOIN emergency_requests r ON r.id = a.request_id LEFT JOIN emergency_units u ON u.id = a.unit_id
        WHERE a.org_id = ? AND a.status = 'ACTIVE' ORDER BY a.id DESC`,
      [orgId],
    );
    const stats = db.get(
      `SELECT
         (SELECT COUNT(*) FROM request_offers WHERE org_id = @org) AS offers_total,
         (SELECT COUNT(*) FROM request_offers WHERE org_id = @org AND status = 'ACCEPTED') AS offers_accepted,
         (SELECT COUNT(*) FROM request_offers WHERE org_id = @org AND status IN ('REJECTED','EXPIRED')) AS offers_missed,
         (SELECT COUNT(*) FROM service_assignments WHERE org_id = @org AND status = 'COMPLETED') AS completed,
         (SELECT COUNT(*) FROM emergency_units WHERE org_id = @org) AS units,
         (SELECT COUNT(*) FROM emergency_units WHERE org_id = @org AND status = 'AVAILABLE') AS units_available,
         (SELECT COUNT(*) FROM facilities WHERE org_id = @org) AS facilities`,
      { org: orgId },
    );
    ok(res, {
      organization: orgView(orgId),
      me: req.user,
      pendingOffers,
      activeAssignments: active.map((a) => ({
        assignmentId: a.assignment_id, requestId: a.request_id, publicCode: a.public_code, status: a.status, category: a.category_code,
        description: a.description, location: { lat: a.lat, lng: a.lng, address: a.address }, createdAt: a.created_at,
        unit: a.unit_id ? { id: a.unit_id, callSign: a.call_sign } : null, facilityId: a.facility_id,
      })),
      stats,
    });
  }),
);

const profileSchema = z.object({
  name: cleanText(120).pipe(z.string().min(3)).optional(),
  description: cleanText(1000).optional(),
  address: cleanText(250).optional(),
  lat: lat.optional(),
  lng: lng.optional(),
  phone: phone.optional(),
  email: z.email().optional(),
  operatingHours: cleanText(80).optional(),
});

providerRouter.put(
  '/profile',
  requireStaff('OWNER'),
  validate(profileSchema),
  handler(async (req, res) => {
    const b = req.valid!.body as z.infer<typeof profileSchema>;
    const orgId = req.user!.staff!.orgId;
    const cur = getDb().get('SELECT * FROM provider_organizations WHERE id = ?', [orgId])!;
    getDb().run(
      `UPDATE provider_organizations SET name = ?, description = ?, address = ?, lat = ?, lng = ?, phone = ?, email = ?, operating_hours = ?, updated_at = ? WHERE id = ?`,
      [b.name ?? cur.name, b.description ?? cur.description, b.address ?? cur.address, b.lat ?? cur.lat, b.lng ?? cur.lng, b.phone ?? cur.phone, b.email ?? cur.email, b.operatingHours ?? cur.operating_hours, nowIso(), orgId],
    );
    audit(req.user!.id, 'PROVIDER_PROFILE_UPDATED', 'organization', orgId, b);
    ok(res, orgView(orgId));
  }),
);

const availabilitySchema = z.object({ status: z.enum(['AVAILABLE', 'BUSY', 'UNAVAILABLE', 'OFFLINE']), note: cleanText(200).optional().nullable() });

providerRouter.put(
  '/availability',
  requireStaff('OWNER', 'DISPATCHER', 'FACILITY_STAFF'),
  validate(availabilitySchema),
  handler(async (req, res) => {
    const { status, note } = req.valid!.body as z.infer<typeof availabilitySchema>;
    const orgId = req.user!.staff!.orgId;
    const ts = nowIso();
    getDb().run('UPDATE provider_organizations SET availability_status = ?, availability_updated_at = ?, updated_at = ? WHERE id = ?', [status, ts, ts, orgId]);
    getDb().run('INSERT INTO availability_records (org_id, status, note, recorded_by) VALUES (?, ?, ?, ?)', [orgId, status, note ?? null, req.user!.id]);
    audit(req.user!.id, 'AVAILABILITY_CHANGED', 'organization', orgId, { status });
    realtime.toOrg(orgId, 'org:updated', { availability: status, availabilityUpdatedAt: ts });
    realtime.toAdmins('admin:activity', { type: 'AVAILABILITY_CHANGED', orgId, status, at: ts });
    ok(res, orgView(orgId));
  }),
);

providerRouter.get(
  '/requests',
  handler(async (req, res) => {
    const orgId = req.user!.staff!.orgId;
    const rows = getDb().all(
      `SELECT o.id AS offer_id, o.status AS offer_status, o.rank, o.offered_at, o.responded_at, o.reason, o.eta_seconds,
              r.id AS request_id, r.public_code, r.status, r.category_code, r.created_at, r.closed_at,
              -- precise location only for requests this provider accepted
              CASE WHEN o.status = 'ACCEPTED' THEN r.address END AS address,
              u.call_sign, a.status AS assignment_status, a.completed_at
         FROM request_offers o JOIN emergency_requests r ON r.id = o.request_id
         LEFT JOIN emergency_units u ON u.id = o.unit_id
         LEFT JOIN service_assignments a ON a.offer_id = o.id
        WHERE o.org_id = ? ORDER BY o.id DESC LIMIT 200`,
      [orgId],
    );
    ok(res, rows.map((r) => ({
      offerId: r.offer_id, offerStatus: r.offer_status, rank: r.rank, offeredAt: r.offered_at, respondedAt: r.responded_at, reason: r.reason,
      etaSeconds: r.eta_seconds, requestId: r.request_id, publicCode: r.public_code, requestStatus: r.status, category: r.category_code,
      createdAt: r.created_at, closedAt: r.closed_at, address: r.address, unitCallSign: r.call_sign, assignmentStatus: r.assignment_status, completedAt: r.completed_at,
    })));
  }),
);

// Staff management ------------------------------------------------------------------------------

providerRouter.get(
  '/staff',
  handler(async (req, res) => {
    const rows = getDb().all(
      `SELECT ps.id, ps.staff_role, ps.created_at, u.id AS user_id, u.name, u.email, u.phone, u.status,
              (SELECT call_sign FROM emergency_units WHERE driver_user_id = u.id LIMIT 1) AS unit
         FROM provider_staff ps JOIN users u ON u.id = ps.user_id WHERE ps.org_id = ? ORDER BY ps.id`,
      [req.user!.staff!.orgId],
    );
    ok(res, rows.map((r) => ({ id: r.id, userId: r.user_id, name: r.name, email: r.email, phone: r.phone, staffRole: r.staff_role, status: r.status, unit: r.unit, createdAt: r.created_at })));
  }),
);

const staffSchema = z.object({
  name: cleanText(80).pipe(z.string().min(2)),
  email: z.email(),
  phone: phone.optional().nullable(),
  password: passwordSchema,
  staffRole: z.enum(['DISPATCHER', 'DRIVER', 'FACILITY_STAFF']),
});

providerRouter.post(
  '/staff',
  requireStaff('OWNER'),
  validate(staffSchema),
  handler(async (req, res) => {
    const b = req.valid!.body as z.infer<typeof staffSchema>;
    const orgId = req.user!.staff!.orgId;
    const userId = await createUser({ name: b.name, email: b.email, phone: b.phone, password: b.password, role: 'PROVIDER' });
    getDb().run('INSERT INTO provider_staff (org_id, user_id, staff_role) VALUES (?, ?, ?)', [orgId, userId, b.staffRole]);
    audit(req.user!.id, 'STAFF_CREATED', 'user', userId, { orgId, staffRole: b.staffRole });
    ok(res, { userId, staffRole: b.staffRole }, 201);
  }),
);

const areaSchema = z.object({ areas: z.array(z.object({ lat, lng, radiusKm: z.coerce.number().min(0.5).max(200), label: cleanText(60).default('Coverage') })).min(1).max(5) });

providerRouter.put(
  '/service-areas',
  requireStaff('OWNER'),
  validate(areaSchema),
  handler(async (req, res) => {
    const { areas } = req.valid!.body as z.infer<typeof areaSchema>;
    const orgId = req.user!.staff!.orgId;
    const db = getDb();
    db.tx(() => {
      db.run('DELETE FROM service_areas WHERE org_id = ?', [orgId]);
      for (const a of areas) db.run('INSERT INTO service_areas (org_id, center_lat, center_lng, radius_km, label) VALUES (?, ?, ?, ?, ?)', [orgId, a.lat, a.lng, a.radiusKm, a.label]);
    });
    audit(req.user!.id, 'SERVICE_AREAS_UPDATED', 'organization', orgId, { count: areas.length });
    ok(res, orgView(orgId));
  }),
);
