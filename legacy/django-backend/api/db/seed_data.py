"""
Seed dataset - a FICTIONAL demonstration road network.

All names and distances are invented for academic demonstration only.
This is not real map data and must not be used for real emergency decisions.

Design goals (from the project brief):
  * several routes exist between A (Ambulance Base) and H (City Hospital);
  * the route with the FEWEST roads is NOT the SHORTEST one:
        A -> B -> D -> H          3 roads, 15.0 km
        A -> F -> C -> E -> I -> H 5 roads, 14.0 km   <- Dijkstra's answer
  * the graph contains cycles, e.g. A - F - C - A;
  * B -> D is a ONE-WAY road (directed edge);
  * K and L form a separate component (no route to/from the main network).
"""

from __future__ import annotations

from sqlalchemy import delete
from sqlalchemy.orm import Session

from .models import Location, Road

SEED_LOCATIONS = [
    # id, name, type, x, y   (x, y are drawing positions on a 0-100 grid)
    ("A", "Ambulance Base", "ambulance_base", 6, 50),
    ("B", "North Junction", "junction", 26, 12),
    ("C", "Central Junction", "junction", 42, 48),
    ("D", "Market Junction", "junction", 55, 14),
    ("E", "East Junction", "junction", 64, 48),
    ("F", "West Junction", "junction", 22, 80),
    ("G", "Residential Area", "landmark", 46, 90),
    ("H", "City Hospital", "hospital", 94, 30),
    ("I", "Incident Location", "incident", 78, 72),
    ("J", "Alternate Hospital", "hospital", 90, 92),
    ("K", "Hill Clinic", "hospital", 88, 6),
    ("L", "Lake Village", "landmark", 74, 6),
]

SEED_ROADS = [
    # from, to, distance_km, is_bidirectional
    ("A", "B", 4.0, True),
    ("A", "F", 2.5, True),
    ("A", "C", 7.0, True),
    ("B", "D", 2.0, False),  # one-way road: B -> D only
    ("F", "C", 3.0, True),
    ("F", "G", 4.5, True),
    ("C", "D", 1.5, True),
    ("C", "E", 3.5, True),
    ("D", "E", 4.0, True),
    ("C", "I", 6.0, True),
    ("E", "I", 2.0, True),
    ("G", "I", 5.0, True),
    ("I", "H", 3.0, True),
    ("E", "H", 6.5, True),
    ("D", "H", 9.0, True),
    ("G", "J", 3.0, True),
    ("I", "J", 4.0, True),
    ("H", "J", 5.5, True),
    ("L", "K", 2.0, True),  # disconnected component {K, L}
]


def seed_database(session: Session) -> None:
    """Replace all data with the demo network."""
    session.execute(delete(Road))
    session.execute(delete(Location))
    session.flush()
    session.add_all(
        Location(id=i, name=n, type=t, x=x, y=y) for i, n, t, x, y in SEED_LOCATIONS
    )
    session.flush()
    session.add_all(
        Road(from_location_id=u, to_location_id=v, distance_km=d, is_bidirectional=b)
        for u, v, d, b in SEED_ROADS
    )
