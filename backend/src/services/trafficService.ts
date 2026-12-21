/**
 * Traffic snapshots: the single source of edge-weight adjustments for Dijkstra.
 * Each route calculation records the snapshot id it used, so results are reproducible.
 */
import { config } from '../config';
import { getDb, parseJson } from '../db/database';
import { defaultParams, generateFactors, presetForHour, type Hotspot, type SimulatedTrafficParams, type TrafficPreset } from '../integrations/traffic/simulatedTraffic';
import { isExternalTrafficConfigured } from '../integrations/traffic/mapboxComparison';
import { realtime } from '../sockets/realtime';
import { audit } from './audit';
import { domainEvents } from './events';
import { routingEngine } from './routingEngine';

export interface TrafficSnapshotView {
  id: number;
  source: 'SIMULATED' | 'FREE_FLOW' | 'EXTERNAL';
  label: string;
  params: SimulatedTrafficParams | Record<string, never>;
  createdAt: string;
  congestedEdgeCount: number;
}

function view(row: ReturnType<typeof getActiveRow>): TrafficSnapshotView | null {
  if (!row) return null;
  return {
    id: row.id,
    source: row.source,
    label: row.label,
    params: parseJson(row.params_json, {}),
    createdAt: row.created_at,
    congestedEdgeCount: routingEngine.trafficFactors.size,
  };
}

function getActiveRow() {
  return getDb().get('SELECT * FROM traffic_snapshots WHERE is_active = 1');
}

function edgesForTraffic() {
  return [...routingEngine.edges.entries()].map(([id, e]) => ({ id, roadClass: e.roadClass, midpoint: routingEngine.edgeMidpoint(id) }));
}

/** Apply the active snapshot to the in-memory graph (called on startup). */
export function loadActiveTraffic(): void {
  const row = getActiveRow();
  if (!row || row.source === 'FREE_FLOW' || config.mode.traffic === 'none') {
    routingEngine.applyTrafficFactors(row?.id ?? null, new Map());
    return;
  }
  const params = parseJson<SimulatedTrafficParams>(row.params_json, defaultParams('FREE_FLOW'));
  routingEngine.applyTrafficFactors(row.id, generateFactors(edgesForTraffic(), params));
}

export function createTrafficSnapshot(input: { preset: TrafficPreset | 'TIME_OF_DAY'; hotspots?: Hotspot[]; label?: string; seed?: number }, actorUserId: number | null): TrafficSnapshotView {
  const db = getDb();
  const preset: TrafficPreset = input.preset === 'TIME_OF_DAY' ? presetForHour(new Date().getHours()) : input.preset;
  const params = defaultParams(preset, input.seed, input.hotspots ?? []);
  const source = preset === 'FREE_FLOW' && !params.hotspots.length ? 'FREE_FLOW' : 'SIMULATED';
  const label = input.label?.trim() || `Simulated ${preset.toLowerCase().replace('_', ' ')} traffic${params.hotspots.length ? ` + ${params.hotspots.length} incident hotspot(s)` : ''}`;

  const id = db.tx(() => {
    db.run('UPDATE traffic_snapshots SET is_active = 0 WHERE is_active = 1');
    return db.run('INSERT INTO traffic_snapshots (source, label, params_json, is_active, created_by) VALUES (?, ?, ?, 1, ?)', [
      source,
      label,
      JSON.stringify(params),
      actorUserId,
    ]).lastInsertRowid;
  });
  const factors = config.mode.traffic === 'none' ? new Map<string, number>() : generateFactors(edgesForTraffic(), params);
  routingEngine.applyTrafficFactors(id, factors);
  audit(actorUserId, 'TRAFFIC_SNAPSHOT_CREATED', 'traffic_snapshot', id, { preset, hotspots: params.hotspots.length, congestedEdges: factors.size });

  const snapshot = getActiveTraffic()!;
  realtime.toAdmins('traffic:updated', snapshot);
  domainEvents.emitEvent('traffic:changed', { snapshotId: id });
  return snapshot;
}

export function getActiveTraffic(): TrafficSnapshotView | null {
  return view(getActiveRow());
}

/** Congested edges for the map overlay (simulated data is labelled by the caller). */
export function congestedEdges(maxFactor = 0.75): { id: string; factor: number; geometry: [number, number][] }[] {
  const out: { id: string; factor: number; geometry: [number, number][] }[] = [];
  for (const [id, factor] of routingEngine.trafficFactors) {
    if (factor > maxFactor) continue;
    const e = routingEngine.edges.get(id);
    if (!e) continue;
    out.push({ id, factor, geometry: e.geometry.map((p) => [p.lat, p.lng]) });
  }
  return out;
}

export function trafficStatus() {
  const active = getActiveTraffic();
  return {
    mode: config.mode.traffic,
    snapshot: active,
    isSimulated: active?.source === 'SIMULATED',
    externalComparisonAvailable: isExternalTrafficConfigured(),
    note:
      config.mode.traffic === 'simulated'
        ? 'Traffic speeds are SIMULATED for demonstration. They are not live traffic measurements.'
        : 'Routing uses free-flow road speeds (no traffic adjustment).',
  };
}
