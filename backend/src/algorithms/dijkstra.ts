/**
 * Dijkstra's single-source shortest-path algorithm on a weighted road graph.
 *
 * This module is deliberately framework-free: it imports nothing from Express,
 * the database or the frontend, so it can be unit-tested and explained alone.
 *
 * Mathematical model
 * ------------------
 *   G = (V, E)              directed weighted graph (adjacency list)
 *   V                       road intersections / junctions / points
 *   E                       road segments; a two-way road {u, v} is stored as
 *                           the two directed arcs (u, v) and (v, u)
 *   w(e) >= 0               finite, non-negative cost of arc e
 *
 * Edge cost
 * ---------
 *   travelTime(e) [s] = distance(e) [m] / ( speed(e) [km/h] / 3.6 * trafficFactor(e) )
 *
 *   trafficFactor ∈ (0, 1.5]: 1 = free flow, 0.5 = traffic halves the speed.
 *   The algorithm can minimise either travel time (default) or distance.
 *
 * Complexity (binary heap, lazy deletion)
 * ---------------------------------------
 *   Time  O((V + E) log V)      Space O(V + E)
 */
import { MinHeap } from './minHeap';

export type NodeId = string;
export type Metric = 'time' | 'distance';

export class GraphError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GraphError';
  }
}
export class InvalidWeightError extends GraphError {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidWeightError';
  }
}
export class UnknownNodeError extends GraphError {
  constructor(message: string) {
    super(message);
    this.name = 'UnknownNodeError';
  }
}

export interface EdgeInput {
  id: string;
  from: NodeId;
  to: NodeId;
  /** Road length in metres. */
  distanceM: number;
  /** Free-flow speed in km/h. */
  speedKmph: number;
  /** Speed multiplier from the active traffic snapshot (1 = free flow). */
  trafficFactor?: number;
  /** true = two-way road (stored in both directions). */
  bidirectional?: boolean;
}

/** One directed arc in the adjacency list. */
export interface Arc {
  edgeId: string;
  from: NodeId;
  to: NodeId;
  distanceM: number;
  speedKmph: number;
  trafficFactor: number;
  /** Cached travel time in seconds: the Dijkstra weight when metric = "time". */
  travelTimeS: number;
  /** true when this arc runs against the stored direction of a two-way edge. */
  reversed: boolean;
}

export const MAX_TRAFFIC_FACTOR = 1.5;

function assertFinitePositive(value: number, what: string): void {
  if (typeof value !== 'number' || Number.isNaN(value) || !Number.isFinite(value)) {
    throw new InvalidWeightError(`${what} must be a finite number, got ${String(value)}`);
  }
  if (value <= 0) throw new InvalidWeightError(`${what} must be greater than zero, got ${value}`);
}

/** Travel Time = Distance / Speed, in seconds, with all inputs validated. */
export function computeTravelTimeSeconds(distanceM: number, speedKmph: number, trafficFactor = 1): number {
  if (typeof distanceM !== 'number' || !Number.isFinite(distanceM)) {
    throw new InvalidWeightError(`Distance must be a finite number, got ${String(distanceM)}`);
  }
  if (distanceM < 0) throw new InvalidWeightError(`Distance must be non-negative, got ${distanceM}`);
  assertFinitePositive(speedKmph, 'Speed');
  assertFinitePositive(trafficFactor, 'Traffic factor');
  if (trafficFactor > MAX_TRAFFIC_FACTOR) {
    throw new InvalidWeightError(`Traffic factor must be at most ${MAX_TRAFFIC_FACTOR}, got ${trafficFactor}`);
  }
  const metresPerSecond = (speedKmph / 3.6) * trafficFactor;
  return distanceM / metresPerSecond;
}

export class WeightedGraph {
  private readonly adjacency = new Map<NodeId, Arc[]>();
  private readonly arcsByEdge = new Map<string, Arc[]>();

  addNode(id: NodeId): void {
    if (!this.adjacency.has(id)) this.adjacency.set(id, []);
  }

  hasNode(id: NodeId): boolean {
    return this.adjacency.has(id);
  }

  get nodeCount(): number {
    return this.adjacency.size;
  }

  /** Number of directed arcs (a two-way road counts twice). */
  get arcCount(): number {
    let n = 0;
    for (const arcs of this.adjacency.values()) n += arcs.length;
    return n;
  }

  get edgeCount(): number {
    return this.arcsByEdge.size;
  }

  nodes(): IterableIterator<NodeId> {
    return this.adjacency.keys();
  }

  neighbours(id: NodeId): readonly Arc[] {
    const arcs = this.adjacency.get(id);
    if (!arcs) throw new UnknownNodeError(`Unknown node "${id}"`);
    return arcs;
  }

  /** Add a road. Every weight is validated *before* Dijkstra ever runs. */
  addEdge(input: EdgeInput): void {
    if (!this.adjacency.has(input.from)) throw new UnknownNodeError(`Edge ${input.id} refers to unknown node "${input.from}"`);
    if (!this.adjacency.has(input.to)) throw new UnknownNodeError(`Edge ${input.id} refers to unknown node "${input.to}"`);
    if (this.arcsByEdge.has(input.id)) throw new GraphError(`Duplicate edge id "${input.id}"`);
    const trafficFactor = input.trafficFactor ?? 1;
    const travelTimeS = computeTravelTimeSeconds(input.distanceM, input.speedKmph, trafficFactor);

    const forward: Arc = {
      edgeId: input.id,
      from: input.from,
      to: input.to,
      distanceM: input.distanceM,
      speedKmph: input.speedKmph,
      trafficFactor,
      travelTimeS,
      reversed: false,
    };
    const arcs = [forward];
    this.adjacency.get(input.from)!.push(forward);
    if (input.bidirectional ?? true) {
      const backward: Arc = { ...forward, from: input.to, to: input.from, reversed: true };
      this.adjacency.get(input.to)!.push(backward);
      arcs.push(backward);
    }
    this.arcsByEdge.set(input.id, arcs);
  }

