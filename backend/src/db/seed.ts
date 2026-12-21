/**
 * Demo seed data.
 *
 * EVERY organisation, facility, vehicle and account below is FICTIONAL and is
 * flagged `is_demo = 1`. Names start with "Demo" so they can never be mistaken
 * for real hospitals or services. Positions are defined as fractions of the
 * loaded road network's bounding box and snapped to real road nodes, so the
 * same demo works for any imported city.
 *
 * Run `npm run db:seed` to wipe and recreate the database.
 */
import fs from 'node:fs';
import { config } from '../config';
import { hashPassword } from '../modules/auth/authService';
import { routingEngine, importRoadNetworkFile } from '../services/routingEngine';
import { Database, setDb } from './database';

export const DEMO_PASSWORDS = { admin: 'Admin@1234', user: 'User@1234', provider: 'Provider@1234' };

const AMBULANCE_CAPS = [
  { code: 'BLS', label: 'Basic life support' },
  { code: 'ALS', label: 'Advanced life support' },
  { code: 'OXYGEN', label: 'Oxygen' },
  { code: 'CARDIAC_MONITOR', label: 'Cardiac monitor / defibrillator' },
  { code: 'VENTILATOR', label: 'Transport ventilator' },
  { code: 'NEONATAL', label: 'Neonatal transport' },
];

export const CATEGORIES = [
  { code: 'MEDICAL', name: 'Medical emergency', description: 'Ambulance response with a suitable hospital destination.', icon: 'heart-pulse', color: '#dc2626', mode: 'UNIT', by: 'AMBULANCE', dest: 1, caps: AMBULANCE_CAPS },
  { code: 'AMBULANCE', name: 'Ambulance', description: 'Emergency or non-emergency medical transport.', icon: 'ambulance', color: '#e11d48', mode: 'UNIT', by: 'AMBULANCE', dest: 1, caps: AMBULANCE_CAPS },
  {
    code: 'FIRE', name: 'Fire & rescue', description: 'Fire, smoke, entrapment and rescue situations.', icon: 'flame', color: '#ea580c', mode: 'UNIT', by: 'FIRE', dest: 0,
    caps: [
      { code: 'WATER_TENDER', label: 'Water tender' },
      { code: 'LADDER', label: 'Aerial ladder' },
      { code: 'RESCUE_TOOLS', label: 'Rescue tools' },
      { code: 'HAZMAT', label: 'Hazardous materials' },
    ],
  },
  {
    code: 'POLICE', name: 'Police & public safety', description: 'Threats to safety, crime in progress, crowd or traffic control.', icon: 'shield', color: '#2563eb', mode: 'UNIT', by: 'POLICE', dest: 0,
    caps: [
      { code: 'PATROL', label: 'Patrol response' },
      { code: 'WOMEN_SAFETY', label: 'Women safety team' },
      { code: 'TRAFFIC_CONTROL', label: 'Traffic control' },
    ],
  },
  {
    code: 'ROADSIDE', name: 'Roadside emergency', description: 'Breakdowns, accidents and vehicle recovery.', icon: 'wrench', color: '#ca8a04', mode: 'UNIT', by: 'ROADSIDE', dest: 0,
    caps: [
      { code: 'TOWING', label: 'Towing' },
      { code: 'ACCIDENT_RECOVERY', label: 'Accident recovery' },
      { code: 'JUMP_START', label: 'Battery jump start' },
      { code: 'TYRE_CHANGE', label: 'Tyre change' },
      { code: 'FUEL_DELIVERY', label: 'Fuel delivery' },
    ],
  },
  {
    code: 'HOSPITAL', name: 'Hospital / emergency facility', description: 'Find the right emergency department and get directions.', icon: 'hospital', color: '#059669', mode: 'FACILITY', by: 'HOSPITAL', dest: 0,
    caps: [
      { code: 'EMERGENCY', label: 'Emergency department' },
      { code: 'TRAUMA', label: 'Trauma care' },
      { code: 'CARDIOLOGY', label: 'Cardiology' },
      { code: 'NEUROLOGY', label: 'Neurology / stroke' },
      { code: 'PEDIATRICS', label: 'Paediatrics' },
      { code: 'MATERNITY', label: 'Maternity' },
      { code: 'BURNS', label: 'Burns unit' },
      { code: 'ORTHOPEDICS', label: 'Orthopaedics' },
    ],
  },
  {
    code: 'BLOOD_BANK', name: 'Blood bank', description: 'Blood and blood components for emergencies.', icon: 'droplet', color: '#be123c', mode: 'FACILITY', by: 'BLOOD_BANK', dest: 0,
    caps: [
      { code: 'WHOLE_BLOOD', label: 'Whole blood' },
      { code: 'PLATELETS', label: 'Platelets' },
      { code: 'PLASMA', label: 'Plasma' },
    ],
  },
] as const;

