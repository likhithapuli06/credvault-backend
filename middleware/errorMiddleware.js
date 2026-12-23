export function notFoundHandler(req, res) {
  return res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
}

export function errorHandler(err, req, res, _next) {
  // Handle malformed JSON request bodies
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({
      success: false,
      message: 'Invalid JSON payload in request body.',
    });
  }

  // Handle CORS rejection cleanly
  if (err.message && err.message.startsWith('CORS policy:')) {
    return res.status(403).json({
      success: false,
      message: err.message,
    });
  }

  // Handle Mongoose validation errors
  if (err.name === 'ValidationError') {
    const errors = Object.values(err.errors).map((e) => e.message);
    return res.status(400).json({
      success: false,
      message: errors[0] || 'Validation failed.',
      errors,
    });
  }

  // Handle Mongoose duplicate key errors
  if (err.code === 11000) {
    return res.status(409).json({
      success: false,
      message: 'A record with this unique identifier already exists.',
    });
  }

  const statusCode = err.statusCode || 500;
  const message =
    statusCode >= 500
      ? 'Internal server error.'
      : err.message || 'Request failed.';

  if (statusCode >= 500) {
    console.error('[CredVault Error]', err);
  }

  return res.status(statusCode).json({
    success: false,
    message,
  });
}
