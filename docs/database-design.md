# ResponLink: Database Design

ResponLink stores everything in one **SQLite** database, accessed through Node's built-in `node:sqlite` (`DatabaseSync`). The schema is defined as versioned migrations in [schema.ts](../backend/src/db/schema.ts) and applied by [database.ts](../backend/src/db/database.ts). Demo data is created by [seed.ts](../backend/src/db/seed.ts).

Related: [architecture.md](architecture.md) · [api-documentation.md](api-documentation.md)

---

## 1. Conventions

| Convention | Detail |
|---|---|
| File | `DATABASE_PATH`, default `backend/data/responlink.sqlite` ([config.ts](../backend/src/config.ts)) |
| Pragmas | `foreign_keys = ON` always. File databases also use `journal_mode = WAL` and `synchronous = NORMAL`. |
| Keys | `INTEGER PRIMARY KEY` (rowid alias), except the road tables, which use OSM-derived `TEXT` ids. |
| Timestamps | `TEXT` in ISO-8601 UTC with milliseconds. The default is `strftime('%Y-%m-%dT%H:%M:%fZ','now')`, and the application writes `new Date().toISOString()`. Because the format is fixed, timestamps compare correctly as strings (used, for example, for `expires_at < now`). |
| Booleans | `INTEGER` with `CHECK (x IN (0,1))`. The data-access layer converts JS booleans to 0/1. |
| Enumerations | `TEXT` with `CHECK (… IN (…))` |
| Lists / documents | `*_json` columns holding JSON text (capabilities, specialties, resources, geometry, parameters), parsed with `parseJson()` and a safe fallback |
| Coordinates | WGS84 degrees, `REAL` |

The spec's 19 required entities ([project_requirement.md §9](../project_requirement.md)) all exist. There are also three supporting tables: `refresh_tokens`, `road_network_meta` and `schema_migrations`.

---

## 2. Entity-relationship diagram

```mermaid
erDiagram
  users ||--o{ refresh_tokens : "has"
  users ||--o| provider_staff : "is staff (max 1 org)"
  users ||--o{ provider_organizations : "owns (owner_user_id)"
  users ||--o{ emergency_requests : "creates (null for guests)"
  users ||--o{ notifications : "receives"
  users ||--o{ audit_logs : "acts"

  service_categories ||--o{ provider_services : "offered as"
  service_categories ||--o{ provider_organizations : "org_type (code)"
  service_categories ||--o{ emergency_units : "category_code"
  service_categories ||--o{ emergency_requests : "category_code"

  provider_organizations ||--o{ provider_staff : "employs"
  provider_organizations ||--o{ provider_services : "provides"
  provider_organizations ||--o{ service_areas : "covers"
  provider_organizations ||--o{ facilities : "operates"
  provider_organizations ||--o{ emergency_units : "operates"
  provider_organizations ||--o{ availability_records : "history"
  provider_organizations ||--o{ request_offers : "is offered"
  provider_organizations ||--o{ service_assignments : "is assigned"

  emergency_units ||--o{ vehicle_locations : "reports"
  emergency_units ||--o{ request_offers : "candidate unit"
  emergency_units ||--o{ availability_records : "status history"
  facilities ||--o{ request_offers : "candidate facility"
  facilities ||--o{ availability_records : "status history"

  emergency_requests ||--o{ request_offers : "offered to (one PENDING max)"
  emergency_requests ||--o| service_assignments : "assigned (max 1)"
  request_offers ||--o| service_assignments : "accepted as"
  emergency_units ||--o{ service_assignments : "serves (one ACTIVE max)"
  facilities ||--o{ service_assignments : "facility / destination"
  emergency_requests ||--o{ route_calculations : "routes"
  emergency_requests ||--o{ vehicle_locations : "during"
  emergency_requests ||--o{ notifications : "about"

  traffic_snapshots ||--o{ route_calculations : "weights used"
  traffic_snapshots ||--o{ emergency_requests : "at creation"

  road_nodes ||--o{ road_edges : "from_node / to_node"

  users {
    INTEGER id PK
    TEXT email UK
    TEXT role
    TEXT status
  }
  provider_organizations {
    INTEGER id PK
    TEXT org_type FK
    INTEGER owner_user_id FK
    TEXT verification_status
    TEXT availability_status
    INTEGER is_demo
  }
  emergency_requests {
    INTEGER id PK
    TEXT public_code UK
    INTEGER user_id FK
    TEXT guest_token_hash
    TEXT status
  }
  request_offers {
    INTEGER id PK
    INTEGER request_id FK
    INTEGER org_id FK
    TEXT status
    TEXT expires_at
  }
  service_assignments {
    INTEGER id PK
    INTEGER request_id FK
    INTEGER offer_id FK
    INTEGER unit_id FK
    TEXT status
  }
```

