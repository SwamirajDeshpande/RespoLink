"""
Dijkstra's single-source shortest-path algorithm.

This module is deliberately *pure Python*: it does not import Django or
SQLAlchemy, so it can be unit-tested and explained on its own.

Mathematical model
------------------
    G = (V, E)          a weighted graph
    V                   set of vertices (locations)
    E                   set of edges (roads)
    w(u, v) >= 0        non-negative weight of edge (u, v) (distance in km)

An undirected (two-way) road {u, v} is stored in the adjacency list in both
directions: u -> v and v -> u. A directed (one-way) road (u, v) is stored
only as u -> v.

Implementation
--------------
Adjacency list + binary min-heap (Python's ``heapq``) with "lazy deletion":
when a shorter distance to a vertex is found we push a new heap entry and
simply skip outdated entries when they are popped.

    Time complexity : O((V + E) log V)
    Space complexity: O(V + E)
"""

from __future__ import annotations

import heapq
import math
from dataclasses import dataclass, field
from typing import Hashable, Iterable

INF = math.inf

# vertex -> list of (neighbour, weight, edge_id)
AdjacencyList = dict[str, list[tuple[str, float, Hashable]]]


# --------------------------------------------------------------------------
# Errors
# --------------------------------------------------------------------------
class GraphError(ValueError):
    """Base class for invalid graph input."""


class InvalidWeightError(GraphError):
    """Raised when an edge weight is negative, missing or not a finite number."""


class UnknownVertexError(GraphError):
    """Raised when a vertex id is not part of the graph."""


# --------------------------------------------------------------------------
# Graph construction
# --------------------------------------------------------------------------
@dataclass(frozen=True)
class Edge:
    """One road. ``bidirectional=True`` means a two-way (undirected) road."""

    source: str
    target: str
    weight: float
    bidirectional: bool = True
    edge_id: Hashable = None


def validate_weight(weight: object) -> float:
    """Predicate: weight is a real, finite number AND weight >= 0."""
    if isinstance(weight, bool) or not isinstance(weight, (int, float)):
        raise InvalidWeightError(f"Edge weight must be a number, got {weight!r}")
    if not math.isfinite(weight):
        raise InvalidWeightError(f"Edge weight must be finite, got {weight!r}")
    if weight < 0:
        raise InvalidWeightError(
            f"Edge weight must be non-negative for Dijkstra's algorithm, got {weight}"
        )
    return float(weight)


def build_adjacency_list(vertices: Iterable[str], edges: Iterable[Edge]) -> AdjacencyList:
    """Build an adjacency list. Every weight is validated *before* Dijkstra runs."""
    adjacency: AdjacencyList = {v: [] for v in vertices}
    for edge in edges:
        weight = validate_weight(edge.weight)
        for endpoint in (edge.source, edge.target):
            if endpoint not in adjacency:
                raise UnknownVertexError(f"Edge refers to unknown vertex '{endpoint}'")
        adjacency[edge.source].append((edge.target, weight, edge.edge_id))
        if edge.bidirectional:
            adjacency[edge.target].append((edge.source, weight, edge.edge_id))
    return adjacency


# --------------------------------------------------------------------------
# Result types
# --------------------------------------------------------------------------
@dataclass
class Relaxation:
    """One edge relaxation: is dist[u] + w(u, v) better than dist[v]?"""

    neighbour: str
    edge_weight: float
    previous_distance: float
    candidate_distance: float
    updated: bool
    edge_id: Hashable = None


@dataclass
class Step:
    """Snapshot after one vertex has been taken out of the priority queue."""

    number: int
    current: str
    current_distance: float
    relaxations: list[Relaxation]
    distances: dict[str, float]
    predecessors: dict[str, str | None]
    predecessor_edges: dict[str, Hashable]
    visited: list[str]


@dataclass
class DijkstraResult:
    distances: dict[str, float]
    predecessors: dict[str, str | None]
    predecessor_edges: dict[str, Hashable]
    predecessor_weights: dict[str, float]
    visited_order: list[str]
    steps: list[Step] = field(default_factory=list)


@dataclass
class Segment:
    source: str
    target: str
    weight: float
    edge_id: Hashable


