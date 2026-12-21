"""
REST API views (plain Django + JsonResponse).

Error convention (all errors are JSON: {"error": "<message>"}):
    400 Bad Request   - malformed JSON, missing fields, invalid values
    404 Not Found     - a location/road id in the URL or route request does not exist
    405 Method Not Allowed
    409 Conflict      - duplicate location id or duplicate road
    500 Internal error - unexpected failure (no stack trace is exposed)

A valid route request between two disconnected locations is NOT an error:
it returns 200 with "found": false.
"""

from __future__ import annotations

import json
import logging
from functools import wraps

from django.http import HttpRequest, JsonResponse

from .algorithms.dijkstra import GraphError
from .db.engine import session_scope
from .db.models import Location, Road
from .db.seed_data import seed_database
from .services import graph_service as service
from .validation import (
    ApiError,
    BadRequest,
    NotFound,
    location_type,
    optional_bool,
    optional_coordinate,
    require_location_id,
    require_non_negative_number,
    require_object,
    require_text,
)

logger = logging.getLogger(__name__)


def api_view(*methods: str):
    """Restrict HTTP methods and turn exceptions into consistent JSON errors."""

    def decorator(func):
        @wraps(func)
        def wrapper(request: HttpRequest, *args, **kwargs):
            if request.method not in methods:
                return JsonResponse({"error": f"Method {request.method} not allowed."}, status=405)
            try:
                return func(request, *args, **kwargs)
            except ApiError as exc:
                return JsonResponse({"error": exc.message}, status=exc.status)
            except GraphError as exc:
                return JsonResponse({"error": str(exc)}, status=400)
            except Exception:  # never leak stack traces to the client
                logger.exception("Unexpected error in %s", func.__name__)
                return JsonResponse({"error": "Internal server error."}, status=500)

        return wrapper

    return decorator


def read_json(request: HttpRequest) -> dict:
    try:
        data = json.loads(request.body or b"{}")
    except (json.JSONDecodeError, UnicodeDecodeError):
        raise BadRequest("Request body is not valid JSON.")
    return require_object(data)


# --------------------------------------------------------------------------
# Route calculation (the core feature)
# --------------------------------------------------------------------------
@api_view("POST")
def shortest_route(request):
    data = read_json(request)
    source_id = require_text(data, "sourceId", max_length=20)
    destination_id = require_text(data, "destinationId", max_length=20)
    with session_scope() as session:
        return JsonResponse(service.find_shortest_route(session, source_id, destination_id))


# --------------------------------------------------------------------------
# Graph
# --------------------------------------------------------------------------
@api_view("GET")
def graph(request):
    with session_scope() as session:
        return JsonResponse(service.graph_overview(session))


@api_view("POST")
def reset_graph(request):
    with session_scope() as session:
        seed_database(session)
    with session_scope() as session:
        return JsonResponse(service.graph_overview(session))


# --------------------------------------------------------------------------
# Locations (vertices)
# --------------------------------------------------------------------------
@api_view("GET", "POST")
def locations(request):
    with session_scope() as session:
        if request.method == "GET":
            rows = session.query(Location).order_by(Location.id).all()
            return JsonResponse({"locations": [loc.to_dict() for loc in rows]})

        data = read_json(request)
        location = service.create_location(session, {
            "id": require_location_id(data, "id"),
            "name": require_text(data, "name"),
            "type": location_type(data),
            "x": optional_coordinate(data, "x"),
            "y": optional_coordinate(data, "y"),
        })
        return JsonResponse(location.to_dict(), status=201)


@api_view("PUT", "DELETE")
def location_detail(request, location_id: str):
    with session_scope() as session:
        if request.method == "DELETE":
            removed = service.delete_location(session, location_id)
            return JsonResponse({"deleted": location_id, "removedRoads": removed})

        location = service.get_location(session, location_id)
        data = read_json(request)
        if "name" in data:
            location.name = require_text(data, "name")
        if "type" in data:
            location.type = location_type(data)
        if "x" in data:
            location.x = optional_coordinate(data, "x")
        if "y" in data:
            location.y = optional_coordinate(data, "y")
        return JsonResponse(location.to_dict())


# --------------------------------------------------------------------------
# Roads (edges)
# --------------------------------------------------------------------------
@api_view("GET", "POST")
def roads(request):
    with session_scope() as session:
        if request.method == "GET":
            rows = session.query(Road).order_by(Road.id).all()
            return JsonResponse({"roads": [r.to_dict() for r in rows]})

        data = read_json(request)
        road = service.create_road(
            session,
            require_text(data, "fromLocationId", max_length=20),
            require_text(data, "toLocationId", max_length=20),
            require_non_negative_number(data, "distanceKm"),
            optional_bool(data, "isBidirectional", default=True),
        )
        return JsonResponse(road.to_dict(), status=201)


@api_view("DELETE")
def road_detail(request, road_id: int):
    with session_scope() as session:
        road = session.get(Road, road_id)
        if road is None:
            raise NotFound(f"Road #{road_id} does not exist.")
        session.delete(road)
        return JsonResponse({"deleted": road_id})
