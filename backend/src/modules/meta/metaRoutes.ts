import { Router } from 'express';
import { z } from 'zod';
import { config } from '../../config';
import { validate } from '../../middleware/validate';
import { routingEngine } from '../../services/routingEngine';
import { trafficStatus } from '../../services/trafficService';
import { AppError, handler, ok } from '../../utils/http';

export const metaRouter = Router();

metaRouter.get(
  '/config',
  handler(async (_req, res) => {
    ok(res, {
      appMode: config.mode.app,
      country: config.country,
      emergencyNumbers: config.emergencyNumbers,
      simulationAllowed: config.mode.allowVehicleSimulation,
      offerTimeoutSeconds: config.dispatch.offerTimeoutSeconds,
      traffic: trafficStatus(),
      network: {
        bounds: routingEngine.bounds,
        nodes: routingEngine.graph.nodeCount,
        edges: routingEngine.graph.edgeCount,
        name: routingEngine.meta.name,
        attribution: routingEngine.meta.attribution ?? '© OpenStreetMap contributors',
        license: routingEngine.meta.license,
        osmTimestamp: routingEngine.meta.osmTimestamp,
      },
      mapTiles: mapTiles(),
      disclaimer:
        'ResponLink is an academic prototype. It is not connected to official emergency dispatch services and must not replace them. In an emergency, call the official emergency number.',
    });
  }),
);

// Address search (Nominatim, server-side so we can set a User-Agent, cache and rate-limit) -----------

const cache = new Map<string, { at: number; data: unknown }>();
let lastCall = 0;

const searchQuery = z.object({ q: z.string().trim().min(3).max(120) });

metaRouter.get(
  '/geocode',
  validate(searchQuery, 'query'),
  handler(async (req, res) => {
    const { q } = req.valid!.query as z.infer<typeof searchQuery>;
    if (!config.geocoding.nominatimUrl) throw new AppError(503, 'GEOCODER_DISABLED', 'Address search is disabled. Pick the location on the map instead.');
    const key = q.toLowerCase();
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < 10 * 60_000) return ok(res, hit.data);
    // Nominatim usage policy: max 1 request per second.
    const wait = 1100 - (Date.now() - lastCall);
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastCall = Date.now();
    const b = routingEngine.bounds;
    const url = `${config.geocoding.nominatimUrl}/search?format=jsonv2&limit=6&q=${encodeURIComponent(q)}&viewbox=${b.west},${b.north},${b.east},${b.south}&bounded=1`;
    try {
      const r = await fetch(url, { headers: { 'User-Agent': config.geocoding.userAgent, 'Accept-Language': 'en' }, signal: AbortSignal.timeout(6000) });
      if (!r.ok) throw new Error(String(r.status));
      const rows = (await r.json()) as { display_name: string; lat: string; lon: string }[];
      const data = rows.map((x) => ({ label: x.display_name, lat: Number(x.lat), lng: Number(x.lon) }));
      cache.set(key, { at: Date.now(), data });
      ok(res, data);
    } catch {
      throw new AppError(502, 'GEOCODER_UNAVAILABLE', 'Address search is unavailable right now. Pick the location on the map instead.');
    }
  }),
);

/**
 * Basemap tile source for the browser. CARTO basemaps require a key in the tile URL
 * (https://carto.com/basemaps/apikey). The key is a public tile key by design: it is visible in
 * every tile request, so restrict it to your domains in the CARTO dashboard. Without a key we fall
 * back to the standard OpenStreetMap tiles (fine for light academic use under the OSMF tile policy).
 */
function mapTiles() {
  const osm = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors (ODbL)';
  const key = config.mode.cartoApiKey;
  if (key) {
    return {
      provider: 'CARTO',
      url: `https://basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png?key=${encodeURIComponent(key)}`,
      attribution: `${osm} &copy; <a href="https://carto.com/attributions">CARTO</a>`,
      maxZoom: 20,
    };
  }
  return { provider: 'OSM', url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', attribution: osm, maxZoom: 19 };
}
