const rateLimit = require('express-rate-limit');

function createAuthRateLimiter({ windowMs = 15 * 60 * 1000, max = 10 } = {}) {
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res) => {
      res.status(429).json({
        error: 'Too many attempts. Please wait a few minutes and try again.',
        code: 'rate_limited',
      });
    },
  });
}

module.exports = { createAuthRateLimiter };
