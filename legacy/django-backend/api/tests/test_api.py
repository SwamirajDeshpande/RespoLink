"""API tests: run against a fresh in-memory SQLite database seeded with the demo network."""

import json

from django.test import SimpleTestCase

from api.db.engine import configure, session_scope
from api.db.seed_data import SEED_LOCATIONS, SEED_ROADS, seed_database


class ApiTestCase(SimpleTestCase):
    def setUp(self):
        configure("sqlite://")
        with session_scope() as session:
            seed_database(session)

    def post(self, url, body):
        return self.client.post(url, data=json.dumps(body), content_type="application/json")

    def route(self, source, destination):
        return self.post("/api/routes/shortest", {"sourceId": source, "destinationId": destination})


class LocationAndGraphTests(ApiTestCase):
    def test_get_locations(self):
        response = self.client.get("/api/locations")
        self.assertEqual(response.status_code, 200)
        ids = [loc["id"] for loc in response.json()["locations"]]
        self.assertEqual(ids, sorted(row[0] for row in SEED_LOCATIONS))

    def test_get_roads(self):
        roads = self.client.get("/api/roads").json()["roads"]
        self.assertEqual(len(roads), len(SEED_ROADS))
        one_way = [r for r in roads if not r["isBidirectional"]]
        self.assertEqual([(r["fromLocationId"], r["toLocationId"]) for r in one_way], [("B", "D")])

    def test_graph_properties(self):
        props = self.client.get("/api/graph").json()["properties"]
        self.assertEqual(props["vertexCount"], 12)
        self.assertEqual(props["edgeCount"], 19)
        self.assertFalse(props["isConnected"])
        self.assertTrue(props["hasCycle"])
        matrix = props["adjacencyMatrix"]
        b, d = matrix["order"].index("B"), matrix["order"].index("D")
        self.assertEqual(matrix["matrix"][b][d], 2.0)
        self.assertIsNone(matrix["matrix"][d][b])  # one-way road


class ShortestRouteTests(ApiTestCase):
    def test_valid_route(self):
        response = self.route("A", "H")
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertTrue(data["found"])
        self.assertEqual([p["id"] for p in data["path"]], ["A", "F", "C", "E", "I", "H"])
        self.assertEqual(data["path"][0]["name"], "Ambulance Base")
        self.assertAlmostEqual(data["totalDistanceKm"], 14.0)
        self.assertAlmostEqual(sum(s["distanceKm"] for s in data["segments"]), 14.0)
        self.assertEqual(data["fewestRoadsRoute"]["roadCount"], 3)
        self.assertAlmostEqual(data["fewestRoadsRoute"]["totalDistanceKm"], 15.0)
        self.assertEqual(data["steps"][0]["current"], "A")
        self.assertEqual(data["steps"][-1]["current"], "H")

    def test_disconnected_is_not_an_error(self):
        response = self.route("A", "K")
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertFalse(data["found"])
        self.assertEqual(data["path"], [])
        self.assertIn("No route found", data["message"])

    def test_same_source_and_destination(self):
        data = self.route("C", "C").json()
        self.assertTrue(data["found"])
        self.assertEqual([p["id"] for p in data["path"]], ["C"])
        self.assertEqual(data["totalDistanceKm"], 0)

    def test_missing_field(self):
        response = self.post("/api/routes/shortest", {"sourceId": "A"})
        self.assertEqual(response.status_code, 400)
        self.assertIn("destinationId", response.json()["error"])

    def test_malformed_json(self):
        response = self.client.post("/api/routes/shortest", data="{not json",
                                    content_type="application/json")
        self.assertEqual(response.status_code, 400)

    def test_unknown_location(self):
        response = self.route("A", "ZZ")
        self.assertEqual(response.status_code, 404)

    def test_wrong_method(self):
        self.assertEqual(self.client.get("/api/routes/shortest").status_code, 405)

    def test_adding_road_changes_route(self):
        self.assertEqual(self.post("/api/roads", {
            "fromLocationId": "A", "toLocationId": "H", "distanceKm": 10}).status_code, 201)
        data = self.route("A", "H").json()
        self.assertEqual([p["id"] for p in data["path"]], ["A", "H"])
        self.assertAlmostEqual(data["totalDistanceKm"], 10.0)

    def test_deleting_road_changes_route(self):
        roads = self.client.get("/api/roads").json()["roads"]
        e_to_i = next(r for r in roads if {r["fromLocationId"], r["toLocationId"]} == {"E", "I"})
        self.assertEqual(self.client.delete(f"/api/roads/{e_to_i['id']}").status_code, 200)
        data = self.route("A", "H").json()
        # next best: A-F-C-I-H = 2.5 + 3 + 6 + 3 = 14.5
        self.assertEqual([p["id"] for p in data["path"]], ["A", "F", "C", "I", "H"])
        self.assertAlmostEqual(data["totalDistanceKm"], 14.5)


class ManagementTests(ApiTestCase):
    def test_road_validation(self):
        cases = [
            ({"fromLocationId": "A", "toLocationId": "E", "distanceKm": -3}, 400),
            ({"fromLocationId": "A", "toLocationId": "E", "distanceKm": "5"}, 400),
            ({"fromLocationId": "A", "toLocationId": "E"}, 400),
            ({"fromLocationId": "A", "toLocationId": "A", "distanceKm": 1}, 400),
            ({"fromLocationId": "A", "toLocationId": "ZZ", "distanceKm": 1}, 400),
            ({"fromLocationId": "A", "toLocationId": "B", "distanceKm": 1}, 409),  # duplicate
            ({"fromLocationId": "D", "toLocationId": "B", "distanceKm": 2,
              "isBidirectional": False}, 201),  # opposite one-way is allowed
        ]
        for body, status in cases:
            with self.subTest(body=body):
                self.assertEqual(self.post("/api/roads", body).status_code, status)

    def test_location_crud(self):
        created = self.post("/api/locations", {"id": "M", "name": "Fire Station", "type": "landmark",
                                               "x": 50, "y": 50})
        self.assertEqual(created.status_code, 201)
        self.assertEqual(self.post("/api/locations", {"id": "M", "name": "Dup"}).status_code, 409)
        self.assertEqual(self.post("/api/locations", {"id": "N!", "name": "x"}).status_code, 400)
        self.assertEqual(self.post("/api/locations", {"id": "N", "name": "x", "type": "castle"}).status_code, 400)

        updated = self.client.put("/api/locations/M", data=json.dumps({"name": "Fire Station 2"}),
                                  content_type="application/json")
        self.assertEqual(updated.json()["name"], "Fire Station 2")

        deleted = self.client.delete("/api/locations/C").json()
        self.assertEqual(deleted["removedRoads"], 5)
        self.assertEqual(self.client.delete("/api/locations/C").status_code, 404)
        # with C gone, A -> H must avoid C
        data = self.route("A", "H").json()
        self.assertNotIn("C", [p["id"] for p in data["path"]])
        self.assertAlmostEqual(data["totalDistanceKm"], 15.0)

    def test_reset(self):
        self.client.delete("/api/locations/A")
        response = self.post("/api/graph/reset", {})
        self.assertEqual(response.json()["properties"]["vertexCount"], 12)