---

## 3. Tables

### 3.1 Identity and access

#### `users`
All accounts: members of the public, provider staff and administrators.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| id | INTEGER | PK | |
| name | TEXT | NOT NULL | |
| email | TEXT | NOT NULL, UNIQUE, `COLLATE NOCASE` | Stored lower-cased. Case-insensitive uniqueness. |
| phone | TEXT | | |
| password_hash | TEXT | NOT NULL | bcrypt |
| role | TEXT | NOT NULL, CHECK `USER`/`PROVIDER`/`ADMIN` | |
| status | TEXT | NOT NULL, default `ACTIVE`, CHECK `ACTIVE`/`SUSPENDED` | Checked on every authenticated request |
| created_at, updated_at | TEXT | NOT NULL, default now | |

#### `refresh_tokens`
Rotating refresh tokens. Only the SHA-256 hash of each token is stored.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| id | INTEGER | PK | |
| user_id | INTEGER | NOT NULL, FK → users ON DELETE CASCADE | |
| token_hash | TEXT | NOT NULL, UNIQUE | `sha256(token)` |
| expires_at | TEXT | NOT NULL | now + `REFRESH_TOKEN_TTL_DAYS` |
| revoked_at | TEXT | | Set on rotation, logout, password change or suspension |
| created_at | TEXT | NOT NULL, default now | |

Index: `idx_refresh_user (user_id)`.

### 3.2 Service catalogue and providers

#### `service_categories`
The emergency service types shown to users. They are configurable by admins.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| id | INTEGER | PK | |
| code | TEXT | NOT NULL, UNIQUE | e.g. `MEDICAL`, `FIRE`. Referenced by code from other tables. |
| name, description | TEXT | NOT NULL (description default `''`) | |
| icon, color | TEXT | NOT NULL, defaults `siren`, `#dc2626` | UI hints |
| dispatch_mode | TEXT | NOT NULL, CHECK `UNIT`/`FACILITY` | `UNIT`: a vehicle travels to the incident. `FACILITY`: the person travels to or contacts a facility. |
| fulfilled_by | TEXT | NOT NULL | Which category's units or facilities fulfil this one (e.g. `MEDICAL` → `AMBULANCE`) |
| needs_destination | INTEGER | NOT NULL, default 0, boolean | Recommend a destination hospital after pickup. Enables `TRANSPORTING`. |
| capabilities_json | TEXT | NOT NULL, default `[]` | `[{code,label}]` that users can require |
| sort_order | INTEGER | NOT NULL, default 100 | |
| active | INTEGER | NOT NULL, default 1, boolean | Inactive categories are hidden and rejected |
| created_at | TEXT | NOT NULL, default now | |

#### `provider_organizations`
Independently registered organisations (ambulance operators, hospitals, fire, police, roadside, blood banks).

| Column | Type | Constraints | Notes |
|---|---|---|---|
| id | INTEGER | PK | |
| name | TEXT | NOT NULL | |
| org_type | TEXT | NOT NULL, FK → service_categories(code) | |
| license_number | TEXT | | |
| description | TEXT | NOT NULL, default `''` | |
| address | TEXT | NOT NULL | |
| lat / lng | REAL | NOT NULL, CHECK −90..90 / −180..180 | |
| phone, email | TEXT | NOT NULL | Public contact details |
| operating_hours | TEXT | NOT NULL, default `24x7` | |
| documents_json | TEXT | NOT NULL, default `[]` | `[{name, reference}]` (references only; no files are uploaded) |
| owner_user_id | INTEGER | NOT NULL, FK → users | |
| verification_status | TEXT | NOT NULL, default `PENDING_VERIFICATION`, CHECK `PENDING_VERIFICATION`/`VERIFIED`/`REJECTED`/`SUSPENDED` | Only `VERIFIED` orgs are ever shown or matched |
| verification_note | TEXT | | Admin note |
| verified_at | TEXT | | |
| verified_by | INTEGER | FK → users | |
| availability_status | TEXT | NOT NULL, default `AVAILABLE`, CHECK `AVAILABLE`/`BUSY`/`UNAVAILABLE`/`OFFLINE` | Provider-controlled. Registration starts `OFFLINE`. Verification sets `AVAILABLE`, and reject/suspend sets `OFFLINE`. |
| availability_updated_at | TEXT | NOT NULL, default now | Shown to users as freshness |
| is_demo | INTEGER | NOT NULL, default 0, boolean | **1 for all seeded fictional organisations** |
| created_at, updated_at | TEXT | NOT NULL, default now | |

Index: `idx_org_status (verification_status, org_type)`.

