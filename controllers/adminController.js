import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import Admin from '../models/Admin.js';
import Application from '../models/Application.js';
import Certificate from '../models/Certificate.js';
import { generateCertificateId } from '../utils/idGenerator.js';
import {
  normalizeIdParam,
  sanitizeString,
  validateLoginInput,
} from '../utils/validators.js';

const VALID_APPLICATION_STATUSES = new Set(['Pending', 'Approved', 'Rejected']);
const VALID_CERTIFICATE_STATUSES = new Set(['Valid', 'Revoked']);

// POST /api/admin/login
export async function adminLogin(req, res, next) {
  try {
    const validation = validateLoginInput(req.body);
    if (!validation.valid) {
      return res.status(400).json({
        success: false,
        message: validation.message,
      });
    }

    const { username, password } = validation.data;

    const admin = await Admin.findOne({ username }).select('+password');
    if (!admin) {
      return res.status(401).json({
        success: false,
        message: 'Invalid username or password.',
      });
    }

    const isPasswordValid = await admin.comparePassword(password);
    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        message: 'Invalid username or password.',
      });
    }

    const token = jwt.sign(
      {
        id: admin._id.toString(),
        username: admin.username,
        role: 'admin',
      },
      env.jwtSecret,
      { expiresIn: env.jwtExpiresIn }
    );

    return res.status(200).json({
      success: true,
      message: 'Admin login successful.',
      token,
      admin: {
        id: admin._id,
        username: admin.username,
      },
    });
  } catch (error) {
    return next(error);
  }
}

// GET /api/admin/applications
export async function getAllApplications(req, res, next) {
  try {
    const filter = {};
    if (typeof req.query.status === 'string' && req.query.status.trim()) {
      const requestedStatus = req.query.status.trim();
      if (!VALID_APPLICATION_STATUSES.has(requestedStatus)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid status filter. Allowed values: Pending, Approved, Rejected.',
        });
      }
      filter.status = requestedStatus;
    }

    const applications = await Application.find(filter)
      .sort({ submittedAt: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      count: applications.length,
      applications,
    });
  } catch (error) {
    return next(error);
  }
}

// PATCH /api/admin/applications/:applicationId/approve
export async function approveApplication(req, res, next) {
  try {
    const applicationId = normalizeIdParam(req.params.applicationId);
    if (!applicationId) {
      return res.status(400).json({
        success: false,
        message: 'Application ID is required.',
      });
    }

    const existingApplication = await Application.findOne({ applicationId }).lean();
    if (!existingApplication) {
      return res.status(404).json({
        success: false,
        message: `Application "${applicationId}" was not found.`,
      });
    }

    if (existingApplication.status === 'Approved') {
      return res.status(409).json({
        success: false,
        message: 'Application is already approved. Duplicate certificate generation is not allowed.',
      });
    }

    if (existingApplication.status !== 'Pending') {
      return res.status(400).json({
        success: false,
        message: `Only Pending applications can be approved. Current status: ${existingApplication.status}.`,
      });
    }

    const existingCertificate = await Certificate.findOne({ applicationId }).lean();
    if (existingCertificate) {
      return res.status(409).json({
        success: false,
        message: 'A certificate has already been generated for this application.',
      });
    }

    // Atomic state transition from Pending -> Approved to prevent race conditions
    const updatedApplication = await Application.findOneAndUpdate(
      { applicationId, status: 'Pending' },
      { $set: { status: 'Approved', rejectionReason: null } },
      { returnDocument: 'after' }
    );

    if (!updatedApplication) {
      return res.status(409).json({
        success: false,
        message: 'Application status changed concurrently and could not be approved.',
      });
    }

    try {
      const certificateId = await generateCertificateId();
      const certificate = await Certificate.create({
        certificateId,
        applicationId: updatedApplication.applicationId,
        status: 'Valid',
      });

      return res.status(200).json({
        success: true,
        message: 'Application approved and certificate issued.',
        application: updatedApplication,
        certificate,
      });
    } catch (certError) {
      // Roll back application status if certificate creation failed
      await Application.updateOne(
        { applicationId, status: 'Approved' },
        { $set: { status: 'Pending' } }
      );
      throw certError;
    }
  } catch (error) {
    return next(error);
  }
}

