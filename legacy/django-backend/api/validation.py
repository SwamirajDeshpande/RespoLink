"""
Request validation.

Each rule is a simple predicate (propositional logic). A request is accepted
only when the conjunction of all predicates is true, e.g. for a route:

    valid(req) = has(sourceId) AND has(destinationId)
                 AND exists(sourceId) AND exists(destinationId)
"""

from __future__ import annotations

import math
import re

from .db.models import LOCATION_TYPES


class ApiError(Exception):
    status = 400

    def __init__(self, message: str, status: int | None = None):
        super().__init__(message)
        self.message = message
        if status is not None:
            self.status = status


class BadRequest(ApiError):
    status = 400


class NotFound(ApiError):
    status = 404


class Conflict(ApiError):
    status = 409


ID_PATTERN = re.compile(r"^[A-Za-z0-9_-]{1,20}$")


def require_object(data: object) -> dict:
    if not isinstance(data, dict):
        raise BadRequest("Request body must be a JSON object.")
    return data


def require_text(data: dict, key: str, max_length: int = 100) -> str:
    value = data.get(key)
    if not isinstance(value, str) or not value.strip():
        raise BadRequest(f"'{key}' is required and must be a non-empty string.")
    value = value.strip()
    if len(value) > max_length:
        raise BadRequest(f"'{key}' must be at most {max_length} characters.")
    return value


def require_location_id(data: dict, key: str) -> str:
    value = require_text(data, key, max_length=20)
    if not ID_PATTERN.match(value):
        raise BadRequest(f"'{key}' may only contain letters, digits, '_' or '-'.")
    return value


def is_real_number(value: object) -> bool:
    return (
        isinstance(value, (int, float))
        and not isinstance(value, bool)
        and math.isfinite(value)
    )


def require_non_negative_number(data: dict, key: str) -> float:
    value = data.get(key)
    if not is_real_number(value):
        raise BadRequest(f"'{key}' is required and must be a finite number.")
    if value < 0:
        raise BadRequest(f"'{key}' must be non-negative (Dijkstra needs w(u, v) >= 0).")
    return float(value)


def optional_coordinate(data: dict, key: str) -> float | None:
    value = data.get(key)
    if value is None:
        return None
    if not is_real_number(value) or not 0 <= value <= 100:
        raise BadRequest(f"'{key}' must be a number between 0 and 100.")
    return float(value)


def location_type(data: dict, default: str = "junction") -> str:
    value = data.get("type", default)
    if value not in LOCATION_TYPES:
        raise BadRequest(f"'type' must be one of: {', '.join(LOCATION_TYPES)}.")
    return value


def optional_bool(data: dict, key: str, default: bool) -> bool:
    value = data.get(key, default)
    if not isinstance(value, bool):
        raise BadRequest(f"'{key}' must be true or false.")
    return value
