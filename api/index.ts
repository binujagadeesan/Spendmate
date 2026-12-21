import { createApiApp } from '../backend/src/app.ts';
import { connectDatabase, hasMongoUri, isMongoConnected } from '../backend/src/config/db.ts';

const app = createApiApp();
let dbPromise: Promise<boolean> | null = null;

function ensureDatabase(): Promise<boolean> {
  if (!hasMongoUri()) {
    return Promise.resolve(false);
  }
  if (isMongoConnected()) {
    return Promise.resolve(true);
  }
  if (!dbPromise) {
    dbPromise = connectDatabase()
      .then((connected) => {
        if (!connected || !isMongoConnected()) {
          dbPromise = null;
          return false;
        }
        return true;
      })
      .catch((err) => {
        dbPromise = null;
        console.error('[SpendMate] Database init error:', (err as Error).message);
        return false;
      })
      .finally(() => {
        // Clear resolved promise so future invocations re-check readyState
        // and transparently reconnect after idle disconnects.
        if (!isMongoConnected()) {
          dbPromise = null;
        }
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
