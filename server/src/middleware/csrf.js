const { ApiError } = require('./errorHandler');

const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const CSRF_HEADER_NAME = 'x-requested-with';
const CSRF_HEADER_VALUE = 'club-gear';

/**
 * Custom-header + JSON Content-Type CSRF protection for state-changing requests.
 * Rejects missing/invalid header or non-JSON content type with 403 code: 'csrf'.
 */
function csrfCheck(req, res, next) {
  if (!WRITE_METHODS.has(req.method)) {
    return next();
  }
  const requestedWith = String(req.get(CSRF_HEADER_NAME) || '');
  const contentType = String(req.get('content-type') || '').toLowerCase();

  if (requestedWith !== CSRF_HEADER_VALUE || !contentType.startsWith('application/json')) {
    return next(
      new ApiError(
        403,
        'Missing or invalid CSRF protection header or Content-Type.',
        'csrf'
      )
    );
  }
  return next();
}

module.exports = { csrfCheck, CSRF_HEADER_VALUE };
