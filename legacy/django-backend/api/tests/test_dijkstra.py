"""
Unit tests for the pure Dijkstra module (no database, no HTTP).

Every test checks BOTH the returned route and that the total distance equals
the sum of the route's edge weights - not just that the destination appears.
"""

import math
import unittest

from api.algorithms.dijkstra import (
    INF,
    Edge,
    InvalidWeightError,
    UnknownVertexError,
    build_adjacency_list,
    dijkstra,
    reconstruct_path,
    shortest_path,
)
from api.algorithms.graph_properties import (
    components_and_cycle,
    degrees,
    fewest_edges_path,
    path_weight,
)
from api.db.seed_data import SEED_LOCATIONS, SEED_ROADS


def graph(vertices, edges):
    """Helper: edges are (u, v, w) undirected or (u, v, w, False) directed."""
    return build_adjacency_list(
        vertices, [Edge(e[0], e[1], e[2], e[3] if len(e) > 3 else True, i) for i, e in enumerate(edges)]
    )


class RouteAssertions(unittest.TestCase):
    def assertValidRoute(self, adjacency, result, expected_path, expected_total):
        self.assertTrue(result.found)
        self.assertEqual(result.path, expected_path)
        self.assertAlmostEqual(result.total_distance, expected_total)
        # total == sum of the edge weights actually used
        self.assertAlmostEqual(sum(s.weight for s in result.segments), expected_total)
        # every consecutive pair must be a real edge in the adjacency list
        for u, v in zip(result.path, result.path[1:]):
            self.assertIn(v, [n for n, _, _ in adjacency[u]], f"{u}->{v} is not an edge")


class DijkstraTests(RouteAssertions):
    # 1. A simple graph where the shortest route is obvious
    def test_simple_obvious_route(self):
        adj = graph("ABC", [("A", "B", 1), ("B", "C", 2)])
        self.assertValidRoute(adj, shortest_path(adj, "A", "C"), ["A", "B", "C"], 3)

    # 2. Fewest edges is not the least distance
    def test_fewest_edges_is_not_shortest(self):
        adj = graph("ABCD", [("A", "D", 10), ("A", "B", 2), ("B", "C", 2), ("C", "D", 2)])
        self.assertValidRoute(adj, shortest_path(adj, "A", "D"), ["A", "B", "C", "D"], 6)
        self.assertEqual(fewest_edges_path(adj, "A", "D"), ["A", "D"])

    # 3. Disconnected destination
    def test_disconnected_destination(self):
        adj = graph("ABCD", [("A", "B", 1), ("C", "D", 1)])
        result = shortest_path(adj, "A", "D")
        self.assertFalse(result.found)
        self.assertEqual(result.path, [])
        self.assertIsNone(result.total_distance)

    # 4. Source equals destination
    def test_source_equals_destination(self):
        adj = graph("AB", [("A", "B", 5)])
        self.assertValidRoute(adj, shortest_path(adj, "A", "A"), ["A"], 0)

    # 5. A graph with a cycle
    def test_graph_with_cycle(self):
        adj = graph("ABCD", [("A", "B", 1), ("B", "C", 1), ("C", "A", 1), ("C", "D", 4), ("B", "D", 6)])
        self.assertValidRoute(adj, shortest_path(adj, "A", "D"), ["A", "C", "D"], 5)

    # 6. Invalid source or destination
    def test_invalid_source_or_destination(self):
        adj = graph("AB", [("A", "B", 1)])
        with self.assertRaises(UnknownVertexError):
            shortest_path(adj, "Z", "B")
        with self.assertRaises(UnknownVertexError):
            shortest_path(adj, "A", "Z")

    # 7. Negative (and other invalid) weights are rejected before Dijkstra runs
    def test_invalid_weights_rejected(self):
        for bad in (-1, -0.5, math.inf, math.nan, None, "3", True):
            with self.subTest(weight=bad), self.assertRaises(InvalidWeightError):
                build_adjacency_list("AB", [Edge("A", "B", bad)])
        # a hand-built adjacency list with a negative weight is also rejected
        with self.assertRaises(InvalidWeightError):
            dijkstra({"A": [("B", -2.0, None)], "B": []}, "A")

    def test_zero_weight_is_allowed(self):
        adj = graph("ABC", [("A", "B", 0), ("B", "C", 1)])
        self.assertValidRoute(adj, shortest_path(adj, "A", "C"), ["A", "B", "C"], 1)

    # 8. A directed edge cannot be traversed backwards
    def test_directed_edge_one_way(self):
        adj = graph("AB", [("A", "B", 3, False)])
        self.assertValidRoute(adj, shortest_path(adj, "A", "B"), ["A", "B"], 3)
        self.assertFalse(shortest_path(adj, "B", "A").found)

    # 9. Multiple equal-cost shortest routes: accept either
    def test_equal_cost_routes(self):
        adj = graph("ABCD", [("A", "B", 1), ("B", "D", 1), ("A", "C", 1), ("C", "D", 1)])
        result = shortest_path(adj, "A", "D")
        self.assertIn(result.path, (["A", "B", "D"], ["A", "C", "D"]))
        self.assertValidRoute(adj, result, result.path, 2)

    # 10. A longer tentative route is replaced when a shorter one is found
    def test_longer_route_is_replaced(self):
        adj = graph("ABC", [("A", "C", 5), ("A", "B", 1), ("B", "C", 1)])
        result = shortest_path(adj, "A", "C")
        self.assertValidRoute(adj, result, ["A", "B", "C"], 2)
        relaxations_of_c = [
            r for step in result.details.steps for r in step.relaxations if r.neighbour == "C"
        ]
        self.assertEqual([(r.previous_distance, r.candidate_distance, r.updated)
                          for r in relaxations_of_c], [(INF, 5, True), (5, 2, True)])

    def test_reconstruct_path_unreached(self):
        self.assertEqual(reconstruct_path({"A": None, "B": None}, "A", "B"), [])


