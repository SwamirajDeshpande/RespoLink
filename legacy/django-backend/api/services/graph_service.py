"""
Graph service: loads the network from the database, turns it into the
mathematical graph G = (V, E) and calls the pure algorithms.
"""

from __future__ import annotations

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from ..algorithms import graph_properties as props
from ..algorithms.dijkstra import (
    INF,
    AdjacencyList,
    Edge,
    build_adjacency_list,
    shortest_path,
)
from ..db.models import Location, Road
from ..validation import BadRequest, Conflict, NotFound


# --------------------------------------------------------------------------
# Loading the graph
# --------------------------------------------------------------------------
def load_graph(session: Session) -> tuple[list[Location], list[Road], list[Edge], AdjacencyList]:
    locations = list(session.scalars(select(Location).order_by(Location.id)))
    roads = list(session.scalars(select(Road).order_by(Road.id)))
    edges = [
        Edge(r.from_location_id, r.to_location_id, r.distance_km, r.is_bidirectional, r.id)
        for r in roads
    ]
    adjacency = build_adjacency_list([loc.id for loc in locations], edges)
    return locations, roads, edges, adjacency


def _num(value: float) -> float | None:
    """JSON has no infinity: send None (shown as the symbol infinity in the UI)."""
    return None if value == INF else round(value, 6)


# --------------------------------------------------------------------------
# Shortest route
# --------------------------------------------------------------------------
def find_shortest_route(session: Session, source_id: str, destination_id: str) -> dict:
    locations, _roads, _edges, adjacency = load_graph(session)
    names = {loc.id: loc.name for loc in locations}
    for label, loc_id in (("Source", source_id), ("Destination", destination_id)):
        if loc_id not in names:
            raise NotFound(f"{label} location '{loc_id}' does not exist.")

    result = shortest_path(adjacency, source_id, destination_id)
    details = result.details

    steps = [
        {
            "number": s.number,
            "current": s.current,
            "currentDistance": _num(s.current_distance),
            "relaxations": [
                {
                    "neighbour": r.neighbour,
                    "edgeWeight": r.edge_weight,
                    "previousDistance": _num(r.previous_distance),
                    "candidateDistance": _num(r.candidate_distance),
                    "updated": r.updated,
                    "roadId": r.edge_id,
                }
                for r in s.relaxations
            ],
            "distances": {v: _num(d) for v, d in s.distances.items()},
            "predecessors": s.predecessors,
            "predecessorRoads": s.predecessor_edges,
            "visited": s.visited,
        }
        for s in details.steps
    ]

    response = {
        "found": result.found,
        "sourceId": source_id,
        "destinationId": destination_id,
        "weightType": "distance",
        "path": [{"id": v, "name": names[v]} for v in result.path],
        "segments": [
            {"fromId": s.source, "toId": s.target, "distanceKm": s.weight, "roadId": s.edge_id}
            for s in result.segments
        ],
        "totalDistanceKm": _num(result.total_distance) if result.found else None,
        "visitedOrder": details.visited_order,
        "steps": steps,
        "message": (
            f"Shortest route found: {len(result.path) - 1} road(s)."
            if result.found
            else f"No route found from {names[source_id]} to {names[destination_id]}: "
            "they are not connected in this network."
        ),
    }

    # Comparison: a route with the fewest roads (BFS ignores weights).
    if result.found:
        bfs_path = props.fewest_edges_path(adjacency, source_id, destination_id)
        response["fewestRoadsRoute"] = {
            "path": [{"id": v, "name": names[v]} for v in bfs_path],
            "roadCount": len(bfs_path) - 1,
            "totalDistanceKm": round(props.path_weight(adjacency, bfs_path), 6),
        }
    else:
        response["fewestRoadsRoute"] = None
    return response


# --------------------------------------------------------------------------
# Graph data + properties for the "Graph Theory" view
# --------------------------------------------------------------------------
def graph_overview(session: Session) -> dict:
    locations, roads, edges, adjacency = load_graph(session)
    vertex_ids = [loc.id for loc in locations]
    components, has_cycle = props.components_and_cycle(vertex_ids, edges)
    return {
        "locations": [loc.to_dict() for loc in locations],
        "roads": [r.to_dict() for r in roads],
        "properties": {
            "vertexCount": len(vertex_ids),
            "edgeCount": len(edges),
            "oneWayCount": sum(1 for e in edges if not e.bidirectional),
            "degrees": props.degrees(vertex_ids, edges),
            "components": components,
            "isConnected": len(components) <= 1,
            "hasCycle": has_cycle,
            "adjacencyList": {
                u: [{"to": v, "weight": w, "roadId": rid} for v, w, rid in nbrs]
                for u, nbrs in adjacency.items()
            },
            "adjacencyMatrix": {
                "order": vertex_ids,
                "matrix": props.adjacency_matrix(vertex_ids, adjacency),
            },
        },
    }


# --------------------------------------------------------------------------
# Management (CRUD)
# --------------------------------------------------------------------------
def get_location(session: Session, location_id: str) -> Location:
    location = session.get(Location, location_id)
    if location is None:
        raise NotFound(f"Location '{location_id}' does not exist.")
    return location


def create_location(session: Session, data: dict) -> Location:
    if session.get(Location, data["id"]) is not None:
        raise Conflict(f"Location id '{data['id']}' is already used.")
    location = Location(**data)
    session.add(location)
    session.flush()
    return location


def delete_location(session: Session, location_id: str) -> int:
    """Delete a vertex and every edge incident to it. Returns removed road count."""
    location = get_location(session, location_id)
    incident = list(session.scalars(select(Road).where(
        or_(Road.from_location_id == location_id, Road.to_location_id == location_id)
    )))
    for road in incident:
        session.delete(road)
    session.flush()
    session.delete(location)
    return len(incident)


def create_road(session: Session, u: str, v: str, distance: float, bidirectional: bool) -> Road:
    if u == v:
        raise BadRequest("A road must connect two different locations (no self-loops).")
    for loc_id in (u, v):
        if session.get(Location, loc_id) is None:
            raise BadRequest(f"Location '{loc_id}' does not exist.")

    # Avoid accidental duplicates: the only allowed parallel roads are two
    # one-way roads in opposite directions.
    existing = session.scalars(select(Road).where(or_(
        (Road.from_location_id == u) & (Road.to_location_id == v),
        (Road.from_location_id == v) & (Road.to_location_id == u),
    )))
    for road in existing:
        same_direction = road.from_location_id == u
        if road.is_bidirectional or bidirectional or same_direction:
            raise Conflict(f"A road between '{u}' and '{v}' already exists (road #{road.id}).")

    road = Road(from_location_id=u, to_location_id=v, distance_km=distance,
                is_bidirectional=bidirectional)
    session.add(road)
    session.flush()
    return road