#### `provider_staff`
Links a user to **one** organisation with a staff role.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| id | INTEGER | PK | |
| org_id | INTEGER | NOT NULL, FK → provider_organizations ON DELETE CASCADE | |
| user_id | INTEGER | NOT NULL, **UNIQUE**, FK → users ON DELETE CASCADE | A user belongs to at most one org |
| staff_role | TEXT | NOT NULL, CHECK `OWNER`/`DISPATCHER`/`DRIVER`/`FACILITY_STAFF` | |
| created_at | TEXT | NOT NULL, default now | |

Index: `idx_staff_org (org_id)`.

#### `provider_services`
Which service categories an organisation offers, with org-level capabilities.

| Column | Type | Constraints |
|---|---|---|
| id | INTEGER | PK |
| org_id | INTEGER | NOT NULL, FK → provider_organizations ON DELETE CASCADE |
| category_id | INTEGER | NOT NULL, FK → service_categories(id) |
| capabilities_json | TEXT | NOT NULL, default `[]` |
| | | **UNIQUE (org_id, category_id)** |

#### `service_areas`
Circular coverage areas. A candidate is excluded when the incident falls outside all of its organisation's areas.

| Column | Type | Constraints |
|---|---|---|
| id | INTEGER | PK |
| org_id | INTEGER | NOT NULL, FK → provider_organizations ON DELETE CASCADE |
| center_lat, center_lng | REAL | NOT NULL |
| radius_km | REAL | NOT NULL, CHECK > 0 (the API allows 0.5–200) |
| label | TEXT | NOT NULL, default `Primary coverage` |

Index: `idx_area_org (org_id)`.

#### `facilities`
Fixed sites: hospitals, blood banks, fire stations, police posts.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| id | INTEGER | PK | |
| org_id | INTEGER | NOT NULL, FK → provider_organizations ON DELETE CASCADE | |
| name, facility_type, address, phone | TEXT | NOT NULL | |
| lat, lng | REAL | NOT NULL | |
| has_emergency_dept | INTEGER | NOT NULL, default 0, boolean | Required for hospital matching |
| specialties_json | TEXT | NOT NULL, default `[]` | e.g. `["EMERGENCY","TRAUMA"]` |
| resources_json | TEXT | NOT NULL, default `[]` | Provider-declared `[{code,label,status}]`, status `AVAILABLE`/`LIMITED`/`UNAVAILABLE`/`UNKNOWN` |
| resources_updated_at | TEXT | | Shown to users with the resources |
| resources_updated_by | INTEGER | FK → users | |
| status | TEXT | NOT NULL, default `OPEN`, CHECK `OPEN`/`DIVERTING`/`CLOSED` | Only `OPEN` facilities receive offers |
| created_at, updated_at | TEXT | NOT NULL, default now | |

Index: `idx_facility_org (org_id)`.

#### `emergency_units`
Vehicles (ambulances, fire engines, patrol cars, tow trucks).

| Column | Type | Constraints | Notes |
|---|---|---|---|
| id | INTEGER | PK | |
| org_id | INTEGER | NOT NULL, FK → provider_organizations ON DELETE CASCADE | |
| category_code | TEXT | NOT NULL, FK → service_categories(code) | Must be a `UNIT` category the org offers (checked by the API) |
| call_sign | TEXT | NOT NULL | **UNIQUE (org_id, call_sign)** |
| unit_type | TEXT | NOT NULL | |
| capabilities_json | TEXT | NOT NULL, default `[]` | e.g. `["BLS","ALS"]` |
| status | TEXT | NOT NULL, default `AVAILABLE`, CHECK `AVAILABLE`/`DISPATCHED`/`UNAVAILABLE`/`OFFLINE` | `DISPATCHED` is set only by acceptance |
| base_lat, base_lng | REAL | NOT NULL | Home base |
| lat, lng | REAL | NOT NULL | Latest position |
| location_source | TEXT | NOT NULL, default `BASE`, CHECK `BASE`/`GPS`/`SIMULATED`/`MANUAL` | Labelled in the UI |
| location_updated_at | TEXT | NOT NULL, default now | |
| driver_user_id | INTEGER | FK → users | A `DRIVER` staff member of the same org |
| updated_at | TEXT | NOT NULL, default now | |

Indexes: `idx_unit_org (org_id)`, `idx_unit_category_status (category_code, status)`.

#### `availability_records`
Append-only history of availability and status changes for organisations, units and facilities.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| id | INTEGER | PK | |
| org_id | INTEGER | NOT NULL, FK → provider_organizations ON DELETE CASCADE | |
| unit_id | INTEGER | FK → emergency_units ON DELETE CASCADE | Set for unit status changes |
| facility_id | INTEGER | FK → facilities ON DELETE CASCADE | Set for facility status or resource changes |
| status | TEXT | NOT NULL | Org/unit/facility status, or `RESOURCES_UPDATED` |
| note | TEXT | | For resource updates, the JSON of the new resources |
| recorded_by | INTEGER | FK → users | |
| recorded_at | TEXT | NOT NULL, default now | |

