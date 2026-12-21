/**
 * OpenStreetMap road-network extraction.
 *
 * Downloads drivable roads inside a bounding box from the Overpass API and
 * converts them into an intersection graph G = (V, E):
 *   - V: OSM nodes that are junctions (shared by 2+ ways) or way end points
 *   - E: road pieces between consecutive junctions, keeping the full
 *        real-world geometry so the route can be drawn accurately on the map
 *
 * Usage:
 *   npm run import:osm -- --name pune-vit --bbox 18.420,73.815,18.530,73.920   (default: centred on VIT Pune, Bibwewadi)
 *   npm run import:osm -- --name my-city --bbox S,W,N,E --raw path/to/overpass.json   (offline)
 *
 * Data © OpenStreetMap contributors, available under the Open Database License (ODbL).
 */
import fs from 'node:fs';
import path from 'node:path';
import { REPO_ROOT } from '../src/config';
import { haversineM, type LatLng } from '../src/algorithms/geo';

interface OverpassWay {
  type: 'way';
  id: number;
  nodes: number[];
  geometry: { lat: number; lon: number }[];
  tags?: Record<string, string>;
}

const DRIVABLE = [
  'motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street',
  'motorway_link', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link',
];

/** Default free-flow urban speeds (km/h) when OSM has no usable maxspeed tag. Documented in docs/algorithm-explanation.md. */
const DEFAULT_SPEED_KMPH: Record<string, number> = {
  motorway: 60, trunk: 45, primary: 40, secondary: 35, tertiary: 30, unclassified: 25, residential: 20, living_street: 10,
  motorway_link: 40, trunk_link: 35, primary_link: 30, secondary_link: 28, tertiary_link: 25,
};

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

function parseSpeed(tags: Record<string, string>, highway: string): number {
  const raw = tags.maxspeed;
  if (raw) {
    const m = /^(\d+(?:\.\d+)?)\s*(mph)?$/i.exec(raw.trim());
    if (m) {
      const v = Number(m[1]) * (m[2] ? 1.609 : 1);
      // Posted limits are upper bounds; urban free-flow is usually lower, so cap at the class default + 20.
      if (v > 0) return Math.min(v, (DEFAULT_SPEED_KMPH[highway] ?? 25) + 20);
    }
  }
  return DEFAULT_SPEED_KMPH[highway] ?? 25;
}

function onewayOf(tags: Record<string, string>, highway: string): 'no' | 'forward' | 'backward' {
  const v = (tags.oneway ?? '').toLowerCase();
  if (v === 'yes' || v === 'true' || v === '1') return 'forward';
  if (v === '-1' || v === 'reverse') return 'backward';
  if (v === 'no') return 'no';
  if (tags.junction === 'roundabout' || tags.junction === 'circular' || highway === 'motorway') return 'forward';
  return 'no';
}

async function fetchOverpass(bbox: [number, number, number, number]): Promise<{ elements: OverpassWay[]; osm3s?: { timestamp_osm_base?: string } }> {
  const [s, w, n, e] = bbox;
  const query = `[out:json][timeout:120];
way["highway"~"^(${DRIVABLE.join('|')})$"]["access"!~"^(private|no)$"]["motor_vehicle"!~"^(private|no)$"](${s},${w},${n},${e});
out geom;`;
  const endpoints = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];
  for (const url of endpoints) {
    try {
      console.log(`Querying ${url} ...`);
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'ResponLink-academic-prototype/1.0' },
        body: `data=${encodeURIComponent(query)}`,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()) as { elements: OverpassWay[] };
    } catch (err) {
      console.warn(`  failed: ${(err as Error).message}`);
    }
  }
  throw new Error('All Overpass endpoints failed');
}

