/**
 * Routing engine: bridges the database road network and the pure Dijkstra module.
 *
 *   DB (road_nodes, road_edges) ──load──▶ WeightedGraph (adjacency list)
 *   traffic snapshot ──factors──▶ graph.setTrafficFactor(edge, f)   (validated, non-negative)
 *   (lat,lng) ──grid index──▶ nearest road node
 *   dijkstra(graph, source, target) ──▶ ordered arcs ──▶ real OSM geometry for the map
 */
import fs from 'node:fs';
import { performance } from 'node:perf_hooks';
import { config } from '../config';
import { shortestPath, WeightedGraph, type Arc, type Metric } from '../algorithms/dijkstra';
import { haversineM, type LatLng } from '../algorithms/geo';
import { largestStronglyConnectedComponent } from '../algorithms/scc';
import type { Database } from '../db/database';

export interface RouteResult {
  found: boolean;
  metric: Metric;
  /** Total distance including the short off-road access legs (m). */
  distanceM: number;
  /** Total estimated travel time including access legs (s). */
  durationS: number;
  roadDistanceM: number;
  roadDurationS: number;
  access: { startM: number; endM: number };
  fromNode: string | null;
  toNode: string | null;
  /** Polyline from origin to destination following real road geometry. */
  geometry: [number, number][];
  /** Cumulative distance (m) and time (s) at each geometry point, used for live ETA along the route. */
  cumDistanceM: number[];
  cumTimeS: number[];
  nodeCount: number;
  settledCount: number;
  computeMs: number;
  trafficSnapshotId: number | null;
  /** Main road names on the route, in order (for a readable summary). */
  via: string[];
}

interface EdgeInfo {
  geometry: LatLng[];
  name: string;
  roadClass: string;
}

const CELL_DEG = 0.004; // ~440 m grid cells for nearest-node lookup

export class RoutingEngine {
  graph = new WeightedGraph();
  readonly nodePos = new Map<string, LatLng>();
  readonly edges = new Map<string, EdgeInfo>();
  private grid = new Map<string, string[]>();
  bounds = { south: 90, west: 180, north: -90, east: -180 };
  meta: Record<string, string> = {};
  trafficSnapshotId: number | null = null;
  trafficFactors = new Map<string, number>();
  /** Nodes of the largest strongly connected component (valid snapping targets). */
  routable = new Set<string>();

  get isLoaded(): boolean {
    return this.graph.nodeCount > 0;
  }

  /** Build the in-memory adjacency list from the road tables. */
  load(db: Database): void {
    this.graph = new WeightedGraph();
    this.nodePos.clear();
    this.edges.clear();
    this.grid.clear();
    this.trafficFactors.clear();
    this.bounds = { south: 90, west: 180, north: -90, east: -180 };

    for (const n of db.all<{ id: string; lat: number; lng: number }>('SELECT id, lat, lng FROM road_nodes')) {
      this.addNode(n.id, n.lat, n.lng);
    }
    for (const e of db.all('SELECT * FROM road_edges')) {
      this.graph.addEdge({ id: e.id, from: e.from_node, to: e.to_node, distanceM: e.distance_m, speedKmph: e.speed_kmph, bidirectional: !e.oneway });
      const geometry = (JSON.parse(e.geometry_json) as [number, number][]).map(([lat, lng]) => ({ lat, lng }));
      this.edges.set(e.id, { geometry, name: e.name, roadClass: e.road_class });
    }
    this.meta = Object.fromEntries(db.all<{ key: string; value: string }>('SELECT key, value FROM road_network_meta').map((r) => [r.key, r.value]));
    // Only snap to junctions in the largest strongly connected component (see algorithms/scc.ts).
    this.routable = largestStronglyConnectedComponent(this.graph);
  }