Index: `idx_avail_org (org_id, recorded_at)`.

### 3.3 Requests and dispatch

#### `emergency_requests`
One help request, from a signed-in user or a guest.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| id | INTEGER | PK | |
| public_code | TEXT | NOT NULL, UNIQUE | `RL-` + 6 characters from an unambiguous alphabet |
| user_id | INTEGER | FK → users | NULL for guests |
| guest_name, guest_phone | TEXT | | Guests only |
| guest_token_hash | TEXT | | `sha256(guestToken)`. The raw token is returned once on creation. |
| contact_phone | TEXT | | Given phone, else the user's phone, else the guest's phone |
| category_code | TEXT | NOT NULL, FK → service_categories(code) | |
| description | TEXT | NOT NULL, default `''` | |
| required_capabilities_json | TEXT | NOT NULL, default `[]` | |
| required_specialty | TEXT | | e.g. `CARDIOLOGY` |
| lat, lng | REAL | NOT NULL | **Precise incident location** (see §6) |
| address | TEXT | | |
| status | TEXT | NOT NULL, default `CREATED`, CHECK `CREATED`/`OFFERED`/`ACCEPTED`/`EN_ROUTE`/`ARRIVED`/`TRANSPORTING`/`COMPLETED`/`CANCELLED`/`NO_PROVIDER` | |
| preferred_target_key | TEXT | | `unit:{id}` or `facility:{id}` chosen by the user |
| candidates_json | TEXT | NOT NULL, default `[]` | Ranked shortlist frozen at creation (max `MAX_OFFER_ROUNDS`): `[{key,kind,id,orgId,name,etaSeconds,distanceM}]` |
| traffic_snapshot_id | INTEGER | FK → traffic_snapshots | Traffic state used for ranking |
| cancel_reason | TEXT | | |
| created_at, updated_at | TEXT | NOT NULL, default now | |
| accepted_at, closed_at | TEXT | | `closed_at` is set for COMPLETED, CANCELLED and NO_PROVIDER |
| | | **CHECK (user_id IS NOT NULL OR guest_token_hash IS NOT NULL)** | Every request has an owner |

Indexes: `idx_request_user (user_id, created_at)`, `idx_request_status (status)`.

#### `request_offers`
Each time a request is offered to one candidate. Offers are sequential.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| id | INTEGER | PK | |
| request_id | INTEGER | NOT NULL, FK → emergency_requests ON DELETE CASCADE | |
| org_id | INTEGER | NOT NULL, FK → provider_organizations | |
| unit_id | INTEGER | FK → emergency_units | |
| facility_id | INTEGER | FK → facilities | |
| rank | INTEGER | NOT NULL | 1 = first option tried |
| status | TEXT | NOT NULL, default `PENDING`, CHECK `PENDING`/`ACCEPTED`/`REJECTED`/`EXPIRED`/`WITHDRAWN` | `WITHDRAWN`: requester cancelled, or the org was suspended or rejected |
| eta_seconds, distance_m | REAL | | Dijkstra values at offer time |
| offered_at | TEXT | NOT NULL, default now | |
| expires_at | TEXT | NOT NULL | now + `OFFER_TIMEOUT_SECONDS`. Persisted so timers survive restarts. |
| responded_at, responded_by, reason | | `responded_by` FK → users | |
| | | **CHECK (unit_id IS NOT NULL OR facility_id IS NOT NULL)** | |

Indexes:
* **`uq_offer_one_pending` UNIQUE (request_id) WHERE status = 'PENDING'**: a request can have **at most one live offer** at a time.
* `idx_offer_org (org_id, status)`.

#### `service_assignments`
The accepted offer: who is serving the request. Rows are kept after completion for history.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| id | INTEGER | PK | |
| request_id | INTEGER | NOT NULL, **UNIQUE**, FK → emergency_requests ON DELETE CASCADE | **One assignment per request, ever** |
| offer_id | INTEGER | NOT NULL, **UNIQUE**, FK → request_offers | One assignment per offer |
| org_id | INTEGER | NOT NULL, FK → provider_organizations | |
| unit_id | INTEGER | FK → emergency_units | |
| facility_id | INTEGER | FK → facilities | Facility-mode assignment |
| destination_facility_id | INTEGER | FK → facilities | Recommended hospital for transport |
| destination_reason | TEXT | | Explanation of the hospital choice |
| status | TEXT | NOT NULL, default `ACTIVE`, CHECK `ACTIVE`/`COMPLETED`/`CANCELLED` | |
| accepted_by | INTEGER | FK → users | |
| accepted_at | TEXT | NOT NULL, default now | |
| arrived_at, completed_at | TEXT | | |

