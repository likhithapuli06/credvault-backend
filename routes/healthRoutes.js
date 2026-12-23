import { Router } from 'express';
import { getDatabaseStatus } from '../config/db.js';

const router = Router();

router.get('/', (_req, res) => {
  const databaseStatus = getDatabaseStatus();
  const isHealthy = databaseStatus === 'connected';

  return res.status(200).json({
    success: true,
    status: isHealthy ? 'ok' : 'degraded',
    service: 'CredVault Backend API',
    database: databaseStatus,
    timestamp: new Date().toISOString(),
  });
});

export default router;