async function main() {
  const name = arg('name') ?? 'pune-vit';
  const bboxArg = arg('bbox') ?? '18.495,73.825,18.540,73.880';
  const bbox = bboxArg.split(',').map(Number) as [number, number, number, number];
  if (bbox.length !== 4 || bbox.some((v) => !Number.isFinite(v))) throw new Error('--bbox must be S,W,N,E');

  const rawPath = arg('raw');
  const raw = rawPath ? JSON.parse(fs.readFileSync(rawPath, 'utf8')) : await fetchOverpass(bbox);
  const ways = (raw.elements as OverpassWay[]).filter((e) => e.type === 'way' && e.geometry && e.nodes?.length >= 2);
  console.log(`Ways downloaded: ${ways.length}`);

  // 1. Count how many times each OSM node is used to find junctions.
  const coords = new Map<number, LatLng>();
  const usage = new Map<number, number>();
  for (const w of ways) {
    w.nodes.forEach((id, i) => {
      const g = w.geometry[i];
      if (g) coords.set(id, { lat: g.lat, lng: g.lon });
      usage.set(id, (usage.get(id) ?? 0) + 1);
    });
    // Way ends are always graph vertices.
    usage.set(w.nodes[0], (usage.get(w.nodes[0]) ?? 0) + 1);
    usage.set(w.nodes[w.nodes.length - 1], (usage.get(w.nodes[w.nodes.length - 1]) ?? 0) + 1);
  }
  const isVertex = (id: number) => (usage.get(id) ?? 0) >= 2;

  // 2. Split ways into edges between consecutive vertices.
  type RawEdge = { from: number; to: number; geometry: LatLng[]; distanceM: number; speedKmph: number; oneway: boolean; roadClass: string; name: string; wayId: number };
  const edges: RawEdge[] = [];
  for (const w of ways) {
    const tags = w.tags ?? {};
    const highway = tags.highway;
    const speed = parseSpeed(tags, highway);
    const dir = onewayOf(tags, highway);
    const ids = dir === 'backward' ? [...w.nodes].reverse() : w.nodes;
    let start = 0;
    for (let i = 1; i < ids.length; i++) {
      if (!isVertex(ids[i]) && i !== ids.length - 1) continue;
      const slice = ids.slice(start, i + 1);
      const geometry = slice.map((id) => coords.get(id)!).filter(Boolean);
      let distanceM = 0;
      for (let k = 1; k < geometry.length; k++) distanceM += haversineM(geometry[k - 1], geometry[k]);
      if (slice[0] !== slice[slice.length - 1] && distanceM > 0.5) {
        edges.push({
          from: slice[0], to: slice[slice.length - 1], geometry, distanceM, speedKmph: speed,
          oneway: dir !== 'no', roadClass: highway, name: tags.name ?? tags.ref ?? '', wayId: w.id,
        });
      }
      start = i;
    }
  }

  // 3. Keep the largest weakly-connected component so every point can reach every other (as far as one-ways allow).
  const adj = new Map<number, number[]>();
  for (const e of edges) {
    (adj.get(e.from) ?? adj.set(e.from, []).get(e.from)!).push(e.to);
    (adj.get(e.to) ?? adj.set(e.to, []).get(e.to)!).push(e.from);
  }
  const component = new Map<number, number>();
  const sizes: number[] = [];
  for (const start of adj.keys()) {
    if (component.has(start)) continue;
    const id = sizes.length;
    let size = 0;
    const stack = [start];
    component.set(start, id);
    while (stack.length) {
      const u = stack.pop()!;
      size++;
      for (const v of adj.get(u)!) if (!component.has(v)) { component.set(v, id); stack.push(v); }
    }
    sizes.push(size);
  }
  const main = sizes.indexOf(Math.max(...sizes));
  const kept = edges.filter((e) => component.get(e.from) === main);
  const nodeIds = new Set<number>();
  for (const e of kept) { nodeIds.add(e.from); nodeIds.add(e.to); }

  const round = (v: number) => Math.round(v * 1e6) / 1e6;
  const output = {
    meta: {
      name,
      bbox,
      source: 'OpenStreetMap via Overpass API',
      license: 'ODbL 1.0 — https://opendatacommons.org/licenses/odbl/',
      attribution: '© OpenStreetMap contributors',
      osmTimestamp: raw.osm3s?.timestamp_osm_base ?? null,
      extractedAt: new Date().toISOString(),
      speedModel: 'maxspeed tag (capped) or road-class default urban free-flow speed',
      counts: { nodes: nodeIds.size, edges: kept.length, droppedComponents: sizes.length - 1 },
    },
    nodes: [...nodeIds].map((id) => [String(id), round(coords.get(id)!.lat), round(coords.get(id)!.lng)]),
    edges: kept.map((e, i) => [
      `e${i + 1}`, String(e.from), String(e.to), Math.round(e.distanceM * 10) / 10, e.speedKmph, e.oneway ? 1 : 0, e.roadClass, e.name, e.wayId,
      e.geometry.map((p) => [round(p.lat), round(p.lng)]),
    ]),
  };

  const outDir = path.join(REPO_ROOT, 'data', 'road-network');
  fs.mkdirSync(outDir, { recursive: true });
  const outFile = path.join(outDir, `${name}.json`);
  fs.writeFileSync(outFile, JSON.stringify(output));
  console.log(`Wrote ${outFile}`);
  console.log(`  vertices |V| = ${nodeIds.size}, edges |E| = ${kept.length} (components dropped: ${sizes.length - 1})`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
