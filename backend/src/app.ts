import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { config } from './config';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { generalLimiter } from './middleware/rateLimit';
import { adminRouter } from './modules/admin/adminRoutes';
import { authRouter } from './modules/auth/authRoutes';
import { facilityRouter } from './modules/facilities/facilityRoutes';
import { metaRouter } from './modules/meta/metaRoutes';
import { providerRouter } from './modules/providers/providerRoutes';
import { requestRouter } from './modules/requests/requestRoutes';
import { routeRouter } from './modules/routes/routeRoutes';
import { catalogueRouter } from './modules/services/catalogueRoutes';
import { unitRouter } from './modules/units/unitRoutes';
import { userRouter } from './modules/users/userRoutes';
import { routingEngine } from './services/routingEngine';

/** Private LAN ranges, so phones on the same Wi-Fi can reach the dev server. */
const PRIVATE_ORIGIN = /^https?:\/\/(localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)(:\d+)?$/;

export function isAllowedOrigin(origin: string | undefined): boolean {
  if (!origin) return true; // same-origin / curl / native clients
  if (config.corsOrigins.includes(origin)) return true;
  return config.env !== 'production' && PRIVATE_ORIGIN.test(origin);
}

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 'loopback'); // the Vite dev proxy forwards from localhost
  app.use(helmet({ contentSecurityPolicy: false, crossOriginResourcePolicy: { policy: 'same-site' } }));
  app.use(cors({ origin: (origin, cb) => cb(null, isAllowedOrigin(origin)), credentials: true }));
  app.use(express.json({ limit: '200kb' }));
  app.use(cookieParser());
  app.use('/api', generalLimiter);

  app.get('/api/health', (_req, res) => {
    res.json({ success: true, data: { status: 'ok', time: new Date().toISOString(), roadGraphLoaded: routingEngine.isLoaded } });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/users', userRouter);
  app.use('/api/services', catalogueRouter);
  app.use('/api/providers', providerRouter);
  app.use('/api/facilities', facilityRouter);
  app.use('/api/units', unitRouter);
  app.use('/api/requests', requestRouter);
  app.use('/api/routes', routeRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api/meta', metaRouter);

  app.use('/api', notFoundHandler);
  app.use(errorHandler);
  return app;
}
