const jwt = require('jsonwebtoken');
const { User } = require('../models/User');
const { ApiError } = require('./errorHandler');

function createAuthMiddleware(config) {
  function signToken(user) {
    return jwt.sign(
      { sub: String(user._id), role: user.role },
      config.jwtSecret,
      { expiresIn: config.jwtExpiresIn }
    );
  }

  function setAuthCookie(res, token) {
    res.cookie(config.cookieName, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: config.cookieSecure,
      maxAge: config.cookieMaxAgeMs,
      path: '/',
    });
  }

  function clearAuthCookie(res) {
    res.clearCookie(config.cookieName, {
      httpOnly: true,
      sameSite: 'lax',
      secure: config.cookieSecure,
      path: '/',
    });
  }

  async function requireAuth(req, res, next) {
    try {
      const token = req.cookies && req.cookies[config.cookieName];
      if (!token || typeof token !== 'string') {
        return next(new ApiError(401, 'Please log in first.', 'unauthorized'));
      }
      let payload;
      try {
        payload = jwt.verify(token, config.jwtSecret);
      } catch {
        return next(new ApiError(401, 'Your session has expired. Please log in again.', 'unauthorized'));
      }
      const user = await User.findById(payload.sub);
      if (!user) {
        return next(new ApiError(401, 'Please log in first.', 'unauthorized'));
      }
      req.user = user;
      return next();
    } catch (err) {
      return next(err);
    }
  }

  return { signToken, setAuthCookie, clearAuthCookie, requireAuth };
}

module.exports = { createAuthMiddleware };
