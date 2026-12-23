import crypto from 'node:crypto';
import dotenv from 'dotenv';

dotenv.config();

// Generate an ephemeral in-memory secret if JWT_SECRET is not set in local dev,
// avoiding any hardcoded literal secret in source code.
const fallbackJwtSecret = crypto.randomBytes(32).toString('hex');

if (!process.env.JWT_SECRET && process.env.NODE_ENV !== 'test') {
  console.warn(
    '[CredVault] Warning: JWT_SECRET is not set. Using an ephemeral runtime secret (tokens reset on server restart).'
  );
}

const DEFAULT_CORS_ORIGINS = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
];

const explicitCorsOrigins = (process.env.CORS_ORIGIN || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter((origin) => origin && origin !== '*');

const baseOrigins =
  explicitCorsOrigins.length > 0 ? explicitCorsOrigins : DEFAULT_CORS_ORIGINS;

const mergedOrigins = process.env.APP_URL
  ? [...baseOrigins, process.env.APP_URL.trim()]
  : baseOrigins;

export const env = {
  port: Number(process.env.PORT) || 3000,
  nodeEnv: process.env.NODE_ENV || 'development',
  mongoUri: process.env.MONGODB_URI || '',
  jwtSecret: process.env.JWT_SECRET || fallbackJwtSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '8h',
  corsOrigins: [...new Set(mergedOrigins)],
};