class SeedNetworkTests(RouteAssertions):
    """Results compared with the hand calculation in docs/project-report.md."""

    def setUp(self):
        self.vertices = [row[0] for row in SEED_LOCATIONS]
        self.edges = [Edge(u, v, w, b, i) for i, (u, v, w, b) in enumerate(SEED_ROADS)]
        self.adj = build_adjacency_list(self.vertices, self.edges)

    def test_hand_calculated_route_A_to_H(self):
        result = shortest_path(self.adj, "A", "H")
        self.assertValidRoute(self.adj, result, ["A", "F", "C", "E", "I", "H"], 14.0)

    def test_fewest_roads_route_is_longer(self):
        bfs = fewest_edges_path(self.adj, "A", "H")
        self.assertEqual(bfs, ["A", "B", "D", "H"])
        self.assertAlmostEqual(path_weight(self.adj, bfs), 15.0)

    def test_hand_calculated_distance_table_from_A(self):
        distances = dijkstra(self.adj, "A").distances
        expected = {"A": 0, "B": 4, "C": 5.5, "D": 6, "E": 9, "F": 2.5, "G": 7,
                    "H": 14, "I": 11, "J": 10, "K": INF, "L": INF}
        for vertex, value in expected.items():
            self.assertAlmostEqual(distances[vertex], value, msg=vertex)

    def test_one_way_road_changes_reverse_route(self):
        self.assertValidRoute(self.adj, shortest_path(self.adj, "B", "D"), ["B", "D"], 2.0)
        self.assertValidRoute(self.adj, shortest_path(self.adj, "D", "B"),
                              ["D", "C", "F", "A", "B"], 11.0)

    def test_disconnected_component(self):
        self.assertFalse(shortest_path(self.adj, "A", "K").found)
        self.assertValidRoute(self.adj, shortest_path(self.adj, "L", "K"), ["L", "K"], 2.0)

    def test_graph_properties(self):
        components, has_cycle = components_and_cycle(self.vertices, self.edges)
        self.assertTrue(has_cycle)
        self.assertEqual(len(components), 2)
        self.assertEqual(sorted(components[1]), ["K", "L"])
        deg = degrees(self.vertices, self.edges)
        self.assertEqual(deg["C"]["degree"], 5)
        self.assertEqual((deg["B"]["outDegree"], deg["B"]["inDegree"]), (2, 1))
        # Handshake lemma: sum of degrees = 2|E|
        self.assertEqual(sum(d["degree"] for d in deg.values()), 2 * len(self.edges))