  private addNode(id: string, lat: number, lng: number) {
    this.graph.addNode(id);
    this.nodePos.set(id, { lat, lng });
    const key = this.cellKey(lat, lng);
    (this.grid.get(key) ?? this.grid.set(key, []).get(key)!).push(id);
    this.bounds.south = Math.min(this.bounds.south, lat);
    this.bounds.north = Math.max(this.bounds.north, lat);
    this.bounds.west = Math.min(this.bounds.west, lng);
    this.bounds.east = Math.max(this.bounds.east, lng);
  }

  private cellKey(lat: number, lng: number): string {
    return `${Math.floor(lat / CELL_DEG)}:${Math.floor(lng / CELL_DEG)}`;
  }

  /** Nearest road node inside the largest strongly connected component, so every snapped pair is mutually reachable. */
  nearestNode(p: LatLng): { id: string; distanceM: number } | null {
    const ci = Math.floor(p.lat / CELL_DEG);
    const cj = Math.floor(p.lng / CELL_DEG);
    let best = null as { id: string; distanceM: number } | null;
    for (let ring = 0; ring <= 12; ring++) {
      for (let i = ci - ring; i <= ci + ring; i++) {
        for (let j = cj - ring; j <= cj + ring; j++) {
          if (ring > 0 && Math.abs(i - ci) !== ring && Math.abs(j - cj) !== ring) continue;
          for (const id of this.grid.get(`${i}:${j}`) ?? []) {
            if (!this.routable.has(id)) continue;
            const d = haversineM(p, this.nodePos.get(id)!);
            if (!best || d < best.distanceM) best = { id, distanceM: d };
          }
        }
      }
      // Any node in a farther ring is at least `ring * cell` away, so we can stop once we have a closer hit.
      if (best && best.distanceM < ring * CELL_DEG * 111_000 * Math.cos((p.lat * Math.PI) / 180)) break;
    }
    return best;
  }

  isInsideNetwork(p: LatLng, marginDeg = 0.01): boolean {
    const b = this.bounds;
    return p.lat >= b.south - marginDeg && p.lat <= b.north + marginDeg && p.lng >= b.west - marginDeg && p.lng <= b.east + marginDeg;
  }

  /** Compute a route between two coordinates using our Dijkstra implementation. */
  route(from: LatLng, to: LatLng, metric: Metric = 'time'): RouteResult {
    const t0 = performance.now();
    const empty: RouteResult = {
      found: false, metric, distanceM: 0, durationS: 0, roadDistanceM: 0, roadDurationS: 0, access: { startM: 0, endM: 0 },
      fromNode: null, toNode: null, geometry: [], cumDistanceM: [], cumTimeS: [], nodeCount: 0, settledCount: 0, computeMs: 0,
      trafficSnapshotId: this.trafficSnapshotId, via: [],
    };
    const a = this.nearestNode(from);
    const b = this.nearestNode(to);
    if (!a || !b) return { ...empty, computeMs: performance.now() - t0 };

    const path = shortestPath(this.graph, a.id, b.id, metric);
    if (!path.found) return { ...empty, fromNode: a.id, toNode: b.id, settledCount: path.settledCount, computeMs: performance.now() - t0 };

    const offSpeed = config.dispatch.offNetworkSpeedKmph / 3.6;
    const startTime = a.distanceM / offSpeed;
    const endTime = b.distanceM / offSpeed;

    // Build geometry + cumulative distance/time arrays.
    const geometry: [number, number][] = [[from.lat, from.lng]];
    const cumD = [0];
    const cumT = [0];
    const push = (p: LatLng, dD: number, dT: number) => {
      geometry.push([p.lat, p.lng]);
      cumD.push(cumD[cumD.length - 1] + dD);
      cumT.push(cumT[cumT.length - 1] + dT);
    };
    const startPos = this.nodePos.get(a.id)!;
    push(startPos, a.distanceM, startTime);
    for (const arc of path.arcs) this.appendArc(arc, push);
    push(to, b.distanceM, endTime);

    return {
      found: true,
      metric,
      distanceM: path.totalDistanceM + a.distanceM + b.distanceM,
      durationS: path.totalTimeS + startTime + endTime,
      roadDistanceM: path.totalDistanceM,
      roadDurationS: path.totalTimeS,
      access: { startM: a.distanceM, endM: b.distanceM },
      fromNode: a.id,
      toNode: b.id,
      geometry,
      cumDistanceM: cumD,
      cumTimeS: cumT,
      nodeCount: path.nodes.length,
      settledCount: path.settledCount,
      computeMs: performance.now() - t0,
      trafficSnapshotId: this.trafficSnapshotId,
      via: this.roadNames(path.arcs),
    };
  }

