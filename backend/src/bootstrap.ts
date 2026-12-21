import path from 'node:path';
import { config } from './config';
import { getDb } from './db/database';
import { seedDemoData } from './db/seed';
import { restoreOfferTimers } from './modules/requests/requestService';
import { resumeActiveSessions } from './modules/tracking/trackingService';
import { importRoadNetworkFile, routingEngine } from './services/routingEngine';
import { loadActiveTraffic } from './services/trafficService';

/**
 * Prepare the database and in-memory routing graph.
 * First run: imports the OSM road network and (in demo mode) seeds fictional demo data.
 */
export async function bootstrap(options: { seedDemo?: boolean } = {}): Promise<void> {
  const db = getDb();
  if (!db.get('SELECT 1 FROM road_nodes LIMIT 1')) {
    const counts = importRoadNetworkFile(db);
    if (!config.isTest) console.log(`[routing] Imported road network: ${counts.nodes} nodes, ${counts.edges} edges`);
  }
  routingEngine.load(db);
  // The DB keeps the road graph it was seeded with. Warn when ROAD_NETWORK_FILE now points elsewhere.
  const configuredName = path.basename(config.roadNetworkFile).replace(/\.json$/i, '');
  if (!config.isTest && routingEngine.meta.name && routingEngine.meta.name !== configuredName) {
    console.warn(
      `[routing] WARNING: the database holds road network "${routingEngine.meta.name}" but ROAD_NETWORK_FILE is "${configuredName}". ` +
        'Stop the server and run `npm run db:seed` to switch maps (this resets demo data).',
    );
  }
  const seed = options.seedDemo ?? config.mode.app === 'demo';
  if (seed && !db.get('SELECT 1 FROM users LIMIT 1')) {
    await seedDemoData(db);
    if (!config.isTest) console.log('[seed] Demo data created (fictional organisations, marked as demo)');
  }
  loadActiveTraffic();
  resumeActiveSessions();
  restoreOfferTimers();
}
