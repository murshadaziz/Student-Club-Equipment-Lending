const { ApiError } = require('./errorHandler');

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return next(new ApiError(401, 'Please log in first.', 'unauthorized'));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(new ApiError(403, 'You do not have permission to do that.', 'forbidden'));
    }
    return next();
  };
}

module.exports = { requireRole };
