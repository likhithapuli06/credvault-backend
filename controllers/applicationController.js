import Application from '../models/Application.js';
import { generateApplicationId } from '../utils/idGenerator.js';
import { normalizeIdParam, validateApplicationInput } from '../utils/validators.js';

// POST /api/applications
export async function submitApplication(req, res, next) {
  try {
    const validation = validateApplicationInput(req.body);
    if (!validation.valid) {
      return res.status(400).json({
        success: false,
        message: validation.errors[0],
        errors: validation.errors,
      });
    }

    const applicationId = await generateApplicationId();

    const application = await Application.create({
      applicationId,
      ...validation.data,
      status: 'Pending',
    });

    return res.status(201).json({
      success: true,
      message: 'Application submitted successfully.',
      applicationId: application.applicationId,
      status: application.status,
    });
  } catch (error) {
    return next(error);
  }
}

// GET /api/applications/track/:applicationId
export async function trackApplication(req, res, next) {
  try {
    const applicationId = normalizeIdParam(req.params.applicationId);
    if (!applicationId) {
      return res.status(400).json({
        success: false,
        message: 'Application ID is required.',
      });
    }

    const application = await Application.findOne({ applicationId })
      .select('applicationId name status submittedAt rejectionReason')
      .lean();

    if (!application) {
      return res.status(404).json({
        success: false,
        message: `Application "${applicationId}" was not found.`,
      });
    }

    const responsePayload = {
      success: true,
      applicationId: application.applicationId,
      name: application.name,
      status: application.status,
      submittedAt: application.submittedAt,
    };

    if (application.status === 'Rejected' && application.rejectionReason) {
      responsePayload.rejectionReason = application.rejectionReason;
    }

    return res.status(200).json(responsePayload);
  } catch (error) {
    return next(error);
  }
}