Indexes:
* **`uq_assignment_active_unit` UNIQUE (unit_id) WHERE status = 'ACTIVE' AND unit_id IS NOT NULL**: the same **unit can never hold two active assignments**. This meets the spec requirement "prevent duplicate active assignments of the same unit".
* `idx_assignment_org (org_id, status)`.

##### How double acceptance is prevented

| Layer | Mechanism |
|---|---|
| Transaction | `acceptOffer()` runs inside `db.tx()`, which opens `BEGIN IMMEDIATE` and takes the write lock up front. It checks that the offer is PENDING and not past `expires_at`, the request is `OFFERED`, and the unit is `AVAILABLE`. |
| Conditional update | `UPDATE request_offers SET status='ACCEPTED' … WHERE id=? AND status='PENDING'` must change exactly one row, otherwise `409`. |
| `uq_offer_one_pending` | Only one org is ever being asked, so two different orgs cannot hold acceptable offers for the same request at once. |
| `service_assignments.request_id` UNIQUE | A second assignment for the same request cannot be inserted. |
| `service_assignments.offer_id` UNIQUE | One offer cannot produce two assignments. |
| `uq_assignment_active_unit` | A unit cannot be committed to two incidents. A UNIQUE violation is mapped to `409 CONFLICT`. |

#### `vehicle_locations`
Append-only location history of units (GPS, simulator, manual).

| Column | Type | Constraints | Notes |
|---|---|---|---|
| id | INTEGER | PK | |
| unit_id | INTEGER | NOT NULL, FK → emergency_units ON DELETE CASCADE | |
| request_id | INTEGER | FK → emergency_requests ON DELETE SET NULL | Set while the unit is tracking a request |
| lat, lng | REAL | NOT NULL | |
| heading, speed_mps, accuracy_m | REAL | | |
| source | TEXT | NOT NULL, CHECK `GPS`/`SIMULATED`/`MANUAL` | |
| recorded_at | TEXT | NOT NULL, default now | |

Index: `idx_vehicle_loc_unit (unit_id, recorded_at)`.

### 3.4 Road network, traffic and routing

#### `road_nodes`
| Column | Type | Constraints |
|---|---|---|
| id | TEXT | PK (OSM-derived node id) |
| lat, lng | REAL | NOT NULL |

#### `road_edges`
| Column | Type | Constraints | Notes |
|---|---|---|---|
| id | TEXT | PK | |
| from_node, to_node | TEXT | NOT NULL, FK → road_nodes | |
| distance_m | REAL | NOT NULL, CHECK ≥ 0 | |
| speed_kmph | REAL | NOT NULL, CHECK > 0 | Free-flow speed |
| oneway | INTEGER | NOT NULL, default 0, boolean | Two-way edges become two directed arcs |
| road_class | TEXT | NOT NULL | OSM highway class, used by the traffic model |
| name | TEXT | NOT NULL, default `''` | |
| osm_way_id | INTEGER | | |
| geometry_json | TEXT | NOT NULL | `[[lat,lng],…]` for drawing the real road shape |

Index: `idx_edge_from (from_node)`.

The road tables are filled **once** from `ROAD_NETWORK_FILE` (default `data/road-network/pune-vit.json`, an OpenStreetMap extract centred roughly on VIT Pune, Bibwewadi, ODbL) when `road_nodes` is empty. They are then loaded into an in-memory adjacency list ([routingEngine.ts](../backend/src/services/routingEngine.ts)).

#### `road_network_meta`
Key/value metadata about the imported network (`name`, `source`, `license`, `attribution`, `osmTimestamp`, `bbox`, …). The `key` column is the TEXT PK and `value` is TEXT NOT NULL.

#### `traffic_snapshots`
| Column | Type | Constraints | Notes |
|---|---|---|---|
| id | INTEGER | PK | |
| source | TEXT | NOT NULL, CHECK `SIMULATED`/`FREE_FLOW`/`EXTERNAL` | |
| label | TEXT | NOT NULL | |
| params_json | TEXT | NOT NULL, default `{}` | `{preset, seed, jitter, hotspots}`. Per-edge factors are regenerated deterministically from these. |
| is_active | INTEGER | NOT NULL, default 0, boolean | |
| created_by | INTEGER | FK → users | |
| created_at | TEXT | NOT NULL, default now | |

Index: **`uq_traffic_active` UNIQUE (is_active) WHERE is_active = 1**, so exactly one snapshot can be active.