type Rel = [number, number]; // [x fraction west→east, y fraction south→north]

interface DemoUnit { callSign: string; type: string; caps: string[]; at: Rel; status?: string; driver?: string }
interface DemoFacility { name: string; type: string; at: Rel; emergency: boolean; specialties: string[]; resources: { code: string; label: string; status: string }[]; status?: string }
interface DemoOrg {
  name: string; type: string; email: string; phone: string; at: Rel; status: string; radiusKm: number; description: string; license: string;
  services: { code: string; caps: string[] }[];
  owner: { name: string; email: string };
  staff?: { name: string; email: string; role: string }[];
  units?: DemoUnit[];
  facilities?: DemoFacility[];
}

/**
 * The default road network (data/road-network/pune-vit.json) is a ~12 x 11 km box roughly centred on the
 * VIT Pune (Bibwewadi) campus, which sits at about [0.51, 0.40] in bbox fractions. Several fictional units
 * and facilities are clustered around that point so that live demos at the college have nearby responders.
 * In this box 0.09 in x ~ 1 km east-west and 0.08 in y ~ 1 km north-south.
 */
const ORGS: DemoOrg[] = [
  {
    name: 'Demo LifeLine Ambulance Services', type: 'AMBULANCE', email: 'ops@lifeline.demo', phone: '+91 90000 10001', at: [0.42, 0.55], status: 'VERIFIED', radiusKm: 15,
    description: 'Fictional 24x7 ambulance operator used for demonstration.', license: 'DEMO-AMB-001',
    services: [{ code: 'AMBULANCE', caps: ['BLS', 'ALS', 'OXYGEN', 'CARDIAC_MONITOR', 'VENTILATOR', 'NEONATAL'] }, { code: 'MEDICAL', caps: [] }],
    owner: { name: 'Asha Kulkarni (demo)', email: 'ambulance@responlink.demo' },
    staff: [
      { name: 'Dev Patil (demo dispatcher)', email: 'dispatch@responlink.demo', role: 'DISPATCHER' },
      { name: 'Ravi Shinde (demo driver)', email: 'driver@responlink.demo', role: 'DRIVER' },
    ],
    units: [
      { callSign: 'AMB-101', type: 'Advanced life support ambulance', caps: ['BLS', 'ALS', 'OXYGEN', 'CARDIAC_MONITOR'], at: [0.3, 0.62], driver: 'driver@responlink.demo' },
      { callSign: 'AMB-102', type: 'Basic life support ambulance', caps: ['BLS', 'OXYGEN'], at: [0.62, 0.75] },
      { callSign: 'AMB-103', type: 'Critical care ambulance', caps: ['BLS', 'ALS', 'OXYGEN', 'VENTILATOR', 'NEONATAL', 'CARDIAC_MONITOR'], at: [0.5, 0.52] },
      { callSign: 'AMB-104', type: 'Advanced life support ambulance', caps: ['BLS', 'ALS', 'OXYGEN', 'CARDIAC_MONITOR'], at: [0.47, 0.36] },
      { callSign: 'AMB-105', type: 'Basic life support ambulance', caps: ['BLS', 'OXYGEN'], at: [0.6, 0.3] },
    ],
  },
  {
    name: 'Demo CityCare Ambulance Network', type: 'AMBULANCE', email: 'ops@citycare.demo', phone: '+91 90000 10002', at: [0.8, 0.55], status: 'VERIFIED', radiusKm: 4,
    description: 'Fictional ambulance network with a limited coverage radius (demonstrates coverage filtering).', license: 'DEMO-AMB-002',
    services: [{ code: 'AMBULANCE', caps: ['BLS', 'ALS', 'OXYGEN'] }, { code: 'MEDICAL', caps: [] }],
    owner: { name: 'Meera Joshi (demo)', email: 'citycare@responlink.demo' },
    units: [
      { callSign: 'CC-201', type: 'Basic life support ambulance', caps: ['BLS', 'OXYGEN'], at: [0.82, 0.57] },
      { callSign: 'CC-202', type: 'Advanced life support ambulance', caps: ['BLS', 'ALS', 'OXYGEN', 'CARDIAC_MONITOR'], at: [0.7, 0.48], status: 'UNAVAILABLE' },
    ],
  },
  {
    name: 'Demo Rapid Response Ambulance', type: 'AMBULANCE', email: 'ops@rapidresponse.demo', phone: '+91 90000 10003', at: [0.53, 0.42], status: 'VERIFIED', radiusKm: 10,
    description: 'Fictional ambulance operator based in the Bibwewadi / Katraj area, near the college demo location.', license: 'DEMO-AMB-003',
    services: [{ code: 'AMBULANCE', caps: ['BLS', 'ALS', 'OXYGEN', 'CARDIAC_MONITOR', 'VENTILATOR', 'NEONATAL'] }, { code: 'MEDICAL', caps: [] }],
    owner: { name: 'Kiran Jadhav (demo)', email: 'rapid@responlink.demo' },
    units: [
      { callSign: 'RR-301', type: 'Advanced life support ambulance', caps: ['BLS', 'ALS', 'OXYGEN', 'CARDIAC_MONITOR'], at: [0.515, 0.41] },
      { callSign: 'RR-302', type: 'Basic life support ambulance', caps: ['BLS', 'OXYGEN'], at: [0.55, 0.38] },
      { callSign: 'RR-303', type: 'Critical care ambulance', caps: ['BLS', 'ALS', 'OXYGEN', 'VENTILATOR', 'NEONATAL', 'CARDIAC_MONITOR'], at: [0.44, 0.43] },
      { callSign: 'RR-304', type: 'Basic life support ambulance', caps: ['BLS', 'OXYGEN'], at: [0.53, 0.24] },
    ],
  },
  {
    name: 'Demo Riverside Multispeciality Hospital', type: 'HOSPITAL', email: 'er@riverside.demo', phone: '+91 90000 20001', at: [0.45, 0.72], status: 'VERIFIED', radiusKm: 20,
    description: 'Fictional multispeciality hospital with a 24x7 emergency department.', license: 'DEMO-HSP-001',
    services: [{ code: 'HOSPITAL', caps: [] }],
    owner: { name: 'Dr. Kavita Rao (demo)', email: 'hospital@responlink.demo' },
    staff: [{ name: 'Nikhil Pawar (demo ER desk)', email: 'erdesk@responlink.demo', role: 'FACILITY_STAFF' }],
    facilities: [{
      name: 'Demo Riverside Hospital — Main Campus', type: 'Multispeciality hospital', at: [0.45, 0.72], emergency: true,
      specialties: ['EMERGENCY', 'TRAUMA', 'CARDIOLOGY', 'NEUROLOGY', 'ORTHOPEDICS'],
      resources: [
        { code: 'ER_BED', label: 'Emergency beds', status: 'AVAILABLE' },
        { code: 'ICU_BED', label: 'ICU beds', status: 'LIMITED' },
        { code: 'CATH_LAB', label: 'Cath lab', status: 'AVAILABLE' },
        { code: 'CT_SCAN', label: 'CT scanner', status: 'AVAILABLE' },
      ],
    }],
  },
  {
    name: 'Demo Sunrise Children & Maternity Hospital', type: 'HOSPITAL', email: 'er@sunrise.demo', phone: '+91 90000 20002', at: [0.2, 0.66], status: 'VERIFIED', radiusKm: 20,
    description: 'Fictional paediatric and maternity hospital.', license: 'DEMO-HSP-002',
    services: [{ code: 'HOSPITAL', caps: [] }],
    owner: { name: 'Dr. Farah Shaikh (demo)', email: 'sunrise@responlink.demo' },
    facilities: [{
      name: 'Demo Sunrise Children & Maternity Hospital', type: 'Specialty hospital', at: [0.2, 0.66], emergency: true,
      specialties: ['EMERGENCY', 'PEDIATRICS', 'MATERNITY'],
      resources: [
        { code: 'ER_BED', label: 'Emergency beds', status: 'LIMITED' },
        { code: 'NICU_BED', label: 'NICU beds', status: 'AVAILABLE' },
      ],
    }],
  },
  {
    name: 'Demo Northgate Trauma & Burns Centre', type: 'HOSPITAL', email: 'er@northgate.demo', phone: '+91 90000 20003', at: [0.78, 0.3], status: 'VERIFIED', radiusKm: 20,
    description: 'Fictional trauma and burns centre.', license: 'DEMO-HSP-003',
    services: [{ code: 'HOSPITAL', caps: [] }],
    owner: { name: 'Dr. Arjun Mehta (demo)', email: 'northgate@responlink.demo' },
    facilities: [{
      name: 'Demo Northgate Trauma & Burns Centre', type: 'Trauma centre', at: [0.78, 0.3], emergency: true,
      specialties: ['EMERGENCY', 'TRAUMA', 'BURNS', 'ORTHOPEDICS'],
      resources: [
        { code: 'ER_BED', label: 'Emergency beds', status: 'AVAILABLE' },
        { code: 'ICU_BED', label: 'ICU beds', status: 'UNAVAILABLE' },
        { code: 'BURNS_UNIT', label: 'Burns unit', status: 'AVAILABLE' },
      ],
    }],
  },
  {
    name: 'Demo Lakeview Medical Centre', type: 'HOSPITAL', email: 'er@lakeview.demo', phone: '+91 90000 20004', at: [0.48, 0.44], status: 'VERIFIED', radiusKm: 20,
    description: 'Fictional general hospital with an emergency department, close to the college demo location.', license: 'DEMO-HSP-004',
    services: [{ code: 'HOSPITAL', caps: [] }],
    owner: { name: 'Dr. Sneha Kulkarni (demo)', email: 'lakeview@responlink.demo' },
    facilities: [{
      name: 'Demo Lakeview Medical Centre', type: 'General hospital', at: [0.48, 0.44], emergency: true,
      specialties: ['EMERGENCY', 'CARDIOLOGY', 'ORTHOPEDICS', 'PEDIATRICS'],
      resources: [
        { code: 'ER_BED', label: 'Emergency beds', status: 'AVAILABLE' },
        { code: 'ICU_BED', label: 'ICU beds', status: 'AVAILABLE' },
        { code: 'CT_SCAN', label: 'CT scanner', status: 'LIMITED' },
      ],
    }],
  },
  {
    name: 'Demo Hillside Hospital & Trauma Unit', type: 'HOSPITAL', email: 'er@hillside.demo', phone: '+91 90000 20005', at: [0.56, 0.22], status: 'VERIFIED', radiusKm: 20,
    description: 'Fictional hospital on the southern side of the demo area.', license: 'DEMO-HSP-005',
    services: [{ code: 'HOSPITAL', caps: [] }],
    owner: { name: 'Dr. Rohan Deshmukh (demo)', email: 'hillside@responlink.demo' },
    facilities: [{
      name: 'Demo Hillside Hospital & Trauma Unit', type: 'Multispeciality hospital', at: [0.56, 0.22], emergency: true,
      specialties: ['EMERGENCY', 'TRAUMA', 'NEUROLOGY', 'MATERNITY'],
      resources: [
        { code: 'ER_BED', label: 'Emergency beds', status: 'AVAILABLE' },
        { code: 'ICU_BED', label: 'ICU beds', status: 'LIMITED' },
        { code: 'CT_SCAN', label: 'CT scanner', status: 'AVAILABLE' },
      ],
    }],
  },
  {
    name: 'Demo Metro Fire & Rescue Service', type: 'FIRE', email: 'control@metrofire.demo', phone: '+91 90000 30001', at: [0.36, 0.62], status: 'VERIFIED', radiusKm: 20,
    description: 'Fictional fire and rescue service.', license: 'DEMO-FIR-001',
    services: [{ code: 'FIRE', caps: ['WATER_TENDER', 'LADDER', 'RESCUE_TOOLS', 'HAZMAT'] }],
    owner: { name: 'Station Officer Vikram (demo)', email: 'fire@responlink.demo' },
    units: [
      { callSign: 'FIRE-1', type: 'Water tender', caps: ['WATER_TENDER', 'RESCUE_TOOLS'], at: [0.36, 0.62] },
      { callSign: 'FIRE-2', type: 'Aerial ladder platform', caps: ['LADDER', 'WATER_TENDER', 'HAZMAT'], at: [0.82, 0.7] },
      { callSign: 'FIRE-3', type: 'Water tender', caps: ['WATER_TENDER', 'RESCUE_TOOLS'], at: [0.54, 0.4] },
      { callSign: 'FIRE-4', type: 'Rescue tender', caps: ['RESCUE_TOOLS', 'HAZMAT'], at: [0.45, 0.27] },
    ],
    facilities: [
      { name: 'Demo Fire Station — Central', type: 'Fire station', at: [0.36, 0.62], emergency: false, specialties: [], resources: [] },
      { name: 'Demo Fire Station — South', type: 'Fire station', at: [0.54, 0.4], emergency: false, specialties: [], resources: [] },
    ],
  },
  {
    name: 'Demo Public Safety Patrol', type: 'POLICE', email: 'control@patrol.demo', phone: '+91 90000 40001', at: [0.56, 0.55], status: 'VERIFIED', radiusKm: 20,
    description: 'Fictional public-safety patrol service (not a real police force).', license: 'DEMO-PS-001',
    services: [{ code: 'POLICE', caps: ['PATROL', 'WOMEN_SAFETY', 'TRAFFIC_CONTROL'] }],
    owner: { name: 'Inspector Neha (demo)', email: 'police@responlink.demo' },
    units: [
      { callSign: 'PATROL-1', type: 'Patrol vehicle', caps: ['PATROL', 'TRAFFIC_CONTROL'], at: [0.56, 0.55] },
      { callSign: 'PATROL-2', type: 'Patrol vehicle', caps: ['PATROL', 'WOMEN_SAFETY'], at: [0.28, 0.86] },
      { callSign: 'PATROL-3', type: 'Patrol vehicle', caps: ['PATROL', 'WOMEN_SAFETY'], at: [0.5, 0.39] },
      { callSign: 'PATROL-4', type: 'Traffic interceptor', caps: ['PATROL', 'TRAFFIC_CONTROL'], at: [0.62, 0.33] },
    ],
    facilities: [
      { name: 'Demo Public Safety Post — East', type: 'Police post', at: [0.56, 0.55], emergency: false, specialties: [], resources: [] },
      { name: 'Demo Public Safety Post — South', type: 'Police post', at: [0.5, 0.39], emergency: false, specialties: [], resources: [] },
    ],
  },
  {
    name: 'Demo QuickTow Roadside Assistance', type: 'ROADSIDE', email: 'help@quicktow.demo', phone: '+91 90000 50001', at: [0.9, 0.86], status: 'VERIFIED', radiusKm: 20,
    description: 'Fictional roadside assistance company.', license: 'DEMO-RSA-001',
    services: [{ code: 'ROADSIDE', caps: ['TOWING', 'ACCIDENT_RECOVERY', 'JUMP_START', 'TYRE_CHANGE', 'FUEL_DELIVERY'] }],
    owner: { name: 'Sameer Khan (demo)', email: 'roadside@responlink.demo' },
    units: [
      { callSign: 'TOW-1', type: 'Flatbed tow truck', caps: ['TOWING', 'ACCIDENT_RECOVERY'], at: [0.9, 0.86] },
      { callSign: 'RSA-2', type: 'Service van', caps: ['JUMP_START', 'TYRE_CHANGE', 'FUEL_DELIVERY'], at: [0.1, 0.2] },
      { callSign: 'TOW-3', type: 'Flatbed tow truck', caps: ['TOWING', 'ACCIDENT_RECOVERY'], at: [0.52, 0.37] },
      { callSign: 'RSA-4', type: 'Service van', caps: ['JUMP_START', 'TYRE_CHANGE', 'FUEL_DELIVERY'], at: [0.46, 0.3] },
    ],
  },
  {
    name: 'Demo Community Blood Bank', type: 'BLOOD_BANK', email: 'stock@bloodbank.demo', phone: '+91 90000 60001', at: [0.62, 0.62], status: 'PENDING_VERIFICATION', radiusKm: 20,
    description: 'Fictional blood bank awaiting admin verification (use it to demo the verification flow).', license: 'DEMO-BB-001',
    services: [{ code: 'BLOOD_BANK', caps: ['WHOLE_BLOOD', 'PLATELETS', 'PLASMA'] }],
    owner: { name: 'Pooja Desai (demo)', email: 'bloodbank@responlink.demo' },
    facilities: [{
      name: 'Demo Community Blood Bank', type: 'Blood bank', at: [0.62, 0.62], emergency: false,
      specialties: ['WHOLE_BLOOD', 'PLATELETS', 'PLASMA'],
      resources: [
        { code: 'O_POS', label: 'O+', status: 'AVAILABLE' },
        { code: 'O_NEG', label: 'O−', status: 'LIMITED' },
        { code: 'B_POS', label: 'B+', status: 'AVAILABLE' },
        { code: 'AB_NEG', label: 'AB−', status: 'UNAVAILABLE' },
      ],
    }],
  },
  {
    name: 'Demo LifeStream Blood Centre', type: 'BLOOD_BANK', email: 'stock@lifestream.demo', phone: '+91 90000 60002', at: [0.49, 0.45], status: 'VERIFIED', radiusKm: 20,
    description: 'Fictional verified blood centre near the college demo location.', license: 'DEMO-BB-002',
    services: [{ code: 'BLOOD_BANK', caps: ['WHOLE_BLOOD', 'PLATELETS', 'PLASMA'] }],
    owner: { name: 'Anil Gokhale (demo)', email: 'lifestream@responlink.demo' },
    facilities: [{
      name: 'Demo LifeStream Blood Centre', type: 'Blood bank', at: [0.49, 0.45], emergency: false,
      specialties: ['WHOLE_BLOOD', 'PLATELETS', 'PLASMA'],
      resources: [
        { code: 'O_POS', label: 'O+', status: 'AVAILABLE' },
        { code: 'O_NEG', label: 'O−', status: 'AVAILABLE' },
        { code: 'A_POS', label: 'A+', status: 'LIMITED' },
        { code: 'B_NEG', label: 'B−', status: 'UNAVAILABLE' },
      ],
    }],
  },
];

