/**
 * Simulated traffic model (DEMONSTRATION ONLY — not real traffic data).
 *
 * A snapshot is defined by a small set of parameters. From these, a
 * deterministic speed factor f ∈ [0.15, 1] is generated for every road edge:
 *
 *   f(e) = classBase(roadClass(e)) × (1 − jitter × h(seed, e)) × Π hotspotFactor(e)
 *
 * where h is a hash in [0, 1). Because the result depends only on the
 * parameters, every route calculation tagged with snapshot N is reproducible.
 */
import { haversineM, type LatLng } from '../../algorithms/geo';

export type TrafficPreset = 'FREE_FLOW' | 'LIGHT' | 'MODERATE' | 'PEAK';

export interface Hotspot extends LatLng {
  radiusM: number;
  /** Speed factor inside the hotspot (e.g. 0.3 = 30% of free-flow speed). */
  factor: number;
  label?: string;
}

export interface SimulatedTrafficParams {
  preset: TrafficPreset;
  seed: number;
  jitter: number;
  hotspots: Hotspot[];
}

const MAJOR = new Set(['motorway', 'trunk', 'primary', 'secondary', 'motorway_link', 'trunk_link', 'primary_link', 'secondary_link']);

/** Base speed factor per preset for major vs minor roads. */
const PRESETS: Record<TrafficPreset, { major: number; minor: number; jitter: number }> = {
  FREE_FLOW: { major: 1, minor: 1, jitter: 0 },
  LIGHT: { major: 0.9, minor: 0.95, jitter: 0.1 },
  MODERATE: { major: 0.7, minor: 0.85, jitter: 0.2 },
  PEAK: { major: 0.45, minor: 0.7, jitter: 0.3 },
};

export function presetForHour(hour: number): TrafficPreset {
  if ((hour >= 8 && hour < 11) || (hour >= 17 && hour < 21)) return 'PEAK';
  if (hour >= 7 && hour < 22) return 'MODERATE';
  return 'LIGHT';
}

/** FNV-1a hash of seed + key, mapped to [0, 1). */
export function hash01(seed: number, key: string): number {
  let h = 2166136261 ^ seed;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296;
}

export function defaultParams(preset: TrafficPreset, seed = Date.now() % 100000, hotspots: Hotspot[] = []): SimulatedTrafficParams {
  return { preset, seed, jitter: PRESETS[preset].jitter, hotspots };
}

export interface EdgeForTraffic {
  id: string;
  roadClass: string;
  midpoint: LatLng;
}

export function generateFactors(edges: Iterable<EdgeForTraffic>, params: SimulatedTrafficParams): Map<string, number> {
  const preset = PRESETS[params.preset];
  const factors = new Map<string, number>();
  for (const e of edges) {
    let f = MAJOR.has(e.roadClass) ? preset.major : preset.minor;
    f *= 1 - params.jitter * hash01(params.seed, e.id);
    for (const h of params.hotspots) {
      const d = haversineM(e.midpoint, h);
      if (d <= h.radiusM) {
        // Strongest congestion at the centre, fading linearly to the edge of the hotspot.
        const strength = 1 - d / h.radiusM;
        f *= 1 - (1 - h.factor) * (0.4 + 0.6 * strength);
      }
    }
    f = Math.max(0.15, Math.min(1, Math.round(f * 1000) / 1000));
    if (f < 1) factors.set(e.id, f);
  }
  return factors;
}
