import cors from 'cors';
import express, { Express, NextFunction, Request, Response } from 'express';
import { env } from './config/env.ts';
import { apiRouter } from './routes/api.ts';

export function createApiApp(): Express {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Security headers compatible with iframe preview
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Strict CORS allowlist (never wildcard on authenticated routes)
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) return callback(null, true);
        if (env.corsOrigin.length > 0 && env.corsOrigin.includes(origin)) {
          return callback(null, true);
        }
        if (env.appUrl && origin === env.appUrl) {
          return callback(null, true);
        }
        // Allow localhost / same-host dev origins
        try {
          const parsed = new URL(origin);
          if (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') {
            return callback(null, true);
          }
        } catch {
          // ignore malformed origins
        }
        return callback(null, false);
      },
      credentials: false,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    })
  );

  app.use(express.json({ limit: '512kb' }));
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    next();
  });
  app.use('/api', apiRouter);

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    if (err?.message === 'DATABASE_UNAVAILABLE') {
      res.status(503).json({
        error: 'Database is temporarily unavailable. Please try again in a moment.',
      });
      return;
    }
    console.error('[SpendMate API Error]', err.message);
    res.status(500).json({ error: 'Unexpected server error.' });
  });

  return app;
}
