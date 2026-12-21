import { Router } from 'express';
import { z } from 'zod';
import { getDb, nowIso, parseJson, type Row } from '../../db/database';
import { requireAuth, requireStaff } from '../../middleware/auth';
import { cleanText, codeList, idParam, lat, lng, phone, validate } from '../../middleware/validate';
import { audit } from '../../services/audit';
import { realtime } from '../../sockets/realtime';
import { forbidden, handler, notFound, ok } from '../../utils/http';

export const facilityRouter = Router();
facilityRouter.use(requireAuth, requireStaff());

export function facilityView(f: Row) {
  return {
    id: f.id,
    orgId: f.org_id,
    name: f.name,
    facilityType: f.facility_type,
    address: f.address,
    lat: f.lat,
    lng: f.lng,
    phone: f.phone,
    hasEmergencyDept: !!f.has_emergency_dept,
    specialties: parseJson<string[]>(f.specialties_json, []),
    resources: parseJson(f.resources_json, []),
    resourcesUpdatedAt: f.resources_updated_at,
    status: f.status,
    updatedAt: f.updated_at,
  };
}

const resourceSchema = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9_]{1,40}$/),
  label: cleanText(60),
  status: z.enum(['AVAILABLE', 'LIMITED', 'UNAVAILABLE', 'UNKNOWN']),
});

const facilitySchema = z.object({
  name: cleanText(120).pipe(z.string().min(3)),
  facilityType: cleanText(60),
  address: cleanText(250),
  lat,
  lng,
  phone,
  hasEmergencyDept: z.boolean().default(false),
  specialties: codeList.default([]),
  resources: z.array(resourceSchema).max(30).default([]),
  status: z.enum(['OPEN', 'DIVERTING', 'CLOSED']).default('OPEN'),
});

function ownFacility(id: number, orgId: number): Row {
  const f = getDb().get('SELECT * FROM facilities WHERE id = ?', [id]);
  if (!f) throw notFound('Facility');
  if (f.org_id !== orgId) throw forbidden('This facility belongs to another organisation');
  return f;
}

facilityRouter.get(
  '/',
  handler(async (req, res) => {
    ok(res, getDb().all('SELECT * FROM facilities WHERE org_id = ? ORDER BY id', [req.user!.staff!.orgId]).map(facilityView));
  }),
);

facilityRouter.post(
  '/',
  requireStaff('OWNER'),
  validate(facilitySchema),
  handler(async (req, res) => {
    const b = req.valid!.body as z.infer<typeof facilitySchema>;
    const orgId = req.user!.staff!.orgId;
    const id = getDb().run(
      `INSERT INTO facilities (org_id, name, facility_type, address, lat, lng, phone, has_emergency_dept, specialties_json, resources_json, resources_updated_at, resources_updated_by, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [orgId, b.name, b.facilityType, b.address, b.lat, b.lng, b.phone, b.hasEmergencyDept, JSON.stringify(b.specialties), JSON.stringify(b.resources), b.resources.length ? nowIso() : null, b.resources.length ? req.user!.id : null, b.status],
    ).lastInsertRowid;
    audit(req.user!.id, 'FACILITY_CREATED', 'facility', id, { orgId });
    ok(res, facilityView(getDb().get('SELECT * FROM facilities WHERE id = ?', [id])!), 201);
  }),
);

facilityRouter.put(
  '/:id',
  requireStaff('OWNER', 'FACILITY_STAFF'),
  validate(idParam, 'params'),
  validate(facilitySchema.partial()),
  handler(async (req, res) => {
    const id = req.valid!.params.id as number;
    const orgId = req.user!.staff!.orgId;
    const cur = ownFacility(id, orgId);
    const b = req.valid!.body as Partial<z.infer<typeof facilitySchema>>;
    const ts = nowIso();
    getDb().run(
      `UPDATE facilities SET name = ?, facility_type = ?, address = ?, lat = ?, lng = ?, phone = ?, has_emergency_dept = ?, specialties_json = ?,
              resources_json = ?, resources_updated_at = ?, resources_updated_by = ?, status = ?, updated_at = ? WHERE id = ?`,
      [
        b.name ?? cur.name, b.facilityType ?? cur.facility_type, b.address ?? cur.address, b.lat ?? cur.lat, b.lng ?? cur.lng, b.phone ?? cur.phone,
        b.hasEmergencyDept ?? !!cur.has_emergency_dept, b.specialties ? JSON.stringify(b.specialties) : cur.specialties_json,
        b.resources ? JSON.stringify(b.resources) : cur.resources_json, b.resources ? ts : cur.resources_updated_at, b.resources ? req.user!.id : cur.resources_updated_by,
        b.status ?? cur.status, ts, id,
      ],
    );
    if (b.status && b.status !== cur.status) {
      getDb().run('INSERT INTO availability_records (org_id, facility_id, status, recorded_by) VALUES (?, ?, ?, ?)', [orgId, id, b.status, req.user!.id]);
    }
    audit(req.user!.id, 'FACILITY_UPDATED', 'facility', id, { fields: Object.keys(b) });
    const view = facilityView(getDb().get('SELECT * FROM facilities WHERE id = ?', [id])!);
    realtime.toOrg(orgId, 'facility:updated', view);
    ok(res, view);
  }),
);

/** Facility staff update provider-declared resource availability; the timestamp is always shown to users. */
facilityRouter.put(
  '/:id/resources',
  requireStaff('OWNER', 'FACILITY_STAFF'),
  validate(idParam, 'params'),
  validate(z.object({ resources: z.array(resourceSchema).max(30) })),
  handler(async (req, res) => {
    const id = req.valid!.params.id as number;
    const orgId = req.user!.staff!.orgId;
    ownFacility(id, orgId);
    const { resources } = req.valid!.body as { resources: z.infer<typeof resourceSchema>[] };
    const ts = nowIso();
    getDb().run('UPDATE facilities SET resources_json = ?, resources_updated_at = ?, resources_updated_by = ?, updated_at = ? WHERE id = ?', [JSON.stringify(resources), ts, req.user!.id, ts, id]);
    getDb().run('INSERT INTO availability_records (org_id, facility_id, status, note, recorded_by) VALUES (?, ?, ?, ?, ?)', [orgId, id, 'RESOURCES_UPDATED', JSON.stringify(resources), req.user!.id]);
    audit(req.user!.id, 'FACILITY_RESOURCES_UPDATED', 'facility', id, { count: resources.length });
    const view = facilityView(getDb().get('SELECT * FROM facilities WHERE id = ?', [id])!);
    realtime.toOrg(orgId, 'facility:updated', view);
    ok(res, view);
  }),
);
