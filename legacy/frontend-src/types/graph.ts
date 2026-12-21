/** Types shared with the Django API (see backend/api/services/graph_service.py). */

export type LocationType = 'ambulance_base' | 'junction' | 'hospital' | 'incident' | 'landmark'

/** A vertex v ∈ V */
export interface Location {
  id: string
  name: string
  type: LocationType
  x: number | null
  y: number | null
}

/** An edge e ∈ E. isBidirectional = false means a one-way (directed) road. */
export interface Road {
  id: number
  fromLocationId: string
  toLocationId: string
  distanceKm: number
  isBidirectional: boolean
}

export interface Degree {
  degree: number
  inDegree: number
  outDegree: number
}

export interface GraphProperties {
  vertexCount: number
  edgeCount: number
  oneWayCount: number
  degrees: Record<string, Degree>
  components: string[][]
  isConnected: boolean
  hasCycle: boolean
  adjacencyList: Record<string, { to: string; weight: number; roadId: number }[]>
  adjacencyMatrix: { order: string[]; matrix: (number | null)[][] }
}

export interface GraphData {
  locations: Location[]
  roads: Road[]
  properties: GraphProperties
}

/** Distances use null for ∞ (JSON has no infinity). */
export type Distance = number | null

export interface Relaxation {
  neighbour: string
  edgeWeight: number
  previousDistance: Distance
  candidateDistance: Distance
  updated: boolean
  roadId: number
}

export interface DijkstraStep {
  number: number
  current: string
  currentDistance: Distance
  relaxations: Relaxation[]
  distances: Record<string, Distance>
  predecessors: Record<string, string | null>
  predecessorRoads: Record<string, number | null>
  visited: string[]
}

export interface PathNode {
  id: string
  name: string
}

export interface Segment {
  fromId: string
  toId: string
  distanceKm: number
  roadId: number
}

export interface RouteResult {
  found: boolean
  sourceId: string
  destinationId: string
  weightType: 'distance'
  path: PathNode[]
  segments: Segment[]
  totalDistanceKm: number | null
  visitedOrder: string[]
  steps: DijkstraStep[]
  message: string
  fewestRoadsRoute: { path: PathNode[]; roadCount: number; totalDistanceKm: number } | null
}

export type LocationInput = Omit<Location, 'id'> & { id?: string }

export interface RoadInput {
  fromLocationId: string
  toLocationId: string
  distanceKm: number
  isBidirectional: boolean
}
