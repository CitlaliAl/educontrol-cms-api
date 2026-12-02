import mongoose from 'mongoose';
import { env } from './env';

let cachedPromise: Promise<typeof mongoose> | null = null;

export async function connectDatabase(): Promise<typeof mongoose> {
  if (mongoose.connection.readyState === 1) {
    return mongoose;
  }

  if (!env.mongoUri) {
    throw new Error('MONGODB_URI is not configured');
  }

  if (!cachedPromise) {
    cachedPromise = mongoose.connect(env.mongoUri, {
      serverSelectionTimeoutMS: 5000,
    });
  }

  try {
    return await cachedPromise;
  } catch (error) {
    cachedPromise = null;
    throw error;
  }
}

export function isDatabaseConnected(): boolean {
  return mongoose.connection.readyState === 1;
}
