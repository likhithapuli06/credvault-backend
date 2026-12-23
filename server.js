import { pathToFileURL } from 'node:url';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import mongoose from 'mongoose';
import { connectDatabase } from './config/db.js';
import { env } from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/errorMiddleware.js';
import adminRoutes from './routes/adminRoutes.js';
import applicationRoutes from './routes/applicationRoutes.js';
import certificateRoutes from './routes/certificateRoutes.js';
import healthRoutes from './routes/healthRoutes.js';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.use(helmet());

  app.use(
    cors({
      origin(origin, callback) {
        // Allow requests without an Origin header (e.g., curl, Postman, server-to-server)
        if (!origin) {
          return callback(null, true);
        }
        if (env.corsOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(new Error(`CORS policy: Origin "${origin}" is not allowed.`));
      },
      methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    })
  );

  app.use(express.json({ limit: '100kb' }));

  app.get('/', (_req, res) => {
    return res.status(200).json({
      success: true,
      name: 'CredVault – Certificate Issuing & Verification Platform API',
      health: '/api/health',
    });
  });

  app.use('/api/health', healthRoutes);

  // Fail fast with 503 if database is not connected on DB-backed routes
  app.use('/api', (req, res, next) => {
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({
        success: false,
        message: 'Database is not connected. Please configure MONGODB_URI and ensure MongoDB is reachable.',
      });
    }
    return next();
  });

  app.use('/api/applications', applicationRoutes);
  app.use('/api/certificates', certificateRoutes);
  app.use('/api/admin', adminRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

async function startServer() {
  const app = createApp();

  if (env.mongoUri) {
    try {
      await connectDatabase(env.mongoUri);
      console.log('[CredVault] Connected to MongoDB.');
    } catch (error) {
      console.error('[CredVault] Failed to connect to MongoDB:', error.message);
    }
  } else {
    console.warn(
      '[CredVault] MONGODB_URI is not set. Server will start, but database endpoints require MONGODB_URI in .env.'
    );
  }

  const server = app.listen(env.port, '0.0.0.0', () => {
    console.log(`[CredVault] Backend API running on http://0.0.0.0:${env.port}`);
  });

  const shutdown = async () => {
    console.log('[CredVault] Shutting down gracefully...');
    server.close(async () => {
      await mongoose.disconnect();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  startServer();
}
