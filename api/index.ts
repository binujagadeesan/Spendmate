import { createApiApp } from '../backend/src/app.ts';
import { connectDatabase } from '../backend/src/config/db.ts';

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
  await ensureDatabase();
  return app(req, res);
}
