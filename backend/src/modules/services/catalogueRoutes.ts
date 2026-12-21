/**
 * Public service catalogue. Every query here filters on verification_status = 'VERIFIED' in SQL,
 * so unverified/pending/suspended organisations are never exposed, whatever the frontend does.
 */
import { Router } from 'express';
import { z } from 'zod';
import { getDb, parseJson } from '../../db/database';
import { codeList, idParam, lat, lng, validate } from '../../middleware/validate';
import { handler, notFound, ok } from '../../utils/http';
import { mapCategory, matchProviders, serialiseMatch } from '../matching/matchingService';

export const catalogueRouter = Router();

catalogueRouter.get(
  '/categories',
  handler(async (_req, res) => {
    const rows = getDb().all('SELECT * FROM service_categories WHERE active = 1 ORDER BY sort_order, name');
    ok(res, rows.map(mapCategory));
  }),
);

function orgSummary(o: Record<string, unknown>) {
  return {
    id: o.id,
    name: o.name,
    orgType: o.org_type,
    description: o.description,
    address: o.address,
    lat: o.lat,
    lng: o.lng,
    phone: o.phone,
    operatingHours: o.operating_hours,
    verified: o.verification_status === 'VERIFIED',
    availability: o.availability_status,
    availabilityUpdatedAt: o.availability_updated_at,
    isDemo: !!o.is_demo,
  };
}

const providersQuery = z.object({ category: z.string().trim().toUpperCase().optional() });

catalogueRouter.get(
  '/providers',
  validate(providersQuery, 'query'),
  handler(async (req, res) => {
    const { category } = req.valid!.query as z.infer<typeof providersQuery>;
    const rows = category
      ? getDb().all(
          `SELECT DISTINCT o.* FROM provider_organizations o
             JOIN provider_services ps ON ps.org_id = o.id JOIN service_categories c ON c.id = ps.category_id
            WHERE o.verification_status = 'VERIFIED' AND (c.code = ? OR c.code = (SELECT fulfilled_by FROM service_categories WHERE code = ?))
            ORDER BY o.name`,
          [category, category],
        )
      : getDb().all(`SELECT * FROM provider_organizations WHERE verification_status = 'VERIFIED' ORDER BY name`);
    ok(res, rows.map(orgSummary));
  }),
);

catalogueRouter.get(
  '/providers/:id',
  validate(idParam, 'params'),
  handler(async (req, res) => {
    const db = getDb();
    const id = req.valid!.params.id as number;
    const o = db.get(`SELECT * FROM provider_organizations WHERE id = ? AND verification_status = 'VERIFIED'`, [id]);
    if (!o) throw notFound('Provider');
    const services = db.all(
      `SELECT c.code, c.name, ps.capabilities_json FROM provider_services ps JOIN service_categories c ON c.id = ps.category_id WHERE ps.org_id = ?`,
      [id],
    );
    const facilities = db.all('SELECT * FROM facilities WHERE org_id = ?', [id]);
    const units = db.all('SELECT id, call_sign, unit_type, capabilities_json, status, location_updated_at FROM emergency_units WHERE org_id = ?', [id]);
    const areas = db.all('SELECT center_lat, center_lng, radius_km, label FROM service_areas WHERE org_id = ?', [id]);
    ok(res, {
      ...orgSummary(o),
      email: o.email,
      services: services.map((s) => ({ code: s.code, name: s.name, capabilities: parseJson(s.capabilities_json, []) })),
      facilities: facilities.map((f) => ({
        id: f.id, name: f.name, facilityType: f.facility_type, address: f.address, lat: f.lat, lng: f.lng, phone: f.phone, status: f.status,
        hasEmergencyDept: !!f.has_emergency_dept, specialties: parseJson(f.specialties_json, []), resources: parseJson(f.resources_json, []),
        resourcesUpdatedAt: f.resources_updated_at,
      })),
      units: units.map((u) => ({ id: u.id, callSign: u.call_sign, unitType: u.unit_type, capabilities: parseJson(u.capabilities_json, []), status: u.status, updatedAt: u.location_updated_at })),
      serviceAreas: areas.map((a) => ({ lat: a.center_lat, lng: a.center_lng, radiusKm: a.radius_km, label: a.label })),
    });
  }),
);

const nearbyQuery = z.object({
  lat,
  lng,
  category: z.string().trim().toUpperCase(),
  capabilities: z
    .string()
    .optional()
    .transform((s) => (s ? s.split(',').map((x) => x.trim().toUpperCase()).filter(Boolean) : []))
    .pipe(codeList),
  specialty: z.string().trim().toUpperCase().optional(),
});

/** Ranked, routed providers for a category at a location (the core "find help" query). */
catalogueRouter.get(
  '/nearby',
  validate(nearbyQuery, 'query'),
  handler(async (req, res) => {
    const q = req.valid!.query as z.infer<typeof nearbyQuery>;
    const result = matchProviders({ categoryCode: q.category, location: { lat: q.lat, lng: q.lng }, capabilities: q.capabilities, specialty: q.specialty });
    ok(res, { category: result.category, location: { lat: q.lat, lng: q.lng }, ...serialiseMatch(result) });
  }),
);

/** Everything the public map shows: verified facilities, bases and on-duty vehicles (no request data). */
catalogueRouter.get(
  '/map-layer',
  handler(async (_req, res) => {
    const db = getDb();
    const facilities = db.all(
      `SELECT f.id, f.name, f.facility_type, f.lat, f.lng, f.phone, f.status, f.has_emergency_dept, f.org_id, o.org_type, o.name AS org_name, o.is_demo, o.availability_status
         FROM facilities f JOIN provider_organizations o ON o.id = f.org_id WHERE o.verification_status = 'VERIFIED'`,
    );
    const units = db.all(
      `SELECT u.id, u.call_sign, u.unit_type, u.category_code, u.status, u.lat, u.lng, u.location_source, u.location_updated_at, o.name AS org_name, o.is_demo
         FROM emergency_units u JOIN provider_organizations o ON o.id = u.org_id
        WHERE o.verification_status = 'VERIFIED' AND u.status != 'OFFLINE'`,
    );
    ok(res, {
      facilities: facilities.map((f) => ({
        id: f.id, name: f.name, facilityType: f.facility_type, category: f.org_type, lat: f.lat, lng: f.lng, phone: f.phone, status: f.status,
        hasEmergencyDept: !!f.has_emergency_dept, orgId: f.org_id, orgName: f.org_name, isDemo: !!f.is_demo, availability: f.availability_status,
      })),
      units: units.map((u) => ({
        id: u.id, callSign: u.call_sign, unitType: u.unit_type, category: u.category_code, status: u.status, lat: u.lat, lng: u.lng,
        locationSource: u.location_source, updatedAt: u.location_updated_at, orgName: u.org_name, isDemo: !!u.is_demo,
      })),
    });
  }),
);
