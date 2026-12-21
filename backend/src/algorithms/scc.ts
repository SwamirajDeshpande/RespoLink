/**
 * Strongly connected components (Kosaraju's algorithm, iterative, O(V + E)).
 *
 * Real road networks contain one-way streets, so the directed graph is not
 * strongly connected: some junctions can be entered but not left (or vice
 * versa). Snapping a location to such a junction would make it unreachable.
 * The routing engine therefore snaps only to nodes in the largest SCC, which
 * guarantees a directed path between every pair of snapped points.
 */
import type { NodeId, WeightedGraph } from './dijkstra';

export function largestStronglyConnectedComponent(graph: WeightedGraph): Set<NodeId> {
  const nodes = [...graph.nodes()];
  // Reverse adjacency for the second pass.
  const reverse = new Map<NodeId, NodeId[]>();
  for (const n of nodes) reverse.set(n, []);
  for (const n of nodes) for (const arc of graph.neighbours(n)) reverse.get(arc.to)!.push(n);

  // Pass 1: iterative DFS on G, recording finish order.
  const visited = new Set<NodeId>();
  const order: NodeId[] = [];
  for (const start of nodes) {
    if (visited.has(start)) continue;
    visited.add(start);
    const stack: [NodeId, number][] = [[start, 0]];
    while (stack.length) {
      const top = stack[stack.length - 1];
      const arcs = graph.neighbours(top[0]);
      if (top[1] < arcs.length) {
        const next = arcs[top[1]++].to;
        if (!visited.has(next)) {
          visited.add(next);
          stack.push([next, 0]);
        }
      } else {
        order.push(top[0]);
        stack.pop();
      }
    }
  }

  // Pass 2: DFS on the reversed graph in decreasing finish time; each tree is one SCC.
  const assigned = new Set<NodeId>();
  let best: NodeId[] = [];
  for (let i = order.length - 1; i >= 0; i--) {
    const root = order[i];
    if (assigned.has(root)) continue;
    const component: NodeId[] = [];
    const stack = [root];
    assigned.add(root);
    while (stack.length) {
      const u = stack.pop()!;
      component.push(u);
      for (const v of reverse.get(u)!) {
        if (!assigned.has(v)) {
          assigned.add(v);
          stack.push(v);
        }
      }
    }
    if (component.length > best.length) best = component;
  }
  return new Set(best);
}
