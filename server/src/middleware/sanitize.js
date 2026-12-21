const { ApiError } = require('./errorHandler');

function hasDangerousKey(value) {
  if (!value || typeof value !== 'object') {
    return false;
  }
  if (Array.isArray(value)) {
    return value.some((item) => hasDangerousKey(item));
  }
  for (const key of Object.keys(value)) {
    if (key.startsWith('$') || key.includes('.')) {
      return true;
    }
    if (hasDangerousKey(value[key])) {
      return true;
    }
  }
  return false;
}

/**
 * Reject MongoDB operator injection ($-prefixed or dotted keys) in body, query, or params.
 */
function rejectMongoOperators(req, res, next) {
  if (hasDangerousKey(req.body) || hasDangerousKey(req.query) || hasDangerousKey(req.params)) {
    return next(new ApiError(400, 'Invalid characters in request input.', 'bad_input'));
  }
  return next();
}

module.exports = { rejectMongoOperators, hasDangerousKey };