#### `route_calculations`
Every Dijkstra result that matters (tracking legs, hospital plans, ad-hoc routes), for reproducibility and analytics.

| Column | Type | Constraints | Notes |
|---|---|---|---|
| id | INTEGER | PK | |
| request_id | INTEGER | FK → emergency_requests ON DELETE CASCADE | NULL for ad-hoc routes |
| purpose | TEXT | NOT NULL | `UNIT_TO_INCIDENT`, `INCIDENT_TO_DESTINATION`, `INCIDENT_TO_HOSPITAL_PLAN`, `USER_TO_FACILITY`, `AD_HOC` |
| metric | TEXT | NOT NULL, CHECK `time`/`distance` | |
| from_lat, from_lng, to_lat, to_lng | REAL | NOT NULL | |
| from_node, to_node | TEXT | | Snapped graph nodes |
| found | INTEGER | NOT NULL, boolean | |
| distance_m, duration_s | REAL | | |
| node_count, settled_count | INTEGER | | Graph size and nodes settled by Dijkstra |
| compute_ms | REAL | | |
| geometry_json | TEXT | | NULL when no route was found |
| traffic_snapshot_id | INTEGER | FK → traffic_snapshots | |
| trigger | TEXT | NOT NULL, default `INITIAL` | `ACCEPTED`, `DEVIATION`, `TRAFFIC_UPDATE`, `TRANSPORT_STARTED`, `SERVER_RESTART`, `API` |
| created_at | TEXT | NOT NULL, default now | |

Index: `idx_route_request (request_id, created_at)`.

### 3.5 Notifications and audit

#### `notifications`
| Column | Type | Constraints | Notes |
|---|---|---|---|
| id | INTEGER | PK | |
| user_id | INTEGER | NOT NULL, FK → users ON DELETE CASCADE | |
| request_id | INTEGER | FK → emergency_requests ON DELETE CASCADE | |
| type | TEXT | NOT NULL | e.g. `NEW_OFFER`, `ACCEPTED`, `STATUS_ARRIVED`, `NO_PROVIDER`, `CANCELLED`, `DESTINATION_REACHED`, `ORG_VERIFIED` |
| title | TEXT | NOT NULL | |
| body | TEXT | NOT NULL, default `''` | |
| read_at | TEXT | | |
| created_at | TEXT | NOT NULL, default now | |

Index: `idx_notification_user (user_id, created_at)`.

#### `audit_logs`
Append-only trail of administrative, provider and request actions. **The request timeline shown in the UI is read from this table** (`entity_type = 'request'`, message in `details_json.message`).

| Column | Type | Constraints | Notes |
|---|---|---|---|
| id | INTEGER | PK | |
| actor_user_id | INTEGER | FK → users | NULL = system (timers, automatic transitions) |
| action | TEXT | NOT NULL | e.g. `REQUEST_CREATED`, `OFFER_SENT`, `OFFER_EXPIRED`, `REQUEST_ACCEPTED`, `STATUS_EN_ROUTE`, `PROVIDER_VERIFIED`, `TRAFFIC_SNAPSHOT_CREATED` |
| entity_type | TEXT | NOT NULL | `request`, `organization`, `unit`, `facility`, `user`, `service_category`, `traffic_snapshot`, `system` |
| entity_id | TEXT | | |
| details_json | TEXT | NOT NULL, default `{}` | |
| created_at | TEXT | NOT NULL, default now | |

Index: `idx_audit_created (created_at)`.

#### `schema_migrations`
Created by the migration runner: `version INTEGER PK`, `name TEXT NOT NULL`, `applied_at TEXT NOT NULL default now`.

---

## 4. Migrations and data access

[database.ts](../backend/src/db/database.ts) wraps `DatabaseSync`:

* **`migrate()`** creates `schema_migrations` if needed and reads the applied versions. It then runs each entry of `MIGRATIONS` ([schema.ts](../backend/src/db/schema.ts)) that is not yet applied, in order, **inside a transaction** together with the `INSERT INTO schema_migrations`. A failed migration therefore leaves no partial schema. There is currently one migration (`version 1, 'initial schema'`). Later schema changes are added as new entries and are never edits to old ones.
* **`getDb()`** is a lazy singleton: it opens `DATABASE_PATH`, creating the directory if needed, and migrates. Tests replace it with `setDb()` (in-memory database).
* **`tx(fn)`** opens `BEGIN IMMEDIATE` at depth 0 and `SAVEPOINT sp_n` when nested, then commits/releases on success or rolls back on error. Services can call each other inside transactions safely.
* `get` / `all` / `run` use a cache of prepared statements. Parameters may be positional or named (`@org`). `undefined` becomes `NULL` and booleans become 0/1.
* **Reset:** `npm run db:seed` (in `backend/`) deletes the database file (and `-wal`/`-shm`), migrates, imports the road network and seeds demo data.

