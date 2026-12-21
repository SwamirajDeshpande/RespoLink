"""
Supporting graph-theory utilities (syllabus: degree of a vertex, paths and
cycles, connected components, graph representations).

These are *not* used to compute the official route - that is always
Dijkstra's job. They exist to explain the network and to show why
"fewest roads" is not the same as "shortest distance".
"""

from __future__ import annotations

from collections import deque
from typing import Iterable

from .dijkstra import AdjacencyList, Edge


def fewest_edges_path(adjacency: AdjacencyList, source: str, target: str) -> list[str]:
    """
    Breadth-first search: finds a path with the minimum NUMBER of edges,
    ignoring weights. Used only for comparison with Dijkstra's result.
    """
    if source == target:
        return [source]
    parent: dict[str, str | None] = {source: None}
    queue = deque([source])
    while queue:
        u = queue.popleft()
        for v, _weight, _edge_id in adjacency[u]:
            if v not in parent:
                parent[v] = u
                if v == target:
                    path = [v]
                    while parent[path[-1]] is not None:
                        path.append(parent[path[-1]])
                    return path[::-1]
                queue.append(v)
    return []


def path_weight(adjacency: AdjacencyList, path: list[str]) -> float:
    """Sum of the cheapest edge weight between each consecutive pair in path."""
    total = 0.0
    for u, v in zip(path, path[1:]):
        total += min(w for n, w, _ in adjacency[u] if n == v)
    return total


def degrees(vertices: Iterable[str], edges: Iterable[Edge]) -> dict[str, dict[str, int]]:
    """
    degree    = number of roads touching the vertex
    outDegree = roads you can leave by, inDegree = roads you can arrive by
    (for a two-way road both directions count).
    """
    result = {v: {"degree": 0, "inDegree": 0, "outDegree": 0} for v in vertices}
    for e in edges:
        result[e.source]["degree"] += 1
        result[e.target]["degree"] += 1
        result[e.source]["outDegree"] += 1
        result[e.target]["inDegree"] += 1
        if e.bidirectional:
            result[e.target]["outDegree"] += 1
            result[e.source]["inDegree"] += 1
    return result


class _DisjointSet:
    """Union-Find, used for connected components and cycle detection."""

    def __init__(self, items: Iterable[str]):
        self.parent = {i: i for i in items}

    def find(self, x: str) -> str:
        while self.parent[x] != x:
            self.parent[x] = self.parent[self.parent[x]]
            x = self.parent[x]
        return x

    def union(self, a: str, b: str) -> bool:
        """Join the sets of a and b. Returns False if they were already joined."""
        ra, rb = self.find(a), self.find(b)
        if ra == rb:
            return False
        self.parent[rb] = ra
        return True


def components_and_cycle(vertices: list[str], edges: list[Edge]) -> tuple[list[list[str]], bool]:
    """
    Connected components of the underlying undirected graph (road direction
    ignored) and whether that undirected graph contains a cycle.

    An edge that joins two vertices which are already connected closes a cycle.
    """
    dsu = _DisjointSet(vertices)
    has_cycle = False
    for e in edges:
        if not dsu.union(e.source, e.target):
            has_cycle = True
    groups: dict[str, list[str]] = {}
    for v in vertices:
        groups.setdefault(dsu.find(v), []).append(v)
    components = sorted(groups.values(), key=lambda c: (-len(c), c[0]))
    return components, has_cycle


def adjacency_matrix(vertices: list[str], adjacency: AdjacencyList) -> list[list[float | None]]:
    """matrix[i][j] = weight of the cheapest edge i -> j, or None if no edge."""
    index = {v: i for i, v in enumerate(vertices)}
    matrix: list[list[float | None]] = [[None] * len(vertices) for _ in vertices]
    for u, neighbours in adjacency.items():
        for v, w, _ in neighbours:
            current = matrix[index[u]][index[v]]
            if current is None or w < current:
                matrix[index[u]][index[v]] = w
    return matrix
