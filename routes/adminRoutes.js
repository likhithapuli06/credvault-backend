import { Router } from 'express';
import {
  adminLogin,
  approveApplication,
  getAllApplications,
  getAllCertificates,
  rejectApplication,
  revokeCertificate,
} from '../controllers/adminController.js';
import { protectAdmin } from '../middleware/authMiddleware.js';

const router = Router();

// Public admin login
router.post('/login', adminLogin);

// Protected admin endpoints
router.use(protectAdmin);

router.get('/applications', getAllApplications);
router.patch('/applications/:applicationId/approve', approveApplication);
router.patch('/applications/:applicationId/reject', rejectApplication);

router.get('/certificates', getAllCertificates);
router.get('/certificates/:certificateId/revoke', revokeCertificate);

export default router;
