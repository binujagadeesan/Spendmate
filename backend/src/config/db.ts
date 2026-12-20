import mongoose from 'mongoose';
import { env } from './env.ts';

let mongoConnected = false;

export function isMongoConnected(): boolean {
  return mongoConnected && mongoose.connection.readyState === 1;
}

export async function connectDatabase(): Promise<boolean> {
  if (!env.mongoUri) {
    return false;
  }

  if (mongoose.connection.readyState === 1) {
    mongoConnected = true;
    return true;
  }

  try {
    await mongoose.connect(env.mongoUri, {
      serverSelectionTimeoutMS: 5000,
    });
    mongoConnected = true;
    console.log('[SpendMate] Connected to MongoDB.');
    return true;
  } catch (err) {
    mongoConnected = false;
    console.error('[SpendMate] MongoDB connection failed; falling back to local file store.', (err as Error).message);
    return false;
  }
}
