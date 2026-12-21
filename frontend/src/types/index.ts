export type Role = 'USER' | 'PROVIDER' | 'ADMIN'
export type StaffRole = 'OWNER' | 'DISPATCHER' | 'DRIVER' | 'FACILITY_STAFF'

export interface LatLng {
  lat: number
  lng: number
}

export interface User {
  id: number
  name: string
  email: string
  phone: string | null
  role: Role
  status: 'ACTIVE' | 'SUSPENDED'
  staff: null | { orgId: number; staffRole: StaffRole; orgName: string; orgType: string; orgVerification: string }
}

export interface Capability {
  code: string
  label: string
}

export interface Category {
  id: number
  code: string
  name: string
  description: string
  icon: string
  color: string
  dispatchMode: 'UNIT' | 'FACILITY'
  fulfilledBy: string
  needsDestination: boolean
  capabilities: Capability[]
  sortOrder: number
  active: boolean
}

export interface Resource {
  code: string
  label: string
  status: 'AVAILABLE' | 'LIMITED' | 'UNAVAILABLE' | 'UNKNOWN'
}

export interface AppConfig {
  appMode: 'demo' | 'real'
  country: string
  emergencyNumbers: { label: string; number: string }[]
  simulationAllowed: boolean
  offerTimeoutSeconds: number
  traffic: {
    mode: string
    isSimulated: boolean
    note: string
    externalComparisonAvailable: boolean
    snapshot: null | { id: number; source: string; label: string; createdAt: string; congestedEdgeCount: number }
  }
  network: {
    bounds: { south: number; west: number; north: number; east: number }
    nodes: number
    edges: number
    name?: string
    attribution: string
    license?: string
    osmTimestamp?: string
  }
  mapTiles?: { provider: string; url: string; attribution: string; maxZoom: number }
  disclaimer: string
}

export interface RankedProvider {
  key: string
  kind: 'UNIT' | 'FACILITY'
  id: number
  orgId: number
  orgName: string
  name: string
  position: LatLng
  phone: string
  address: string
  capabilities: string[]
  specialties: string[]
  resources: Resource[]
  status: string
  availability: string
  verified: boolean
  isDemo: boolean
  updatedAt: string
  rank: number
  recommended: boolean
  reason: string
  straightLineM: number
  etaSeconds: number
  distanceM: number
  via: string[]
  trafficSnapshotId: number | null
  computeMs: number
  geometry?: [number, number][]
}

export interface ExcludedProvider {
  key: string
  name: string
  orgName: string
  position: LatLng
  phone: string
  status: string
  availability: string
  straightLineM: number
  reasons: string[]
  updatedAt: string
  isDemo: boolean
}

export interface NearbyResult {
  category: Category
  location: LatLng
  explanation: string
  ranked: RankedProvider[]
  excluded: ExcludedProvider[]
}

export type RequestStatus = 'CREATED' | 'OFFERED' | 'ACCEPTED' | 'EN_ROUTE' | 'ARRIVED' | 'TRANSPORTING' | 'COMPLETED' | 'CANCELLED' | 'NO_PROVIDER'

export interface TrackingPayload {
  requestId: number
  assignmentId: number
  phase: 'TO_INCIDENT' | 'TO_DESTINATION'
  unit: { id: number; callSign: string; lat: number; lng: number; heading: number | null; source: string; updatedAt: string }
  etaSeconds: number
  remainingDistanceM: number
  routeGeometry: [number, number][]
  routeCalculationId: number
  trafficSnapshotId: number | null
  trigger: string
  simulated: boolean
  simulationRunning: boolean
  updatedAt: string
}

