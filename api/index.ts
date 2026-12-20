import { createApiApp } from '../backend/src/app.ts';
import { connectDatabase, hasMongoUri } from '../backend/src/config/db.ts';

const app = createApiApp();
let dbPromise: Promise<boolean> | null = null;

function ensureDatabase(): Promise<boolean> {
  if (!dbPromise) {
    dbPromise = connectDatabase()
      .then((connected) => {
        if (!connected) {
          dbPromise = null;
        }
        return connected;
      })
      .catch((err) => {
        dbPromise = null;
        console.error('[SpendMate] Database init error:', (err as Error).message);
        return false;
      });
  }
  return dbPromise;
}

export default async function handler(req: any, res: any) {
  const connected = await ensureDatabase();
  if (hasMongoUri() && !connected) {
    res.statusCode = 503;
    res.setHeader('Content-Type', 'application/json');
    res.end(
      JSON.stringify({
        error: 'Database is temporarily unavailable. Please try again in a moment.',
      })
    );
    return;
  }
  return app(req, res);
}