/** Convert a bbox fraction to a coordinate that sits on the road network. */
function place(rel: Rel): { lat: number; lng: number; address: string } {
  const b = routingEngine.bounds;
  const target = { lat: b.south + (b.north - b.south) * rel[1], lng: b.west + (b.east - b.west) * rel[0] };
  const node = routingEngine.nearestNode(target);
  if (!node) return { ...target, address: 'Demo location (fictional)' };
  const pos = routingEngine.nodePos.get(node.id)!;
  const road = routingEngine.graph.neighbours(node.id).map((a) => routingEngine.edges.get(a.edgeId)?.name).find((n) => n);
  return { lat: pos.lat, lng: pos.lng, address: road ? `Near ${road} (demo location, fictional organisation)` : 'Demo location (fictional organisation)' };
}

export async function seedDemoData(db: Database): Promise<void> {
  if (!routingEngine.isLoaded) routingEngine.load(db);
  const [adminHash, userHash, providerHash] = await Promise.all([
    hashPassword(DEMO_PASSWORDS.admin),
    hashPassword(DEMO_PASSWORDS.user),
    hashPassword(DEMO_PASSWORDS.provider),
  ]);

  db.tx(() => {
    CATEGORIES.forEach((c, i) =>
      db.run(
        `INSERT INTO service_categories (code, name, description, icon, color, dispatch_mode, fulfilled_by, needs_destination, capabilities_json, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [c.code, c.name, c.description, c.icon, c.color, c.mode, c.by, c.dest, JSON.stringify(c.caps), i + 1],
      ),
    );

    const addUser = (name: string, email: string, role: string, hash: string, phone: string | null) =>
      db.run('INSERT INTO users (name, email, phone, password_hash, role) VALUES (?, ?, ?, ?, ?)', [name, email, phone, hash, role]).lastInsertRowid;

    addUser('Platform Admin (demo)', 'admin@responlink.demo', 'ADMIN', adminHash, '+91 90000 00000');
    addUser('Priya Sharma (demo user)', 'user@responlink.demo', 'USER', userHash, '+91 90000 00001');
    addUser('Rahul Verma (demo user)', 'user2@responlink.demo', 'USER', userHash, '+91 90000 00002');
    const adminId = 1;

    for (const o of ORGS) {
      const ownerId = addUser(o.owner.name, o.owner.email, 'PROVIDER', providerHash, o.phone);
      const pos = place(o.at);
      const verified = o.status === 'VERIFIED';
      const orgId = db.run(
        `INSERT INTO provider_organizations (name, org_type, license_number, description, address, lat, lng, phone, email, operating_hours, documents_json,
            owner_user_id, verification_status, verified_at, verified_by, availability_status, is_demo)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '24x7', ?, ?, ?, ?, ?, ?, 1)`,
        [
          o.name, o.type, o.license, o.description, pos.address, pos.lat, pos.lng, o.phone, o.email,
          JSON.stringify([{ name: 'Registration certificate (demo placeholder)', reference: `${o.license}.pdf` }]),
          ownerId, o.status, verified ? new Date().toISOString() : null, verified ? adminId : null, verified ? 'AVAILABLE' : 'OFFLINE',
        ],
      ).lastInsertRowid;
      db.run(`INSERT INTO provider_staff (org_id, user_id, staff_role) VALUES (?, ?, 'OWNER')`, [orgId, ownerId]);
      db.run('INSERT INTO service_areas (org_id, center_lat, center_lng, radius_km) VALUES (?, ?, ?, ?)', [orgId, pos.lat, pos.lng, o.radiusKm]);
      db.run('INSERT INTO availability_records (org_id, status, note, recorded_by) VALUES (?, ?, ?, ?)', [orgId, verified ? 'AVAILABLE' : 'OFFLINE', 'Seeded demo data', ownerId]);
      for (const s of o.services) {
        const cat = db.get('SELECT id FROM service_categories WHERE code = ?', [s.code])!;
        db.run('INSERT INTO provider_services (org_id, category_id, capabilities_json) VALUES (?, ?, ?)', [orgId, cat.id, JSON.stringify(s.caps)]);
      }
      const staffIds = new Map<string, number>();
      for (const s of o.staff ?? []) {
        const id = addUser(s.name, s.email, 'PROVIDER', providerHash, o.phone);
        db.run('INSERT INTO provider_staff (org_id, user_id, staff_role) VALUES (?, ?, ?)', [orgId, id, s.role]);
        staffIds.set(s.email, id);
      }
      for (const u of o.units ?? []) {
        const p = place(u.at);
        db.run(
          `INSERT INTO emergency_units (org_id, category_code, call_sign, unit_type, capabilities_json, status, base_lat, base_lng, lat, lng, driver_user_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [orgId, o.type, u.callSign, u.type, JSON.stringify(u.caps), u.status ?? 'AVAILABLE', p.lat, p.lng, p.lat, p.lng, u.driver ? staffIds.get(u.driver) ?? null : null],
        );
      }
      for (const f of o.facilities ?? []) {
        const p = place(f.at);
        db.run(
          `INSERT INTO facilities (org_id, name, facility_type, address, lat, lng, phone, has_emergency_dept, specialties_json, resources_json, resources_updated_at, resources_updated_by, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [orgId, f.name, f.type, p.address, p.lat, p.lng, o.phone, f.emergency, JSON.stringify(f.specialties), JSON.stringify(f.resources), f.resources.length ? new Date().toISOString() : null, f.resources.length ? ownerId : null, f.status ?? 'OPEN'],
        );
      }
    }

    // Initial traffic snapshot: deterministic simulated moderate traffic.
    db.run(
      `INSERT INTO traffic_snapshots (source, label, params_json, is_active, created_by) VALUES ('SIMULATED', 'Simulated moderate traffic (seed)', ?, 1, ?)`,
      [JSON.stringify({ preset: 'MODERATE', seed: 42, jitter: 0.2, hotspots: [] }), adminId],
    );
    db.run(`INSERT INTO audit_logs (actor_user_id, action, entity_type, details_json) VALUES (NULL, 'DEMO_DATA_SEEDED', 'system', '{"note":"Fictional demonstration data"}')`);
  });
}

/** CLI: wipe the database file, import the road network and seed demo data. */
async function main() {
  const file = config.databasePath;
  for (const f of [file, `${file}-wal`, `${file}-shm`]) if (fs.existsSync(f)) fs.rmSync(f);
  const db = new Database(file);
  db.migrate();
  setDb(db);
  const counts = importRoadNetworkFile(db);
  routingEngine.load(db);
  await seedDemoData(db);
  console.log(`Database created at ${file}`);
  console.log(`Road network: ${counts.nodes} nodes, ${counts.edges} edges`);
  console.log('Demo accounts (all fictional):');
  console.log(`  admin@responlink.demo      / ${DEMO_PASSWORDS.admin}`);
  console.log(`  user@responlink.demo       / ${DEMO_PASSWORDS.user}`);
  console.log(`  ambulance@responlink.demo  / ${DEMO_PASSWORDS.provider}   (also dispatch@, driver@, rapid@, citycare@, hospital@, lakeview@, hillside@, fire@, police@, roadside@, lifestream@, bloodbank@)`);
  db.close();
}

if (process.argv[1] && /seed\.(ts|js)$/.test(process.argv[1])) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