  /**
   * Apply a traffic snapshot value to one edge (both directions).
   * The new weight is validated, so the graph can never hold a negative or infinite cost.
   */
  setTrafficFactor(edgeId: string, trafficFactor: number): void {
    const arcs = this.arcsByEdge.get(edgeId);
    if (!arcs) throw new GraphError(`Unknown edge "${edgeId}"`);
    const travelTimeS = computeTravelTimeSeconds(arcs[0].distanceM, arcs[0].speedKmph, trafficFactor);
    for (const arc of arcs) {
      arc.trafficFactor = trafficFactor;
      arc.travelTimeS = travelTimeS;
    }
  }

  edgeIds(): IterableIterator<string> {
    return this.arcsByEdge.keys();
  }
}

export function arcWeight(arc: Arc, metric: Metric): number {
  return metric === 'time' ? arc.travelTimeS : arc.distanceM;
}

export interface DijkstraOptions {
  /** Stop as soon as this node is settled. */
  target?: NodeId;
  metric?: Metric;
}

export interface DijkstraResult {
  source: NodeId;
  metric: Metric;
  /** Final cost per settled/reached node (missing = unreachable = infinity). */
  dist: Map<NodeId, number>;
  /** Arc used to reach each node on its shortest path. */
  prev: Map<NodeId, Arc>;
  /** Number of nodes removed from the priority queue and finalised. */
  settledCount: number;
  /** Number of successful edge relaxations. */
  relaxations: number;
}

/**
 * Core algorithm.
 *  1. dist[source] = 0; every other dist = ∞ (represented by absence from `dist`).
 *  2. Push the source into a binary min-heap.
 *  3. Repeatedly pop the unsettled node u with the smallest tentative distance.
 *  4. Relax every arc (u, v): if dist[u] + w(u, v) < dist[v], update dist[v] and prev[v].
 *  5. Stop when the target is settled or the queue is empty.
 */
export function dijkstra(graph: WeightedGraph, source: NodeId, options: DijkstraOptions = {}): DijkstraResult {
  const metric = options.metric ?? 'time';
  if (!graph.hasNode(source)) throw new UnknownNodeError(`Unknown source node "${source}"`);
  if (options.target !== undefined && !graph.hasNode(options.target)) {
    throw new UnknownNodeError(`Unknown destination node "${options.target}"`);
  }

  const dist = new Map<NodeId, number>([[source, 0]]);
  const prev = new Map<NodeId, Arc>();
  const settled = new Set<NodeId>();
  const heap = new MinHeap<NodeId>();
  heap.push(source, 0);
  let relaxations = 0;

  while (!heap.isEmpty()) {
    const { value: u, priority: du } = heap.pop()!;
    if (settled.has(u)) continue; // stale heap entry (lazy deletion)
    settled.add(u);
    if (u === options.target) break; // destination finalised: its distance can no longer improve

    for (const arc of graph.neighbours(u)) {
      const w = arcWeight(arc, metric);
      if (!(w >= 0) || !Number.isFinite(w)) {
        // Defensive: weights are validated on insertion, but never trust a mutated graph.
        throw new InvalidWeightError(`Invalid weight ${w} on edge ${arc.edgeId}`);
      }
      const v = arc.to;
      if (settled.has(v)) continue;
      const candidate = du + w;
      const current = dist.get(v);
      if (current === undefined || candidate < current) {
        dist.set(v, candidate);
        prev.set(v, arc);
        heap.push(v, candidate);
        relaxations++;
      }
    }
  }

  return { source, metric, dist, prev, settledCount: settled.size, relaxations };
}

/** Follow predecessor arcs back from target to source. Returns null if unreachable. */
export function reconstructPath(result: DijkstraResult, target: NodeId): Arc[] | null {
  if (target === result.source) return [];
  if (!result.prev.has(target)) return null;
  const arcs: Arc[] = [];
  let node = target;
  while (node !== result.source) {
    const arc = result.prev.get(node);
    if (!arc) return null;
    arcs.push(arc);
    node = arc.from;
  }
  return arcs.reverse();
}

export interface ShortestPath {
  found: boolean;
  metric: Metric;
  nodes: NodeId[];
  arcs: Arc[];
  /** Sum of arc distances along the chosen path (metres). */
  totalDistanceM: number;
  /** Sum of arc travel times along the chosen path (seconds). */
  totalTimeS: number;
  settledCount: number;
}

/** Run Dijkstra from source and return the ordered route to target. */
export function shortestPath(graph: WeightedGraph, source: NodeId, target: NodeId, metric: Metric = 'time'): ShortestPath {
  const result = dijkstra(graph, source, { target, metric });
  const arcs = reconstructPath(result, target);
  if (arcs === null) {
    return { found: false, metric, nodes: [], arcs: [], totalDistanceM: 0, totalTimeS: 0, settledCount: result.settledCount };
  }
  const nodes = [source, ...arcs.map((a) => a.to)];
  let totalDistanceM = 0;
  let totalTimeS = 0;
  for (const arc of arcs) {
    totalDistanceM += arc.distanceM;
    totalTimeS += arc.travelTimeS;
  }
  return { found: true, metric, nodes, arcs, totalDistanceM, totalTimeS, settledCount: result.settledCount };
}