---

## 5. Seed data

[seed.ts](../backend/src/db/seed.ts) runs automatically on the first start in `APP_MODE=demo` (when `users` is empty), or through `npm run db:seed`. **Every organisation, facility, unit and account is fictional.** Organisation names start with "Demo", e-mail addresses use the `.demo` domain, person names carry "(demo)", and every organisation row has **`is_demo = 1`**. Positions are given as fractions of the road network's bounding box and snapped to real road nodes, so the same seed works for any imported city. Addresses read "Near <road> (demo location, fictional organisation)". With the default `pune-vit` network, several units and facilities are clustered around the VIT Pune (Bibwewadi) campus so that a demo at the college has nearby responders.

In total the seed creates 14 organisations (13 VERIFIED, 1 pending), 23 units (11 ambulances, 4 fire, 4 police, 4 roadside), 11 facilities (5 hospitals, 2 fire stations, 2 police posts, 2 blood banks) and 20 user accounts.

### Service categories (7)

| code | Mode | Fulfilled by | Destination hospital |
|---|---|---|---|
| MEDICAL | UNIT | AMBULANCE | yes |
| AMBULANCE | UNIT | AMBULANCE | yes |
| FIRE | UNIT | FIRE | no |
| POLICE | UNIT | POLICE | no |
| ROADSIDE | UNIT | ROADSIDE | no |
| HOSPITAL | FACILITY | HOSPITAL | no |
| BLOOD_BANK | FACILITY | BLOOD_BANK | no |

### Organisations (14)

| Organisation | Type | Status | Radius | Units | Facilities |
|---|---|---|---|---|---|
| Demo LifeLine Ambulance Services | AMBULANCE (+MEDICAL) | VERIFIED | 15 km | AMB-101 (ALS, driver assigned), AMB-102 (BLS), AMB-103 (critical care), AMB-104 (ALS), AMB-105 (BLS) | |
| Demo CityCare Ambulance Network | AMBULANCE (+MEDICAL) | VERIFIED | **4 km** (demonstrates coverage filtering) | CC-201, CC-202 (**UNAVAILABLE**) | |
| Demo Rapid Response Ambulance | AMBULANCE (+MEDICAL) | VERIFIED | 10 km | RR-301 (ALS), RR-302 (BLS), RR-303 (critical care), RR-304 (BLS) | |
| Demo Riverside Multispeciality Hospital | HOSPITAL | VERIFIED | 20 km | | Main Campus (ER, trauma, cardiology, neurology, orthopaedics) |
| Demo Sunrise Children & Maternity Hospital | HOSPITAL | VERIFIED | 20 km | | Paediatrics, maternity |
| Demo Northgate Trauma & Burns Centre | HOSPITAL | VERIFIED | 20 km | | Trauma, burns, orthopaedics |
| Demo Lakeview Medical Centre | HOSPITAL | VERIFIED | 20 km | | General hospital (ER, cardiology, orthopaedics, paediatrics) |
| Demo Hillside Hospital & Trauma Unit | HOSPITAL | VERIFIED | 20 km | | Multispeciality (ER, trauma, neurology, maternity) |
| Demo Metro Fire & Rescue Service | FIRE | VERIFIED | 20 km | FIRE-1, FIRE-2, FIRE-3, FIRE-4 | Fire Station — Central, Fire Station — South |
| Demo Public Safety Patrol | POLICE | VERIFIED | 20 km | PATROL-1, PATROL-2, PATROL-3, PATROL-4 | Public Safety Post — East, Public Safety Post — South |
| Demo QuickTow Roadside Assistance | ROADSIDE | VERIFIED | 20 km | TOW-1, RSA-2, TOW-3, RSA-4 | |
| Demo Community Blood Bank | BLOOD_BANK | **PENDING_VERIFICATION** (use it to demo verification) | 20 km | | Blood bank (O+, O−, B+, AB− stock levels) |
| Demo LifeStream Blood Centre | BLOOD_BANK | VERIFIED | 20 km | | Blood bank (O+, O−, A+, B− stock levels) |

Each organisation also gets an OWNER staff row, one service area, an initial availability record, a placeholder document reference, and its `provider_services`. The seed also creates one active traffic snapshot, `Simulated moderate traffic (seed)` with `{preset: 'MODERATE', seed: 42, jitter: 0.2, hotspots: []}`, and a `DEMO_DATA_SEEDED` audit entry.

### Demo accounts

Passwords come from `DEMO_PASSWORDS` in [seed.ts](../backend/src/db/seed.ts): **admin `Admin@1234`**, **users `User@1234`**, **all provider staff `Provider@1234`**.