// PATCH /api/admin/applications/:applicationId/reject
export async function rejectApplication(req, res, next) {
  try {
    const applicationId = normalizeIdParam(req.params.applicationId);
    if (!applicationId) {
      return res.status(400).json({
        success: false,
        message: 'Application ID is required.',
      });
    }

    let rejectionReason = null;
    if (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) {
      const rawReason =
        req.body.rejectionReason !== undefined
          ? req.body.rejectionReason
          : req.body.reason;

      if (rawReason !== undefined && rawReason !== null) {
        if (typeof rawReason !== 'string') {
          return res.status(400).json({
            success: false,
            message: 'rejectionReason must be a string.',
          });
        }
        const trimmed = sanitizeString(rawReason);
        if (trimmed.length > 500) {
          return res.status(400).json({
            success: false,
            message: 'rejectionReason cannot exceed 500 characters.',
          });
        }
        rejectionReason = trimmed || null;
      }
    }

    const existingApplication = await Application.findOne({ applicationId }).lean();
    if (!existingApplication) {
      return res.status(404).json({
        success: false,
        message: `Application "${applicationId}" was not found.`,
      });
    }

    if (existingApplication.status !== 'Pending') {
      return res.status(400).json({
        success: false,
        message: `Only Pending applications can be rejected. Current status: ${existingApplication.status}.`,
      });
    }

    const updatedApplication = await Application.findOneAndUpdate(
      { applicationId, status: 'Pending' },
      { $set: { status: 'Rejected', rejectionReason } },
      { returnDocument: 'after' }
    );

    if (!updatedApplication) {
      return res.status(409).json({
        success: false,
        message: 'Application status changed concurrently and could not be rejected.',
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Application rejected successfully.',
      application: updatedApplication,
    });
  } catch (error) {
    return next(error);
  }
}

// GET /api/admin/certificates
export async function getAllCertificates(req, res, next) {
  try {
    const filter = {};
    if (typeof req.query.status === 'string' && req.query.status.trim()) {
      const requestedStatus = req.query.status.trim();
      if (!VALID_CERTIFICATE_STATUSES.has(requestedStatus)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid status filter. Allowed values: Valid, Revoked.',
        });
      }
      filter.status = requestedStatus;
    }

    const certificates = await Certificate.find(filter)
      .sort({ issuedOn: -1 })
      .lean();

    const applicationIds = certificates.map((cert) => cert.applicationId);
    const applications = await Application.find({
      applicationId: { $in: applicationIds },
    })
      .select('applicationId name phone city state')
      .lean();

    const applicationMap = new Map(
      applications.map((app) => [app.applicationId, app])
    );

    const enrichedCertificates = certificates.map((cert) => {
      const applicant = applicationMap.get(cert.applicationId);
      return {
        ...cert,
        name: applicant ? applicant.name : null,
        phone: applicant ? applicant.phone : null,
        city: applicant ? applicant.city : null,
        state: applicant ? applicant.state : null,
      };
    });

    return res.status(200).json({
      success: true,
      count: enrichedCertificates.length,
      certificates: enrichedCertificates,
    });
  } catch (error) {
    return next(error);
  }
}

// GET /api/admin/certificates/:certificateId/revoke
export async function revokeCertificate(req, res, next) {
  try {
    const certificateId = normalizeIdParam(req.params.certificateId);
    if (!certificateId) {
      return res.status(400).json({
        success: false,
        message: 'Certificate ID is required.',
      });
    }

    const existingCertificate = await Certificate.findOne({ certificateId }).lean();
    if (!existingCertificate) {
      return res.status(404).json({
        success: false,
        message: `Certificate "${certificateId}" was not found.`,
      });
    }

    if (existingCertificate.status !== 'Valid') {
      return res.status(400).json({
        success: false,
        message: 'Only Valid certificates can be revoked. This certificate is already Revoked.',
      });
    }

    const updatedCertificate = await Certificate.findOneAndUpdate(
      { certificateId, status: 'Valid' },
      { $set: { status: 'Revoked', revokedAt: new Date() } },
      { returnDocument: 'after' }
    );

    if (!updatedCertificate) {
      return res.status(409).json({
        success: false,
        message: 'Certificate status changed concurrently and could not be revoked.',
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Certificate revoked successfully.',
      certificate: updatedCertificate,
    });
  } catch (error) {
    return next(error);
  }
}
