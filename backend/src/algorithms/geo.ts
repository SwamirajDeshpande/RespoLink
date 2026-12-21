/** Small, dependency-free geodesy helpers (WGS84 lat/lng in degrees). */

export interface LatLng {
  lat: number;
  lng: number;
}

const EARTH_RADIUS_M = 6_371_008.8;
const toRad = (d: number) => (d * Math.PI) / 180;

/** Great-circle ("straight-line") distance in metres. */
export function haversineM(a: LatLng, b: LatLng): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(s)));
}

/** Length of a polyline in metres. */
export function polylineLengthM(points: LatLng[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) total += haversineM(points[i - 1], points[i]);
  return total;
}

/**
 * Project point p onto segment a-b using a local equirectangular approximation
 * (accurate to centimetres over city-scale segments).
 * Returns the closest point, its fraction t ∈ [0, 1] along the segment and distance (m).
 */
export function projectOnSegment(p: LatLng, a: LatLng, b: LatLng): { point: LatLng; t: number; distanceM: number } {
  const kx = Math.cos(toRad((a.lat + b.lat) / 2));
  const ax = a.lng * kx, ay = a.lat;
  const bx = b.lng * kx, by = b.lat;
  const px = p.lng * kx, py = p.lat;
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy;
  let t = len2 === 0 ? 0 : ((px - ax) * dx + (py - ay) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  const point = { lat: a.lat + (b.lat - a.lat) * t, lng: a.lng + (b.lng - a.lng) * t };
  return { point, t, distanceM: haversineM(p, point) };
}

/** Closest position on a polyline: segment index, fraction, distance from p, and distance travelled along it. */
export function projectOnPolyline(p: LatLng, line: LatLng[]): { index: number; t: number; distanceM: number; alongM: number; point: LatLng } {
  if (line.length === 0) throw new Error('Empty polyline');
  if (line.length === 1) return { index: 0, t: 0, distanceM: haversineM(p, line[0]), alongM: 0, point: line[0] };
  let best = { index: 0, t: 0, distanceM: Infinity, alongM: 0, point: line[0] };
  let along = 0;
  for (let i = 0; i < line.length - 1; i++) {
    const segLen = haversineM(line[i], line[i + 1]);
    const proj = projectOnSegment(p, line[i], line[i + 1]);
    if (proj.distanceM < best.distanceM) {
      best = { index: i, t: proj.t, distanceM: proj.distanceM, alongM: along + segLen * proj.t, point: proj.point };
    }
    along += segLen;
  }
  return best;
}

/** Point at `distanceM` metres along a polyline (clamped to its ends). */
export function pointAlong(line: LatLng[], distanceM: number): { point: LatLng; heading: number; done: boolean } {
  let remaining = Math.max(0, distanceM);
  for (let i = 0; i < line.length - 1; i++) {
    const seg = haversineM(line[i], line[i + 1]);
    if (remaining <= seg && seg > 0) {
      const t = remaining / seg;
      return {
        point: { lat: line[i].lat + (line[i + 1].lat - line[i].lat) * t, lng: line[i].lng + (line[i + 1].lng - line[i].lng) * t },
        heading: bearingDeg(line[i], line[i + 1]),
        done: false,
      };
    }
    remaining -= seg;
  }
  const last = line[line.length - 1];
  const prev = line[line.length - 2] ?? last;
  return { point: last, heading: bearingDeg(prev, last), done: true };
}

export function bearingDeg(a: LatLng, b: LatLng): number {
  const y = Math.sin(toRad(b.lng - a.lng)) * Math.cos(toRad(b.lat));
  const x = Math.cos(toRad(a.lat)) * Math.sin(toRad(b.lat)) - Math.sin(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.cos(toRad(b.lng - a.lng));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

export function isValidLatLng(p: Partial<LatLng> | null | undefined): p is LatLng {
  return !!p && typeof p.lat === 'number' && typeof p.lng === 'number' && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180;
}