| E-mail | Password | Role | Organisation / staff role |
|---|---|---|---|
| admin@responlink.demo | Admin@1234 | ADMIN | |
| user@responlink.demo | User@1234 | USER | Priya Sharma (demo user) |
| user2@responlink.demo | User@1234 | USER | Rahul Verma (demo user) |
| ambulance@responlink.demo | Provider@1234 | PROVIDER | LifeLine Ambulance, OWNER |
| dispatch@responlink.demo | Provider@1234 | PROVIDER | LifeLine Ambulance, DISPATCHER |
| driver@responlink.demo | Provider@1234 | PROVIDER | LifeLine Ambulance, DRIVER (unit AMB-101) |
| citycare@responlink.demo | Provider@1234 | PROVIDER | CityCare Ambulance, OWNER |
| rapid@responlink.demo | Provider@1234 | PROVIDER | Rapid Response Ambulance, OWNER |
| hospital@responlink.demo | Provider@1234 | PROVIDER | Riverside Hospital, OWNER |
| erdesk@responlink.demo | Provider@1234 | PROVIDER | Riverside Hospital, FACILITY_STAFF |
| sunrise@responlink.demo | Provider@1234 | PROVIDER | Sunrise Hospital, OWNER |
| northgate@responlink.demo | Provider@1234 | PROVIDER | Northgate Trauma Centre, OWNER |
| lakeview@responlink.demo | Provider@1234 | PROVIDER | Lakeview Medical Centre, OWNER |
| hillside@responlink.demo | Provider@1234 | PROVIDER | Hillside Hospital & Trauma Unit, OWNER |
| fire@responlink.demo | Provider@1234 | PROVIDER | Metro Fire & Rescue, OWNER |
| police@responlink.demo | Provider@1234 | PROVIDER | Public Safety Patrol, OWNER |
| roadside@responlink.demo | Provider@1234 | PROVIDER | QuickTow Roadside, OWNER |
| bloodbank@responlink.demo | Provider@1234 | PROVIDER | Community Blood Bank (pending), OWNER |
| lifestream@responlink.demo | Provider@1234 | PROVIDER | LifeStream Blood Centre, OWNER |

---

## 6. Location privacy

The precise **incident location** (`emergency_requests.lat/lng/address`) and the requester's contact details are exposed only as follows (`resolveAccess()` in [requestService.ts](../backend/src/modules/requests/requestService.ts)):

| Who | What they can read | Where |
|---|---|---|
| Requester (account owner, or guest holding the `X-Guest-Token`) | Their own request, including location and full status | `GET /api/requests/:id`, `GET /api/requests` (own list), socket `request:{id}` room |
| Provider organisation **currently being offered** the request (PENDING offer) | Incident location, address, description and route preview, so it can decide. Requester **name only**: phone is hidden until acceptance. | `offer:new` to `org:{id}`, `pendingOffers` in `GET /api/providers/dashboard`, `GET /api/requests/:id` |
| Provider organisation that **accepted** the request | Location, address and the requester's contact phone while the request is `ACCEPTED`/`EN_ROUTE`/`ARRIVED`/`TRANSPORTING`. The organisation keeps read access to the request afterwards (accepted offer). | `GET /api/requests/:id`, `activeAssignments` in the dashboard, `tracking:update`, `address` in `GET /api/providers/requests` (only for its accepted offers) |
| Provider whose offer was **rejected, expired or withdrawn** | Nothing more: access is lost and its sockets are evicted from the request room. Its history shows category and status but `address = null`. | `GET /api/providers/requests` |
| Administrator | All requests with locations | `GET /api/admin/requests`, `GET /api/requests/:id` |
| Anyone else | No request data. The public map (`/api/services/map-layer`) contains no request data. | 403 `FORBIDDEN` |

Further points:

* **Route calculations** contain start and end coordinates. `GET /api/routes/:id` is limited to admins and to parties that pass `resolveAccess()` for the linked request. Ad-hoc routes (no request) are visible to admins only.
* **`vehicle_locations`** history has no API endpoint. Only the latest unit position (`emergency_units.lat/lng`) is served.
* **Unit positions are public by design.** `GET /api/services/map-layer` and `GET /api/services/nearby` return the current position of every non-offline unit of a verified organisation, including dispatched units. This shows where responders are, not who requested help.
* `offer:new` goes to the whole `org:{id}` room, so **every staff member of that organisation** (including drivers) receives the incident location of a pending offer.
* The browser shares the user's location only after an explicit button press. Driver GPS sharing is started and stopped explicitly. Address search is proxied through the server, so the user's IP address is not sent to Nominatim (the query text is).
* Guest tokens and refresh tokens are stored only as SHA-256 hashes. Passwords are stored as bcrypt hashes.
