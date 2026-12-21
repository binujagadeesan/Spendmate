import mongoose from 'mongoose';
import { env } from './env.ts';

let listenersAttached = false;

function attachListeners() {
  if (listenersAttached) return;
  listenersAttached = true;
  mongoose.connection.on('disconnected', () => {
    console.warn('[SpendMate] MongoDB disconnected.');
  });
  mongoose.connection.on('error', (err) => {
    console.error('[SpendMate] MongoDB connection error:', (err as Error).message);
  });
}

export function hasMongoUri(): boolean {
  return Boolean(env.mongoUri);
}

export function isMongoConnected(): boolean {
  return mongoose.connection.readyState === 1;
}

export async function connectDatabase(): Promise<boolean> {
  if (!env.mongoUri) {
    return false;
  }

  attachListeners();

  if (mongoose.connection.readyState === 1) {
    return true;
  }

  // If another request is already connecting, wait briefly for it to complete.
  if (mongoose.connection.readyState === 2) {
    try {
      await mongoose.connection.asPromise();
      if (isMongoConnected()) {
        return true;
      }
    } catch {
      // Fall through to fresh connect attempt below.
    }
  }

  // Retry once on transient serverless cold-start or TLS reset issues.
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      await mongoose.connect(env.mongoUri, {
        serverSelectionTimeoutMS: 8000,
        connectTimeoutMS: 8000,
        socketTimeoutMS: 20000,
        maxPoolSize: 5,
        bufferCommands: false,
      });
      console.log('[SpendMate] Connected to MongoDB.');
      return true;
    } catch (err) {
      console.error(
        `[SpendMate] MongoDB connection attempt ${attempt} failed:`,
        (err as Error).message
      );
      if (attempt === 1) {
        await new Promise((resolve) => setTimeout(resolve, 400));
      }
    }
  }
  return false;
}
