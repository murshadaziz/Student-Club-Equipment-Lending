class ApiError extends Error {
  constructor(status, message, code = 'error', fields = null) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

function methodNotAllowed(allowed) {
  return (req, res, next) => {
    res.set('Allow', allowed.join(', '));
    next(new ApiError(405, 'Method not allowed.', 'method'));
  };
}

function notFoundHandler(req, res, next) {
  next(new ApiError(404, 'Not found.', 'not_found'));
}

function errorHandler(err, req, res, _next) {
  if (err instanceof ApiError) {
    const body = { error: err.message, code: err.code };
    if (err.fields && Object.keys(err.fields).length > 0) {
      body.fields = err.fields;
    }
    return res.status(err.status).json(body);
  }

  // Invalid JSON body from express.json()
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Request body is not valid JSON.', code: 'bad_json' });
  }
  if (err && err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Request body is too large.', code: 'too_large' });
  }

  // Mongoose invalid ObjectId
  if (err && err.name === 'CastError') {
    return res.status(400).json({ error: 'Invalid ID.', code: 'bad_id' });
  }

  // Mongoose duplicate key error
  if (err && err.code === 11000) {
    const key = err.keyPattern ? Object.keys(err.keyPattern)[0] : 'field';
    const message = key === 'email'
      ? 'An account with this email already exists.'
      : key === 'studentId'
        ? 'An account with this student ID already exists.'
        : 'Duplicate value.';
    return res.status(409).json({ error: message, code: 'conflict', fields: { [key]: message } });
  }

  // Mongoose validation error
  if (err && err.name === 'ValidationError' && err.errors) {
    const fields = {};
    for (const [field, detail] of Object.entries(err.errors)) {
      fields[field] = detail.message || 'Invalid value.';
    }
    return res.status(422).json({
      error: 'Please fix the highlighted fields.',
      code: 'validation',
      fields,
    });
  }

  // Unexpected error: log details server-side, never leak internals to client
  console.error('[clubgear]', err && err.stack ? err.stack : err);
  return res.status(500).json({
    error: 'Something went wrong on the server. Please try again.',
    code: 'server',
  });
}

module.exports = {
  ApiError,
  asyncHandler,
  methodNotAllowed,
  notFoundHandler,
  errorHandler,
};
