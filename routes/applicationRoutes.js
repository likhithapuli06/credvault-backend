import { Router } from 'express';
import {
  submitApplication,
  trackApplication,
} from '../controllers/applicationController.js';

const router = Router();

router.post('/', submitApplication);
router.get('/track/:applicationId', trackApplication);

export default router;