  private appendArc(arc: Arc, push: (p: LatLng, dD: number, dT: number) => void) {
    const info = this.edges.get(arc.edgeId)!;
    const pts = arc.reversed ? [...info.geometry].reverse() : info.geometry;
    // Spread the arc's travel time over its geometry in proportion to segment length.
    const geomLen = pts.reduce((s, p, i) => (i === 0 ? 0 : s + haversineM(pts[i - 1], p)), 0) || 1;
    for (let i = 1; i < pts.length; i++) {
      const seg = haversineM(pts[i - 1], pts[i]);
      const share = seg / geomLen;
      push(pts[i], arc.distanceM * share, arc.travelTimeS * share);
    }
  }

  private roadNames(arcs: Arc[]): string[] {
    const names: string[] = [];
    for (const arc of arcs) {
      const n = this.edges.get(arc.edgeId)?.name;
      if (n && names[names.length - 1] !== n) names.push(n);
    }
    return names.slice(0, 6);
  }

  /** Apply a full set of per-edge traffic factors (edges not listed revert to free flow). */
  applyTrafficFactors(snapshotId: number | null, factors: Map<string, number>): void {
    for (const edgeId of this.graph.edgeIds()) {
      const f = factors.get(edgeId) ?? 1;
      this.graph.setTrafficFactor(edgeId, f);
    }
    this.trafficSnapshotId = snapshotId;
    this.trafficFactors = factors;
  }

  edgeMidpoint(edgeId: string): LatLng {
    const g = this.edges.get(edgeId)!.geometry;
    return g[Math.floor(g.length / 2)];
  }
}

/** Load a road-network JSON extract (produced by scripts/import-osm.ts) into the database tables. */
export function importRoadNetworkFile(db: Database, file: string = config.roadNetworkFile): { nodes: number; edges: number } {
  if (!fs.existsSync(file)) throw new Error(`Road network file not found: ${file}. Run "npm run import:osm" first.`);
  const data = JSON.parse(fs.readFileSync(file, 'utf8')) as {
    meta: Record<string, unknown>;
    nodes: [string, number, number][];
    edges: [string, string, string, number, number, number, string, string, number, [number, number][]][];
  };
  db.tx(() => {
    db.exec('DELETE FROM route_calculations; DELETE FROM road_edges; DELETE FROM road_nodes; DELETE FROM road_network_meta;');
    for (const [id, lat, lng] of data.nodes) db.run('INSERT INTO road_nodes (id, lat, lng) VALUES (?, ?, ?)', [id, lat, lng]);
    for (const [id, from, to, distanceM, speed, oneway, roadClass, name, wayId, geometry] of data.edges) {
      db.run(
        `INSERT INTO road_edges (id, from_node, to_node, distance_m, speed_kmph, oneway, road_class, name, osm_way_id, geometry_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [id, from, to, distanceM, speed, oneway, roadClass, name, wayId, JSON.stringify(geometry)],
      );
    }
    const meta = data.meta as Record<string, unknown>;
    for (const key of ['name', 'source', 'license', 'attribution', 'osmTimestamp', 'extractedAt', 'speedModel']) {
      if (meta[key] != null) db.run('INSERT INTO road_network_meta (key, value) VALUES (?, ?)', [key, String(meta[key])]);
    }
    db.run('INSERT INTO road_network_meta (key, value) VALUES (?, ?)', ['bbox', JSON.stringify(meta.bbox)]);
  });
  return { nodes: data.nodes.length, edges: data.edges.length };
}

export const routingEngine = new RoutingEngine();
