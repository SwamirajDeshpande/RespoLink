import { Router } from 'express';
import { z } from 'zod';
import { config } from '../../config';
import { getDb, nowIso, parseJson, type Row } from '../../db/database';
import { requireAuth, requireStaff, requireVerifiedOrg } from '../../middleware/auth';
import { cleanText, codeList, idParam, lat, lng, validate } from '../../middleware/validate';
import { audit } from '../../services/audit';
import { realtime } from '../../sockets/realtime';
import { badRequest, conflict, forbidden, handler, notFound, ok } from '../../utils/http';
import type { AuthUser } from '../auth/authService';
import { handleLocation, isSimulating, startSimulation, stopSimulation } from '../tracking/trackingService';

export const unitRouter = Router();
unitRouter.use(requireAuth, requireStaff());

export function unitView(u: Row) {
  const assignment = getDb().get(
    `SELECT a.id, a.request_id, r.public_code, r.status FROM service_assignments a JOIN emergency_requests r ON r.id = a.request_id WHERE a.unit_id = ? AND a.status = 'ACTIVE'`,
    [u.id],
  );
  return {
    id: u.id,
    orgId: u.org_id,
    categoryCode: u.category_code,
    callSign: u.call_sign,
    unitType: u.unit_type,
    capabilities: parseJson<string[]>(u.capabilities_json, []),
    status: u.status,
    base: { lat: u.base_lat, lng: u.base_lng },
    lat: u.lat,
    lng: u.lng,
    locationSource: u.location_source,
    locationUpdatedAt: u.location_updated_at,
    driverUserId: u.driver_user_id,
    updatedAt: u.updated_at,
    simulating: isSimulating(u.id),
    activeAssignment: assignment ? { id: assignment.id, requestId: assignment.request_id, publicCode: assignment.public_code, status: assignment.status } : null,
  };
}

/** Load a unit and check the caller may operate it (owner/dispatcher of the org, or its assigned driver). */
function operableUnit(id: number, user: AuthUser): Row {
  const u = getDb().get('SELECT * FROM emergency_units WHERE id = ?', [id]);
  if (!u) throw notFound('Unit');
  if (u.org_id !== user.staff!.orgId) throw forbidden('This unit belongs to another organisation');
  const role = user.staff!.staffRole;
  if (role === 'DRIVER' && u.driver_user_id !== user.id) throw forbidden('Drivers can only operate their own unit');
  if (role === 'FACILITY_STAFF') throw forbidden('Facility staff cannot operate vehicles');
  return u;
}

unitRouter.get(
  '/',
  handler(async (req, res) => {
    const staff = req.user!.staff!;
    const rows =
      staff.staffRole === 'DRIVER'
        ? getDb().all('SELECT * FROM emergency_units WHERE org_id = ? AND driver_user_id = ?', [staff.orgId, req.user!.id])
        : getDb().all('SELECT * FROM emergency_units WHERE org_id = ? ORDER BY call_sign', [staff.orgId]);
    ok(res, rows.map(unitView));
  }),
);

const unitSchema = z.object({
  callSign: cleanText(30).pipe(z.string().min(2)),
  categoryCode: z.string().trim().toUpperCase(),
  unitType: cleanText(60),
  capabilities: codeList.default([]),
  baseLat: lat,
  baseLng: lng,
  driverUserId: z.coerce.number().int().positive().optional().nullable(),
});

