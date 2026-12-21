import { Router } from 'express';
import { z } from 'zod';
import { haversineM } from '../../algorithms/geo';
import { getDb, parseJson } from '../../db/database';
import { fetchExternalEta } from '../../integrations/traffic/mapboxComparison';
import { optionalAuth, requireAuth } from '../../middleware/auth';
import { codeList, idParam, latLng, validate } from '../../middleware/validate';
import { routingEngine } from '../../services/routingEngine';
import { congestedEdges, trafficStatus } from '../../services/trafficService';
import { forbidden, handler, notFound, ok } from '../../utils/http';
import { assertInsideNetwork, matchProviders, serialiseMatch } from '../matching/matchingService';
import { recordRoute } from '../tracking/trackingService';
import { resolveAccess } from '../requests/requestService';

export const routeRouter = Router();

const shortestSchema = z.object({ from: latLng, to: latLng, metric: z.enum(['time', 'distance']).default('time') });

function routeView(r: ReturnType<typeof routingEngine.route>, id?: number) {
  return {
    id,
    found: r.found,
    metric: r.metric,
    distanceM: Math.round(r.distanceM),
    durationS: Math.round(r.durationS),
    roadDistanceM: Math.round(r.roadDistanceM),
    access: r.access,
    nodeCount: r.nodeCount,
    settledCount: r.settledCount,
    computeMs: Math.round(r.computeMs * 100) / 100,
    trafficSnapshotId: r.trafficSnapshotId,
    via: r.via,
    geometry: r.geometry,
  };
}

/** Dijkstra shortest route between two points (time or distance metric). */
routeRouter.post(
  '/shortest',
  requireAuth,
  validate(shortestSchema),
  handler(async (req, res) => {
    const { from, to, metric } = req.valid!.body as z.infer<typeof shortestSchema>;
    assertInsideNetwork(from);
    assertInsideNetwork(to);
    const r = routingEngine.route(from, to, metric);
    const id = recordRoute(null, 'AD_HOC', from, to, r, 'API');
    ok(res, routeView(r, id));
  }),
);

/**
 * Compare routes for the same trip: straight-line distance, Dijkstra by road distance, Dijkstra by
 * (traffic-adjusted) time, plus an optional external ETA. The external call is made only for signed-in users
 * so anonymous visitors cannot spend the Mapbox quota.
 */
routeRouter.post(
  '/compare',
  optionalAuth,
  validate(z.object({ from: latLng, to: latLng })),
  handler(async (req, res) => {
    const { from, to } = req.valid!.body as { from: { lat: number; lng: number }; to: { lat: number; lng: number } };
    assertInsideNetwork(from);
    assertInsideNetwork(to);
    const byDistance = routingEngine.route(from, to, 'distance');
    const byTime = routingEngine.route(from, to, 'time');
    const external = req.user ? await fetchExternalEta(from, to) : null;
    ok(res, {
      straightLineM: Math.round(haversineM(from, to)),
      shortestDistance: routeView(byDistance),
      fastestTime: routeView(byTime),
      traffic: trafficStatus(),
      externalComparison: external,
    });
  }),
);

const optimizeSchema = z.object({
  location: latLng,
  categoryCode: z.string().trim().toUpperCase(),
  capabilities: codeList.default([]),
  specialty: z.string().trim().toUpperCase().optional().nullable(),
});

routeRouter.post(
  '/optimize-providers',
  validate(optimizeSchema),
  handler(async (req, res) => {
    const b = req.valid!.body as z.infer<typeof optimizeSchema>;
    const result = matchProviders({ categoryCode: b.categoryCode, location: b.location, capabilities: b.capabilities, specialty: b.specialty });
    ok(res, { category: result.category, ...serialiseMatch(result) });
  }),
);

/** Road network summary and simulated traffic overlay for the map. */
routeRouter.get(
  '/network',
  handler(async (_req, res) => {
    ok(res, { bounds: routingEngine.bounds, nodes: routingEngine.graph.nodeCount, edges: routingEngine.graph.edgeCount, arcs: routingEngine.graph.arcCount, meta: routingEngine.meta });
  }),
);

routeRouter.get(
  '/traffic',
  handler(async (_req, res) => {
    ok(res, { ...trafficStatus(), congested: congestedEdges(0.7) });
  }),
);

/** A stored route calculation (visible to admins and to parties of the related request). */
routeRouter.get(
  '/:id',
  requireAuth,
  validate(idParam, 'params'),
  handler(async (req, res) => {
    const r = getDb().get('SELECT * FROM route_calculations WHERE id = ?', [req.valid!.params.id]);
    if (!r) throw notFound('Route calculation');
    if (req.user!.role !== 'ADMIN') {
      if (!r.request_id) throw forbidden();
      const request = getDb().get('SELECT * FROM emergency_requests WHERE id = ?', [r.request_id]);
      if (!request || !resolveAccess(request, { user: req.user! })) throw forbidden();
    }
    ok(res, {
      id: r.id, requestId: r.request_id, purpose: r.purpose, metric: r.metric, found: !!r.found,
      from: { lat: r.from_lat, lng: r.from_lng }, to: { lat: r.to_lat, lng: r.to_lng }, fromNode: r.from_node, toNode: r.to_node,
      distanceM: r.distance_m, durationS: r.duration_s, nodeCount: r.node_count, settledCount: r.settled_count, computeMs: r.compute_ms,
      trafficSnapshotId: r.traffic_snapshot_id, trigger: r.trigger, createdAt: r.created_at, geometry: parseJson(r.geometry_json, []),
    });
  }),
);
