import { describe, expect, it } from 'vitest';
import {
  computeTravelTimeSeconds, dijkstra, GraphError, InvalidWeightError, reconstructPath, shortestPath, UnknownNodeError, WeightedGraph, type EdgeInput,
} from '../src/algorithms/dijkstra';
import { MinHeap } from '../src/algorithms/minHeap';

/** Build a graph; distance in metres, speed in km/h (36 km/h = 10 m/s, so time = distance / 10). */
function graph(nodes: string[], edges: Omit<EdgeInput, 'id'>[]): WeightedGraph {
  const g = new WeightedGraph();
  nodes.forEach((n) => g.addNode(n));
  edges.forEach((e, i) => g.addEdge({ id: `e${i}`, ...e }));
  return g;
}
const road = (from: string, to: string, distanceM: number, speedKmph = 36, bidirectional = true): Omit<EdgeInput, 'id'> => ({ from, to, distanceM, speedKmph, bidirectional });

describe('MinHeap', () => {
  it('pops in ascending priority with FIFO tie-breaking', () => {
    const h = new MinHeap<string>();
    [['c', 3], ['a', 1], ['b', 2], ['a2', 1], ['z', 0]].forEach(([v, p]) => h.push(v as string, p as number));
    const out: string[] = [];
    while (!h.isEmpty()) out.push(h.pop()!.value);
    expect(out).toEqual(['z', 'a', 'a2', 'b', 'c']);
  });
});

describe('travel time weight', () => {
  it('computes distance / speed in seconds', () => {
    expect(computeTravelTimeSeconds(1000, 36)).toBeCloseTo(100);
    expect(computeTravelTimeSeconds(1000, 36, 0.5)).toBeCloseTo(200); // traffic halves speed
    expect(computeTravelTimeSeconds(0, 20)).toBe(0);
  });
  it('rejects invalid inputs so weights are always finite and non-negative', () => {
    expect(() => computeTravelTimeSeconds(-1, 30)).toThrow(InvalidWeightError);
    expect(() => computeTravelTimeSeconds(100, 0)).toThrow(InvalidWeightError);
    expect(() => computeTravelTimeSeconds(100, -5)).toThrow(InvalidWeightError);
    expect(() => computeTravelTimeSeconds(Number.NaN, 30)).toThrow(InvalidWeightError);
    expect(() => computeTravelTimeSeconds(Infinity, 30)).toThrow(InvalidWeightError);
    expect(() => computeTravelTimeSeconds(100, 30, 0)).toThrow(InvalidWeightError);
    expect(() => computeTravelTimeSeconds(100, 30, 2)).toThrow(InvalidWeightError);
  });
});

