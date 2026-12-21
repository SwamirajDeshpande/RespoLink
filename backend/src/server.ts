import http from 'node:http';
import os from 'node:os';
import { createApp } from './app';
import { bootstrap } from './bootstrap';
import { config } from './config';
import { routingEngine } from './services/routingEngine';
import { createSocketServer } from './sockets';

function lanAddresses(): string[] {
  return Object.values(os.networkInterfaces())
    .flat()
    .filter((i): i is os.NetworkInterfaceInfo => !!i && i.family === 'IPv4' && !i.internal)
    .map((i) => i.address);
}

async function main() {
  await bootstrap();
  const app = createApp();
  const server = http.createServer(app);
  createSocketServer(server);
  server.listen(config.port, config.host, () => {
    console.log(`\nResponLink API (${config.mode.app} mode) listening on ${config.host}:${config.port}`);
    console.log(`  Road graph: |V| = ${routingEngine.graph.nodeCount}, |E| = ${routingEngine.graph.edgeCount} (${routingEngine.meta.name ?? 'custom'})`);
    console.log(`  Traffic mode: ${config.mode.traffic}${config.mode.traffic === 'simulated' ? ' (SIMULATED, labelled in the UI)' : ''}`);
    console.log(`  Local:   http://localhost:${config.port}/api/health`);
    for (const ip of lanAddresses()) console.log(`  LAN:     http://${ip}:${config.port}/api/health`);
    console.log('  Open the frontend (Vite) URL on your phone, not this API port.\n');
  });
  const shutdown = () => server.close(() => process.exit(0));
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