export interface RequestView {
  id: number
  publicCode: string
  status: RequestStatus
  access: 'OWNER' | 'PROVIDER' | 'ADMIN'
  category: { code: string; name: string; color: string; icon: string; dispatchMode: 'UNIT' | 'FACILITY'; needsDestination: boolean }
  description: string
  requiredCapabilities: string[]
  specialty: string | null
  location: LatLng & { address: string | null }
  isGuest: boolean
  requester: null | { name: string; phone: string | null }
  createdAt: string
  updatedAt: string
  acceptedAt: string | null
  closedAt: string | null
  cancelReason: string | null
  pendingOffer: null | { offerId: number; orgName: string; unitCallSign: string | null; facilityName: string | null; rank: number; expiresAt: string; etaSeconds: number }
  assignment: null | {
    id: number
    status: string
    org: { id: number; name: string; phone: string; isDemo: boolean }
    unit: null | { id: number; callSign: string; unitType: string; capabilities: string[]; lat: number; lng: number; locationSource: string; locationUpdatedAt: string }
    facility: null | { id: number; name: string; address: string; phone: string; lat: number; lng: number }
    acceptedAt: string
    arrivedAt: string | null
    completedAt: string | null
  }
  destination: null | {
    id: number
    name: string
    address: string
    phone: string
    lat: number
    lng: number
    specialties: string[]
    resources: Resource[]
    resourcesUpdatedAt: string | null
    reason: string | null
    etaSeconds: number | null
    distanceM: number | null
    geometry: [number, number][]
  }
  facilityRoute: null | { etaSeconds: number; distanceM: number; geometry: [number, number][] }
  tracking: TrackingPayload | null
  offers?: { id: number; status: string; rank: number; orgName: string; offeredAt: string; respondedAt: string | null; reason: string | null }[]
  timeline: { action: string; message: string; at: string }[]
  emergencyNumbers: { label: string; number: string }[]
}

export interface OfferView {
  offerId: number
  requestId: number
  publicCode: string
  status: string
  category: { code: string; name: string; color: string; icon: string }
  description: string
  requiredCapabilities: string[]
  specialty: string | null
  incident: LatLng & { address: string | null }
  unit: null | { id: number; callSign: string; lat: number; lng: number }
  facility: null | { id: number; name: string; lat: number; lng: number }
  rank: number
  etaSeconds: number
  distanceM: number
  routeGeometry: [number, number][]
  offeredAt: string
  expiresAt: string
  requestCreatedAt: string
}

export interface Unit {
  id: number
  orgId: number
  categoryCode: string
  callSign: string
  unitType: string
  capabilities: string[]
  status: 'AVAILABLE' | 'DISPATCHED' | 'UNAVAILABLE' | 'OFFLINE'
  base: LatLng
  lat: number
  lng: number
  locationSource: string
  locationUpdatedAt: string
  driverUserId: number | null
  updatedAt: string
  simulating: boolean
  activeAssignment: null | { id: number; requestId: number; publicCode: string; status: RequestStatus }
}

export interface Facility {
  id: number
  orgId: number
  name: string
  facilityType: string
  address: string
  lat: number
  lng: number
  phone: string
  hasEmergencyDept: boolean
  specialties: string[]
  resources: Resource[]
  resourcesUpdatedAt: string | null
  status: 'OPEN' | 'DIVERTING' | 'CLOSED'
  updatedAt: string
}

export interface Organization {
  id: number
  name: string
  orgType: string
  licenseNumber: string | null
  description: string
  address: string
  lat: number
  lng: number
  phone: string
  email: string
  operatingHours: string
  documents: { name: string; reference: string }[]
  verificationStatus: 'PENDING_VERIFICATION' | 'VERIFIED' | 'REJECTED' | 'SUSPENDED'
  verificationNote: string | null
  verifiedAt: string | null
  availability: 'AVAILABLE' | 'BUSY' | 'UNAVAILABLE' | 'OFFLINE'
  availabilityUpdatedAt: string
  isDemo: boolean
  createdAt: string
  services: { code: string; name: string; capabilities: string[] }[]
  serviceAreas: { id: number; lat: number; lng: number; radiusKm: number; label: string }[]
}

export interface MapLayer {
  facilities: { id: number; name: string; facilityType: string; category: string; lat: number; lng: number; phone: string; status: string; hasEmergencyDept: boolean; orgId: number; orgName: string; isDemo: boolean; availability: string }[]
  units: { id: number; callSign: string; unitType: string; category: string; status: string; lat: number; lng: number; locationSource: string; updatedAt: string; orgName: string; isDemo: boolean }[]
}
