import Application from '../models/Application.js';
import Certificate from '../models/Certificate.js';
import { normalizeIdParam } from '../utils/validators.js';

// GET /api/certificates/verify/:certificateId
export async function verifyCertificate(req, res, next) {
  try {
    const certificateId = normalizeIdParam(req.params.certificateId);
    if (!certificateId) {
      return res.status(400).json({
        success: false,
        message: 'Certificate ID is required.',
      });
    }

    const certificate = await Certificate.findOne({ certificateId })
      .select('certificateId applicationId issuedOn status revokedAt')
      .lean();

    if (!certificate) {
      return res.status(404).json({
        success: false,
        message: `Certificate "${certificateId}" was not found.`,
      });
    }

    const application = await Application.findOne({
      applicationId: certificate.applicationId,
    })
      .select('name phone')
      .lean();

    return res.status(200).json({
      success: true,
      certificateId: certificate.certificateId,
      applicationId: certificate.applicationId,
      name: application ? application.name : null,
      phone: application ? application.phone : null,
      issuedOn: certificate.issuedOn,
      status: certificate.status,
    });
  } catch (error) {
    return next(error);
  }
}