@dataclass
class ShortestPathResult:
    found: bool
    path: list[str]
    total_distance: float | None
    segments: list[Segment]
    details: DijkstraResult


# --------------------------------------------------------------------------
# The algorithm
# --------------------------------------------------------------------------
def dijkstra(adjacency: AdjacencyList, source: str, target: str | None = None) -> DijkstraResult:
    """
    Compute shortest distances from ``source``.

    If ``target`` is given, stop as soon as the target is finalised
    (its distance can no longer improve).
    """
    if source not in adjacency:
        raise UnknownVertexError(f"Unknown source vertex '{source}'")
    if target is not None and target not in adjacency:
        raise UnknownVertexError(f"Unknown destination vertex '{target}'")

    # Step 1: dist[source] = 0, every other dist[v] = infinity.
    distances: dict[str, float] = {v: INF for v in adjacency}
    distances[source] = 0.0

    # Step 2: predecessor map and the set of processed (finalised) vertices.
    predecessors: dict[str, str | None] = {v: None for v in adjacency}
    predecessor_edges: dict[str, Hashable] = {v: None for v in adjacency}
    predecessor_weights: dict[str, float] = {}
    visited: set[str] = set()
    visited_order: list[str] = []
    steps: list[Step] = []

    priority_queue: list[tuple[float, str]] = [(0.0, source)]

    while priority_queue:
        # Step 3: pick the unprocessed vertex u with the smallest known distance.
        current_distance, u = heapq.heappop(priority_queue)
        if u in visited:
            continue  # outdated heap entry (a shorter one was already processed)
        visited.add(u)
        visited_order.append(u)

        # Step 6: once the destination is finalised its distance can no longer
        # improve, so we stop (after recording this step) without relaxing.
        reached_target = u == target

        relaxations: list[Relaxation] = []
        for v, weight, edge_id in ([] if reached_target else adjacency[u]):
            if weight < 0:  # defensive: adjacency lists can be built by hand
                raise InvalidWeightError(f"Negative weight on edge {u} -> {v}")
            if v in visited:
                continue
            # Step 4: candidate distance to v through u.
            candidate = current_distance + weight
            previous = distances[v]
            # Step 5: relax the edge if the candidate is strictly better.
            improved = candidate < previous
            if improved:
                distances[v] = candidate
                predecessors[v] = u
                predecessor_edges[v] = edge_id
                predecessor_weights[v] = weight
                heapq.heappush(priority_queue, (candidate, v))
            relaxations.append(Relaxation(v, weight, previous, candidate, improved, edge_id))

        steps.append(
            Step(
                number=len(steps) + 1,
                current=u,
                current_distance=current_distance,
                relaxations=relaxations,
                distances=dict(distances),
                predecessors=dict(predecessors),
                predecessor_edges=dict(predecessor_edges),
                visited=list(visited_order),
            )
        )

        if reached_target:
            break

    return DijkstraResult(
        distances=distances,
        predecessors=predecessors,
        predecessor_edges=predecessor_edges,
        predecessor_weights=predecessor_weights,
        visited_order=visited_order,
        steps=steps,
    )


def reconstruct_path(predecessors: dict[str, str | None], source: str, target: str) -> list[str]:
    """
    Step 7: follow predecessor links backwards from target to source, then
    reverse. Returns [] when the target was never reached.
    """
    if source == target:
        return [source]
    if predecessors.get(target) is None:
        return []
    path = [target]
    while path[-1] != source:
        previous = predecessors[path[-1]]
        if previous is None:  # chain broken: target is not reachable from source
            return []
        path.append(previous)
    path.reverse()
    return path


def shortest_path(adjacency: AdjacencyList, source: str, target: str) -> ShortestPathResult:
    """Run Dijkstra from ``source`` and return the route to ``target``."""
    details = dijkstra(adjacency, source, target)

    if details.distances[target] == INF:
        return ShortestPathResult(False, [], None, [], details)

    path = reconstruct_path(details.predecessors, source, target)
    # Step 8: route in source -> destination order plus each edge used.
    segments = [
        Segment(path[i], path[i + 1], details.predecessor_weights[path[i + 1]],
                details.predecessor_edges[path[i + 1]])
        for i in range(len(path) - 1)
    ]
    return ShortestPathResult(True, path, details.distances[target], segments, details)