unitRouter.post(
  '/',
  requireStaff('OWNER', 'DISPATCHER'),
  validate(unitSchema),
  handler(async (req, res) => {
    const b = req.valid!.body as z.infer<typeof unitSchema>;
    const db = getDb();
    const orgId = req.user!.staff!.orgId;
    const cat = db.get(`SELECT c.code FROM service_categories c JOIN provider_services ps ON ps.category_id = c.id WHERE ps.org_id = ? AND c.code = ? AND c.dispatch_mode = 'UNIT'`, [orgId, b.categoryCode]);
    if (!cat) throw badRequest('Your organisation is not registered for this vehicle-based service category');
    if (b.driverUserId && !db.get(`SELECT 1 FROM provider_staff WHERE org_id = ? AND user_id = ? AND staff_role = 'DRIVER'`, [orgId, b.driverUserId])) {
      throw badRequest('Driver must be a DRIVER staff member of your organisation');
    }
    if (db.get('SELECT 1 FROM emergency_units WHERE org_id = ? AND call_sign = ?', [orgId, b.callSign])) throw conflict('A unit with this call sign already exists');
    const id = db.run(
      `INSERT INTO emergency_units (org_id, category_code, call_sign, unit_type, capabilities_json, base_lat, base_lng, lat, lng, driver_user_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [orgId, b.categoryCode, b.callSign, b.unitType, JSON.stringify(b.capabilities), b.baseLat, b.baseLng, b.baseLat, b.baseLng, b.driverUserId ?? null],
    ).lastInsertRowid;
    audit(req.user!.id, 'UNIT_CREATED', 'unit', id, { orgId, callSign: b.callSign });
    const view = unitView(db.get('SELECT * FROM emergency_units WHERE id = ?', [id])!);
    realtime.toOrg(orgId, 'unit:updated', view);
    ok(res, view, 201);
  }),
);

unitRouter.put(
  '/:id',
  requireStaff('OWNER', 'DISPATCHER'),
  validate(idParam, 'params'),
  validate(unitSchema.partial()),
  handler(async (req, res) => {
    const id = req.valid!.params.id as number;
    const u = operableUnit(id, req.user!);
    const b = req.valid!.body as Partial<z.infer<typeof unitSchema>>;
    getDb().run(
      `UPDATE emergency_units SET call_sign = ?, unit_type = ?, capabilities_json = ?, base_lat = ?, base_lng = ?, driver_user_id = ?, updated_at = ? WHERE id = ?`,
      [b.callSign ?? u.call_sign, b.unitType ?? u.unit_type, b.capabilities ? JSON.stringify(b.capabilities) : u.capabilities_json, b.baseLat ?? u.base_lat, b.baseLng ?? u.base_lng, b.driverUserId === undefined ? u.driver_user_id : b.driverUserId, nowIso(), id],
    );
    audit(req.user!.id, 'UNIT_UPDATED', 'unit', id, { fields: Object.keys(b) });
    const view = unitView(getDb().get('SELECT * FROM emergency_units WHERE id = ?', [id])!);
    realtime.toOrg(u.org_id, 'unit:updated', view);
    ok(res, view);
  }),
);

const locationSchema = z.object({
  lat,
  lng,
  heading: z.coerce.number().min(0).max(360).optional().nullable(),
  speedMps: z.coerce.number().min(0).max(100).optional().nullable(),
  accuracyM: z.coerce.number().min(0).max(100000).optional().nullable(),
  source: z.enum(['GPS', 'MANUAL']).default('GPS'),
});

/** Location feed from a provider device. The browser only sends this after the driver explicitly starts sharing. */
unitRouter.put(
  '/:id/location',
  validate(idParam, 'params'),
  validate(locationSchema),
  handler(async (req, res) => {
    const id = req.valid!.params.id as number;
    operableUnit(id, req.user!);
    const b = req.valid!.body as z.infer<typeof locationSchema>;
    if (b.source === 'GPS' && isSimulating(id)) stopSimulation(id); // real GPS takes over from simulation
    const tracking = handleLocation(id, { lat: b.lat, lng: b.lng }, b.source, { heading: b.heading, speedMps: b.speedMps, accuracyM: b.accuracyM });
    ok(res, { tracking, accepted: true });
  }),
);

const statusSchema = z.object({ status: z.enum(['AVAILABLE', 'UNAVAILABLE', 'OFFLINE']) });

unitRouter.put(
  '/:id/status',
  validate(idParam, 'params'),
  validate(statusSchema),
  handler(async (req, res) => {
    const id = req.valid!.params.id as number;
    const u = operableUnit(id, req.user!);
    const { status } = req.valid!.body as z.infer<typeof statusSchema>;
    if (getDb().get(`SELECT 1 FROM service_assignments WHERE unit_id = ? AND status = 'ACTIVE'`, [id])) {
      throw conflict('This unit is on an active assignment. Complete or hand over the assignment first.');
    }
    getDb().run('UPDATE emergency_units SET status = ?, updated_at = ? WHERE id = ?', [status, nowIso(), id]);
    getDb().run('INSERT INTO availability_records (org_id, unit_id, status, recorded_by) VALUES (?, ?, ?, ?)', [u.org_id, id, status, req.user!.id]);
    audit(req.user!.id, 'UNIT_STATUS_CHANGED', 'unit', id, { status });
    const view = unitView(getDb().get('SELECT * FROM emergency_units WHERE id = ?', [id])!);
    realtime.toOrg(u.org_id, 'unit:updated', view);
    ok(res, view);
  }),
);

const simulateSchema = z.object({ action: z.enum(['start', 'stop']), speedup: z.coerce.number().min(0.5).max(30).optional() });

/** Demo mode only: drive the unit along its Dijkstra route on the server. */
unitRouter.post(
  '/:id/simulate',
  requireVerifiedOrg,
  validate(idParam, 'params'),
  validate(simulateSchema),
  handler(async (req, res) => {
    const id = req.valid!.params.id as number;
    operableUnit(id, req.user!);
    const { action, speedup } = req.valid!.body as z.infer<typeof simulateSchema>;
    if (action === 'start') startSimulation(id, speedup ?? config.mode.simulationSpeedup);
    else stopSimulation(id);
    audit(req.user!.id, action === 'start' ? 'SIMULATION_STARTED' : 'SIMULATION_STOPPED', 'unit', id, { speedup });
    ok(res, unitView(getDb().get('SELECT * FROM emergency_units WHERE id = ?', [id])!));
  }),
);

/** Demo convenience: put an idle unit back at its base so demonstrations are repeatable. */
unitRouter.post(
  '/:id/return-to-base',
  validate(idParam, 'params'),
  handler(async (req, res) => {
    const id = req.valid!.params.id as number;
    const u = operableUnit(id, req.user!);
    if (getDb().get(`SELECT 1 FROM service_assignments WHERE unit_id = ? AND status = 'ACTIVE'`, [id])) throw conflict('Unit is on an active assignment');
    handleLocation(id, { lat: u.base_lat, lng: u.base_lng }, 'MANUAL');
    const view = unitView(getDb().get('SELECT * FROM emergency_units WHERE id = ?', [id])!);
    realtime.toOrg(u.org_id, 'unit:updated', view);
    ok(res, view);
  }),
);