describe('Dijkstra shortest path', () => {
  it('finds a simple shortest path', () => {
    const g = graph(['A', 'B', 'C'], [road('A', 'B', 100), road('B', 'C', 100)]);
    const p = shortestPath(g, 'A', 'C');
    expect(p.found).toBe(true);
    expect(p.nodes).toEqual(['A', 'B', 'C']);
    expect(p.totalDistanceM).toBe(200);
    expect(p.totalTimeS).toBeCloseTo(20);
  });

  it('chooses the cheapest of multiple alternative routes, not the one with fewest roads', () => {
    // A-D direct is 1000 m; A-B-C-D is 3 roads but only 600 m.
    const g = graph(['A', 'B', 'C', 'D'], [road('A', 'D', 1000), road('A', 'B', 200), road('B', 'C', 200), road('C', 'D', 200)]);
    const p = shortestPath(g, 'A', 'D');
    expect(p.nodes).toEqual(['A', 'B', 'C', 'D']);
    expect(p.totalDistanceM).toBe(600);
  });

  it('distinguishes shortest-time from shortest-distance routes', () => {
    // Short slow lane (1 km at 10 km/h = 360 s) vs longer fast road (2 km at 60 km/h = 120 s).
    const g = graph(['S', 'X', 'T'], [road('S', 'T', 1000, 10), road('S', 'X', 1000, 60), road('X', 'T', 1000, 60)]);
    const fastest = shortestPath(g, 'S', 'T', 'time');
    const shortest = shortestPath(g, 'S', 'T', 'distance');
    expect(fastest.nodes).toEqual(['S', 'X', 'T']);
    expect(fastest.totalTimeS).toBeCloseTo(120);
    expect(shortest.nodes).toEqual(['S', 'T']);
    expect(shortest.totalDistanceM).toBe(1000);
    expect(shortest.totalTimeS).toBeCloseTo(360);
  });

  it('reports an unreachable destination', () => {
    const g = graph(['A', 'B', 'C', 'D'], [road('A', 'B', 100), road('C', 'D', 100)]);
    const p = shortestPath(g, 'A', 'D');
    expect(p.found).toBe(false);
    expect(p.nodes).toEqual([]);
  });

  it('handles same source and destination', () => {
    const g = graph(['A', 'B'], [road('A', 'B', 100)]);
    const p = shortestPath(g, 'A', 'A');
    expect(p.found).toBe(true);
    expect(p.nodes).toEqual(['A']);
    expect(p.totalDistanceM).toBe(0);
    expect(p.totalTimeS).toBe(0);
  });

  it('terminates on graphs with cycles', () => {
    const g = graph(['A', 'B', 'C', 'D'], [road('A', 'B', 100), road('B', 'C', 100), road('C', 'A', 100), road('C', 'D', 50)]);
    const p = shortestPath(g, 'A', 'D');
    expect(p.nodes).toEqual(['A', 'C', 'D']);
    expect(p.totalDistanceM).toBe(150);
  });

  it('rejects negative edge weights at insertion', () => {
    const g = graph(['A', 'B'], []);
    expect(() => g.addEdge({ id: 'bad', from: 'A', to: 'B', distanceM: -10, speedKmph: 30 })).toThrow(InvalidWeightError);
  });

  it('rejects unknown node ids', () => {
    const g = graph(['A', 'B'], [road('A', 'B', 100)]);
    expect(() => shortestPath(g, 'A', 'Z')).toThrow(UnknownNodeError);
    expect(() => shortestPath(g, 'Q', 'B')).toThrow(UnknownNodeError);
    expect(() => g.addEdge({ id: 'x', from: 'A', to: 'Nope', distanceM: 1, speedKmph: 30 })).toThrow(UnknownNodeError);
    expect(() => g.addEdge({ id: 'e0', from: 'A', to: 'B', distanceM: 1, speedKmph: 30 })).toThrow(GraphError);
  });

  it('returns a correct cost when several routes tie, with deterministic choice', () => {
    const g = graph(['A', 'B', 'C', 'D'], [road('A', 'B', 100), road('B', 'D', 100), road('A', 'C', 100), road('C', 'D', 100)]);
    const p1 = shortestPath(g, 'A', 'D');
    const p2 = shortestPath(g, 'A', 'D');
    expect(p1.totalDistanceM).toBe(200);
    expect(p1.nodes).toEqual(p2.nodes);
    expect([['A', 'B', 'D'], ['A', 'C', 'D']]).toContainEqual(p1.nodes);
  });

  it('respects directed (one-way) versus bidirectional roads', () => {
    const g = graph(['A', 'B', 'C'], [road('A', 'B', 100, 36, false), road('B', 'C', 100), road('A', 'C', 500)]);
    expect(shortestPath(g, 'A', 'B').nodes).toEqual(['A', 'B']);
    // B -> A is not allowed on the one-way road, so B must go via C.
    const back = shortestPath(g, 'B', 'A');
    expect(back.nodes).toEqual(['B', 'C', 'A']);
    expect(back.totalDistanceM).toBe(600);
    expect(g.arcCount).toBe(5); // 1 one-way + 2 two-way × 2 directions
  });

  it('reroutes when traffic factors change edge weights', () => {
    const g = graph(['S', 'M', 'N', 'T'], [road('S', 'M', 1000), road('M', 'T', 1000), road('S', 'N', 1100), road('N', 'T', 1100)]);
    expect(shortestPath(g, 'S', 'T').nodes).toEqual(['S', 'M', 'T']);
    g.setTrafficFactor('e0', 0.3); // heavy congestion on S-M
    const p = shortestPath(g, 'S', 'T');
    expect(p.nodes).toEqual(['S', 'N', 'T']);
    expect(p.totalTimeS).toBeCloseTo(220);
    expect(() => g.setTrafficFactor('e0', -1)).toThrow(InvalidWeightError);
  });

  it('reconstructs the path from predecessor links in source → target order', () => {
    const g = graph(['A', 'B', 'C', 'D'], [road('A', 'B', 10), road('B', 'C', 10), road('C', 'D', 10)]);
    const res = dijkstra(g, 'A');
    const arcs = reconstructPath(res, 'D')!;
    expect(arcs.map((a) => `${a.from}->${a.to}`)).toEqual(['A->B', 'B->C', 'C->D']);
    expect(reconstructPath(res, 'A')).toEqual([]);
  });

  it('sums path weights correctly', () => {
    const g = graph(['A', 'B', 'C', 'D'], [road('A', 'B', 123.4, 30), road('B', 'C', 456.7, 45), road('C', 'D', 89.1, 20)]);
    const p = shortestPath(g, 'A', 'D');
    const expectedTime = 123.4 / (30 / 3.6) + 456.7 / (45 / 3.6) + 89.1 / (20 / 3.6);
    expect(p.totalDistanceM).toBeCloseTo(123.4 + 456.7 + 89.1, 6);
    expect(p.totalTimeS).toBeCloseTo(expectedTime, 6);
    const sumArcs = p.arcs.reduce((s, a) => s + a.travelTimeS, 0);
    expect(sumArcs).toBeCloseTo(p.totalTimeS, 9);
  });

  it('matches brute-force shortest distances on a random graph', () => {
    // Floyd–Warshall as an independent oracle.
    let seed = 7;
    const rand = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
    const n = 30;
    const nodes = Array.from({ length: n }, (_, i) => `n${i}`);
    const edges: Omit<EdgeInput, 'id'>[] = [];
    for (let i = 0; i < 90; i++) {
      const a = Math.floor(rand() * n), b = Math.floor(rand() * n);
      if (a !== b) edges.push(road(nodes[a], nodes[b], Math.round(rand() * 1000) + 1, 36, rand() > 0.3));
    }
    const g = graph(nodes, edges);
    const D = nodes.map(() => nodes.map(() => Infinity));
    nodes.forEach((_, i) => (D[i][i] = 0));
    for (const e of edges) {
      const i = nodes.indexOf(e.from), j = nodes.indexOf(e.to);
      D[i][j] = Math.min(D[i][j], e.distanceM);
      if (e.bidirectional) D[j][i] = Math.min(D[j][i], e.distanceM);
    }
    for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (D[i][k] + D[k][j] < D[i][j]) D[i][j] = D[i][k] + D[k][j];
    for (let i = 0; i < n; i += 3) {
      const res = dijkstra(g, nodes[i], { metric: 'distance' });
      for (let j = 0; j < n; j++) {
        const got = res.dist.get(nodes[j]) ?? Infinity;
        expect(got).toBeCloseTo(D[i][j], 6);
      }
    }
  });
});

import { largestStronglyConnectedComponent } from '../src/algorithms/scc';

describe('strongly connected components', () => {
  it('finds the largest SCC so one-way dead ends are never used for snapping', () => {
    // A<->B<->C form a cycle; C->D is one-way into a dead end; E->A is one-way out of a source.
    const g = graph(['A', 'B', 'C', 'D', 'E'], [road('A', 'B', 1), road('B', 'C', 1), road('C', 'D', 1, 36, false), road('E', 'A', 1, 36, false)]);
    expect([...largestStronglyConnectedComponent(g)].sort()).toEqual(['A', 'B', 'C']);
    expect(shortestPath(g, 'D', 'A').found).toBe(false); // why the SCC restriction matters
  });
});
