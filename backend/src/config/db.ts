import mongoose from 'mongoose';
import { env } from './env.ts';

let mongoConnected = false;

export function hasMongoUri(): boolean {
  return Boolean(env.mongoUri);
}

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

  // Retry once on transient serverless cold-start issues. Never silently fall
  // back to the ephemeral /tmp store when MONGODB_URI is explicitly configured.
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      await mongoose.connect(env.mongoUri, {
        serverSelectionTimeoutMS: 8000,
        connectTimeoutMS: 8000,
        socketTimeoutMS: 20000,
        maxPoolSize: 5,
        bufferCommands: false,
      });
      mongoConnected = true;
      console.log('[SpendMate] Connected to MongoDB.');
      return true;
    } catch (err) {
      mongoConnected = false;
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
