/**
 * Optional external traffic-aware ETA (Mapbox Directions API, `driving-traffic` profile).
 *
 * IMPORTANT: Mapbox returns a complete route + duration, not per-segment speeds
 * that map onto our OSM graph edges. We therefore DO NOT feed it into Dijkstra.
 * It is used only as an independent comparison ETA, shown separately and
 * labelled with its source and timestamp. Requires MAPBOX_TOKEN (server-side only).
 */
import { config } from '../../config';
import type { LatLng } from '../../algorithms/geo';

export interface ExternalEta {
  provider: 'mapbox';
  profile: 'driving-traffic';
  durationS: number;
  distanceM: number;
  fetchedAt: string;
}

export function isExternalTrafficConfigured(): boolean {
  return Boolean(config.mode.mapboxToken);
}

export async function fetchExternalEta(from: LatLng, to: LatLng): Promise<ExternalEta | null> {
  if (!config.mode.mapboxToken) return null;
  const coords = `${from.lng},${from.lat};${to.lng},${to.lat}`;
  const url = `https://api.mapbox.com/directions/v5/mapbox/driving-traffic/${coords}?overview=false&access_token=${encodeURIComponent(config.mode.mapboxToken)}`;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return null;
    const body = (await res.json()) as { routes?: { duration: number; distance: number }[] };
    const r = body.routes?.[0];
    if (!r) return null;
    return { provider: 'mapbox', profile: 'driving-traffic', durationS: r.duration, distanceM: r.distance, fetchedAt: new Date().toISOString() };
  } catch {
    return null;
  }
}
