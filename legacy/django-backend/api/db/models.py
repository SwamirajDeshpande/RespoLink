"""
SQLAlchemy ORM models.

Because these are SQLAlchemy (not Django ORM) models, the same code works
with SQLite, PostgreSQL, MySQL, ... - only DATABASE_URL changes.
"""

from __future__ import annotations

from sqlalchemy import Boolean, CheckConstraint, Float, ForeignKey, Integer, String
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column

LOCATION_TYPES = ("ambulance_base", "junction", "hospital", "incident", "landmark")


class Base(DeclarativeBase):
    pass


class Location(Base):
    """A vertex of the graph."""

    __tablename__ = "locations"

    id: Mapped[str] = mapped_column(String(20), primary_key=True)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    type: Mapped[str] = mapped_column(String(30), nullable=False, default="junction")
    x: Mapped[float | None] = mapped_column(Float, nullable=True)  # drawing position 0-100
    y: Mapped[float | None] = mapped_column(Float, nullable=True)

    def to_dict(self) -> dict:
        return {"id": self.id, "name": self.name, "type": self.type, "x": self.x, "y": self.y}


class Road(Base):
    """An edge of the graph. is_bidirectional=False means a one-way road."""

    __tablename__ = "roads"
    __table_args__ = (
        CheckConstraint("distance_km >= 0", name="ck_roads_distance_non_negative"),
        CheckConstraint("from_location_id <> to_location_id", name="ck_roads_no_self_loop"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    from_location_id: Mapped[str] = mapped_column(
        String(20), ForeignKey("locations.id", ondelete="CASCADE"), nullable=False
    )
    to_location_id: Mapped[str] = mapped_column(
        String(20), ForeignKey("locations.id", ondelete="CASCADE"), nullable=False
    )
    distance_km: Mapped[float] = mapped_column(Float, nullable=False)
    is_bidirectional: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "fromLocationId": self.from_location_id,
            "toLocationId": self.to_location_id,
            "distanceKm": self.distance_km,
            "isBidirectional": self.is_bidirectional,
        }
