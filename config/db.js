import mongoose from 'mongoose';

const READY_STATES = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

export async function connectDatabase(mongoUri) {
  if (!mongoUri) {
    throw new Error(
      'MONGODB_URI is not configured. Please set MONGODB_URI in your .env file.'
    );
  }

  mongoose.set('strictQuery', true);

  const connection = await mongoose.connect(mongoUri, {
    serverSelectionTimeoutMS: 10000,
  });

  return connection;
}

export function getDatabaseStatus() {
  return READY_STATES[mongoose.connection.readyState] || 'unknown';
}
