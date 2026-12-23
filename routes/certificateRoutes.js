import { Router } from 'express';
import { verifyCertificate } from '../controllers/certificateController.js';

const router = Router();

router.get('/verify/:certificateId', verifyCertificate);

export default router;
