/**
 * Versioned schema migrations (SQLite).
 * Each entry runs once, in order, inside a transaction; the applied version is stored in `schema_migrations`.
 */
export const MIGRATIONS: { version: number; name: string; sql: string }[] = [
  {
    version: 1,
    name: 'initial schema',
    sql: /* sql */ `
CREATE TABLE users (
  id            INTEGER PRIMARY KEY,
  name          TEXT    NOT NULL,
  email         TEXT    NOT NULL UNIQUE COLLATE NOCASE,
  phone         TEXT,
  password_hash TEXT    NOT NULL,
  role          TEXT    NOT NULL CHECK (role IN ('USER','PROVIDER','ADMIN')),
  status        TEXT    NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','SUSPENDED')),
  created_at    TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at    TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE refresh_tokens (
  id          INTEGER PRIMARY KEY,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash  TEXT    NOT NULL UNIQUE,
  expires_at  TEXT    NOT NULL,
  revoked_at  TEXT,
  created_at  TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_refresh_user ON refresh_tokens(user_id);

CREATE TABLE service_categories (
  id                  INTEGER PRIMARY KEY,
  code                TEXT    NOT NULL UNIQUE,
  name                TEXT    NOT NULL,
  description         TEXT    NOT NULL DEFAULT '',
  icon                TEXT    NOT NULL DEFAULT 'siren',
  color               TEXT    NOT NULL DEFAULT '#dc2626',
  -- UNIT: a vehicle travels to the incident. FACILITY: the user travels to / contacts a facility.
  dispatch_mode       TEXT    NOT NULL CHECK (dispatch_mode IN ('UNIT','FACILITY')),
  -- Which category's units/facilities fulfil this category (e.g. MEDICAL is fulfilled by AMBULANCE units).
  fulfilled_by        TEXT    NOT NULL,
  -- Whether a destination facility (hospital) should be recommended after pickup.
  needs_destination   INTEGER NOT NULL DEFAULT 0 CHECK (needs_destination IN (0,1)),
  capabilities_json   TEXT    NOT NULL DEFAULT '[]',
  sort_order          INTEGER NOT NULL DEFAULT 100,
  active              INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  created_at          TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE provider_organizations (
  id                      INTEGER PRIMARY KEY,
  name                    TEXT    NOT NULL,
  org_type                TEXT    NOT NULL REFERENCES service_categories(code),
  license_number          TEXT,
  description             TEXT    NOT NULL DEFAULT '',
  address                 TEXT    NOT NULL,
  lat                     REAL    NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lng                     REAL    NOT NULL CHECK (lng BETWEEN -180 AND 180),
  phone                   TEXT    NOT NULL,
  email                   TEXT    NOT NULL,
  operating_hours         TEXT    NOT NULL DEFAULT '24x7',
  documents_json          TEXT    NOT NULL DEFAULT '[]',
  owner_user_id           INTEGER NOT NULL REFERENCES users(id),
  verification_status     TEXT    NOT NULL DEFAULT 'PENDING_VERIFICATION'
                          CHECK (verification_status IN ('PENDING_VERIFICATION','VERIFIED','REJECTED','SUSPENDED')),
  verification_note       TEXT,
  verified_at             TEXT,
  verified_by             INTEGER REFERENCES users(id),
  availability_status     TEXT    NOT NULL DEFAULT 'AVAILABLE'
                          CHECK (availability_status IN ('AVAILABLE','BUSY','UNAVAILABLE','OFFLINE')),
  availability_updated_at TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  is_demo                 INTEGER NOT NULL DEFAULT 0 CHECK (is_demo IN (0,1)),
  created_at              TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at              TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_org_status ON provider_organizations(verification_status, org_type);

CREATE TABLE provider_staff (
  id          INTEGER PRIMARY KEY,
  org_id      INTEGER NOT NULL REFERENCES provider_organizations(id) ON DELETE CASCADE,
  user_id     INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  staff_role  TEXT    NOT NULL CHECK (staff_role IN ('OWNER','DISPATCHER','DRIVER','FACILITY_STAFF')),
  created_at  TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_staff_org ON provider_staff(org_id);

CREATE TABLE provider_services (
  id                 INTEGER PRIMARY KEY,
  org_id             INTEGER NOT NULL REFERENCES provider_organizations(id) ON DELETE CASCADE,
  category_id        INTEGER NOT NULL REFERENCES service_categories(id),
  capabilities_json  TEXT    NOT NULL DEFAULT '[]',
  UNIQUE (org_id, category_id)
);

CREATE TABLE service_areas (
  id          INTEGER PRIMARY KEY,
  org_id      INTEGER NOT NULL REFERENCES provider_organizations(id) ON DELETE CASCADE,
  center_lat  REAL    NOT NULL,
  center_lng  REAL    NOT NULL,
  radius_km   REAL    NOT NULL CHECK (radius_km > 0),
  label       TEXT    NOT NULL DEFAULT 'Primary coverage'
);
CREATE INDEX idx_area_org ON service_areas(org_id);

CREATE TABLE facilities (
  id                    INTEGER PRIMARY KEY,
  org_id                INTEGER NOT NULL REFERENCES provider_organizations(id) ON DELETE CASCADE,
  name                  TEXT    NOT NULL,
  facility_type         TEXT    NOT NULL,
  address               TEXT    NOT NULL,
  lat                   REAL    NOT NULL,
  lng                   REAL    NOT NULL,
  phone                 TEXT    NOT NULL,
  has_emergency_dept    INTEGER NOT NULL DEFAULT 0 CHECK (has_emergency_dept IN (0,1)),
  specialties_json      TEXT    NOT NULL DEFAULT '[]',
  -- Provider-declared resources: [{code,label,status: AVAILABLE|LIMITED|UNAVAILABLE|UNKNOWN}]
  resources_json        TEXT    NOT NULL DEFAULT '[]',
  resources_updated_at  TEXT,
  resources_updated_by  INTEGER REFERENCES users(id),
  status                TEXT    NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','DIVERTING','CLOSED')),
  created_at            TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at            TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_facility_org ON facilities(org_id);

CREATE TABLE emergency_units (
  id                   INTEGER PRIMARY KEY,
  org_id               INTEGER NOT NULL REFERENCES provider_organizations(id) ON DELETE CASCADE,
  category_code        TEXT    NOT NULL REFERENCES service_categories(code),
  call_sign            TEXT    NOT NULL,
  unit_type            TEXT    NOT NULL,
  capabilities_json    TEXT    NOT NULL DEFAULT '[]',
  status               TEXT    NOT NULL DEFAULT 'AVAILABLE'
                       CHECK (status IN ('AVAILABLE','DISPATCHED','UNAVAILABLE','OFFLINE')),
  base_lat             REAL    NOT NULL,
  base_lng             REAL    NOT NULL,
  lat                  REAL    NOT NULL,
  lng                  REAL    NOT NULL,
  location_source      TEXT    NOT NULL DEFAULT 'BASE' CHECK (location_source IN ('BASE','GPS','SIMULATED','MANUAL')),
  location_updated_at  TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  driver_user_id       INTEGER REFERENCES users(id),
  updated_at           TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE (org_id, call_sign)
);
CREATE INDEX idx_unit_org ON emergency_units(org_id);
CREATE INDEX idx_unit_category_status ON emergency_units(category_code, status);

CREATE TABLE availability_records (
  id           INTEGER PRIMARY KEY,
  org_id       INTEGER NOT NULL REFERENCES provider_organizations(id) ON DELETE CASCADE,
  unit_id      INTEGER REFERENCES emergency_units(id) ON DELETE CASCADE,
  facility_id  INTEGER REFERENCES facilities(id) ON DELETE CASCADE,
  status       TEXT    NOT NULL,
  note         TEXT,
  recorded_by  INTEGER REFERENCES users(id),
  recorded_at  TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_avail_org ON availability_records(org_id, recorded_at);

CREATE TABLE emergency_requests (
  id                         INTEGER PRIMARY KEY,
  public_code                TEXT    NOT NULL UNIQUE,
  user_id                    INTEGER REFERENCES users(id),
  guest_name                 TEXT,
  guest_phone                TEXT,
  guest_token_hash           TEXT,
  contact_phone              TEXT,
  category_code              TEXT    NOT NULL REFERENCES service_categories(code),
  description                TEXT    NOT NULL DEFAULT '',
  required_capabilities_json TEXT    NOT NULL DEFAULT '[]',
  required_specialty         TEXT,
  lat                        REAL    NOT NULL,
  lng                        REAL    NOT NULL,
  address                    TEXT,
  status                     TEXT    NOT NULL DEFAULT 'CREATED'
                             CHECK (status IN ('CREATED','OFFERED','ACCEPTED','EN_ROUTE','ARRIVED','TRANSPORTING','COMPLETED','CANCELLED','NO_PROVIDER')),
  preferred_target_key       TEXT,
  candidates_json            TEXT    NOT NULL DEFAULT '[]',
  traffic_snapshot_id        INTEGER REFERENCES traffic_snapshots(id),
  cancel_reason              TEXT,
  created_at                 TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at                 TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  accepted_at                TEXT,
  closed_at                  TEXT,
  CHECK (user_id IS NOT NULL OR guest_token_hash IS NOT NULL)
);
CREATE INDEX idx_request_user ON emergency_requests(user_id, created_at);
CREATE INDEX idx_request_status ON emergency_requests(status);

CREATE TABLE request_offers (
  id            INTEGER PRIMARY KEY,
  request_id    INTEGER NOT NULL REFERENCES emergency_requests(id) ON DELETE CASCADE,
  org_id        INTEGER NOT NULL REFERENCES provider_organizations(id),
  unit_id       INTEGER REFERENCES emergency_units(id),
  facility_id   INTEGER REFERENCES facilities(id),
  rank          INTEGER NOT NULL,
  status        TEXT    NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','ACCEPTED','REJECTED','EXPIRED','WITHDRAWN')),
  eta_seconds   REAL,
  distance_m    REAL,
  offered_at    TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  expires_at    TEXT    NOT NULL,
  responded_at  TEXT,
  responded_by  INTEGER REFERENCES users(id),
  reason        TEXT,
  CHECK (unit_id IS NOT NULL OR facility_id IS NOT NULL)
);
-- A request can have at most one live (pending) offer at a time.
CREATE UNIQUE INDEX uq_offer_one_pending ON request_offers(request_id) WHERE status = 'PENDING';
CREATE INDEX idx_offer_org ON request_offers(org_id, status);

CREATE TABLE service_assignments (
  id                       INTEGER PRIMARY KEY,
  request_id               INTEGER NOT NULL UNIQUE REFERENCES emergency_requests(id) ON DELETE CASCADE,
  offer_id                 INTEGER NOT NULL UNIQUE REFERENCES request_offers(id),
  org_id                   INTEGER NOT NULL REFERENCES provider_organizations(id),
  unit_id                  INTEGER REFERENCES emergency_units(id),
  facility_id              INTEGER REFERENCES facilities(id),
  destination_facility_id  INTEGER REFERENCES facilities(id),
  destination_reason       TEXT,
  status                   TEXT    NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','COMPLETED','CANCELLED')),
  accepted_by              INTEGER REFERENCES users(id),
  accepted_at              TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  arrived_at               TEXT,
  completed_at             TEXT
);
-- The same unit can never hold two active assignments.
CREATE UNIQUE INDEX uq_assignment_active_unit ON service_assignments(unit_id) WHERE status = 'ACTIVE' AND unit_id IS NOT NULL;
CREATE INDEX idx_assignment_org ON service_assignments(org_id, status);

CREATE TABLE vehicle_locations (
  id           INTEGER PRIMARY KEY,
  unit_id      INTEGER NOT NULL REFERENCES emergency_units(id) ON DELETE CASCADE,
  request_id   INTEGER REFERENCES emergency_requests(id) ON DELETE SET NULL,
  lat          REAL    NOT NULL,
  lng          REAL    NOT NULL,
  heading      REAL,
  speed_mps    REAL,
  accuracy_m   REAL,
  source       TEXT    NOT NULL CHECK (source IN ('GPS','SIMULATED','MANUAL')),
  recorded_at  TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_vehicle_loc_unit ON vehicle_locations(unit_id, recorded_at);

CREATE TABLE road_nodes (
  id      TEXT PRIMARY KEY,
  lat     REAL NOT NULL,
  lng     REAL NOT NULL
);

CREATE TABLE road_edges (
  id             TEXT PRIMARY KEY,
  from_node      TEXT    NOT NULL REFERENCES road_nodes(id),
  to_node        TEXT    NOT NULL REFERENCES road_nodes(id),
  distance_m     REAL    NOT NULL CHECK (distance_m >= 0),
  speed_kmph     REAL    NOT NULL CHECK (speed_kmph > 0),
  oneway         INTEGER NOT NULL DEFAULT 0 CHECK (oneway IN (0,1)),
  road_class     TEXT    NOT NULL,
  name           TEXT    NOT NULL DEFAULT '',
  osm_way_id     INTEGER,
  geometry_json  TEXT    NOT NULL
);
CREATE INDEX idx_edge_from ON road_edges(from_node);

CREATE TABLE road_network_meta (
  key    TEXT PRIMARY KEY,
  value  TEXT NOT NULL
);

CREATE TABLE traffic_snapshots (
  id           INTEGER PRIMARY KEY,
  source       TEXT    NOT NULL CHECK (source IN ('SIMULATED','FREE_FLOW','EXTERNAL')),
  label        TEXT    NOT NULL,
  -- Parameters that deterministically generate per-edge factors (seed, base congestion, hotspots).
  params_json  TEXT    NOT NULL DEFAULT '{}',
  is_active    INTEGER NOT NULL DEFAULT 0 CHECK (is_active IN (0,1)),
  created_by   INTEGER REFERENCES users(id),
  created_at   TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE UNIQUE INDEX uq_traffic_active ON traffic_snapshots(is_active) WHERE is_active = 1;

CREATE TABLE route_calculations (
  id                   INTEGER PRIMARY KEY,
  request_id           INTEGER REFERENCES emergency_requests(id) ON DELETE CASCADE,
  purpose              TEXT    NOT NULL,
  metric               TEXT    NOT NULL CHECK (metric IN ('time','distance')),
  from_lat REAL NOT NULL, from_lng REAL NOT NULL, to_lat REAL NOT NULL, to_lng REAL NOT NULL,
  from_node            TEXT,
  to_node              TEXT,
  found                INTEGER NOT NULL CHECK (found IN (0,1)),
  distance_m           REAL,
  duration_s           REAL,
  node_count           INTEGER,
  settled_count        INTEGER,
  compute_ms           REAL,
  geometry_json        TEXT,
  traffic_snapshot_id  INTEGER REFERENCES traffic_snapshots(id),
  trigger              TEXT    NOT NULL DEFAULT 'INITIAL',
  created_at           TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_route_request ON route_calculations(request_id, created_at);

CREATE TABLE notifications (
  id          INTEGER PRIMARY KEY,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  request_id  INTEGER REFERENCES emergency_requests(id) ON DELETE CASCADE,
  type        TEXT    NOT NULL,
  title       TEXT    NOT NULL,
  body        TEXT    NOT NULL DEFAULT '',
  read_at     TEXT,
  created_at  TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_notification_user ON notifications(user_id, created_at);

CREATE TABLE audit_logs (
  id             INTEGER PRIMARY KEY,
  actor_user_id  INTEGER REFERENCES users(id),
  action         TEXT    NOT NULL,
  entity_type    TEXT    NOT NULL,
  entity_id      TEXT,
  details_json   TEXT    NOT NULL DEFAULT '{}',
  created_at     TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_audit_created ON audit_logs(created_at);
`,
  },
];
