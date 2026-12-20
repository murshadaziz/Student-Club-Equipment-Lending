const express = require('express');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const mongoose = require('mongoose');

const { createAuthMiddleware } = require('./middleware/auth');
const { csrfCheck } = require('./middleware/csrf');
const { rejectMongoOperators } = require('./middleware/sanitize');
const { createAuthRateLimiter } = require('./middleware/rateLimit');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');

const { createAuthRouter } = require('./routes/auth');
const { createItemsRouter } = require('./routes/items');
const { createReservationsRouter } = require('./routes/reservations');
const { createReportsRouter } = require('./routes/reports');
const { createSummaryRouter } = require('./routes/summary');

function createApp(config, options = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(helmet());
  app.use(cookieParser());
  app.use(express.json({ limit: '10kb' }));
  app.use(rejectMongoOperators);

  // Security headers for JSON API responses
  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    res.set('X-Content-Type-Options', 'nosniff');
    next();
  });

  // Health endpoint (public, no CSRF required)
  app.get('/api/health', (req, res) => {
    const dbState = mongoose.connection.readyState;
    res.status(200).json({
      status: 'ok',
      db: dbState === 1 ? 'connected' : 'disconnected',
      timestamp: new Date().toISOString(),
    });
  });

  // Custom-header + JSON Content-Type CSRF protection on all API writes
  app.use('/api', csrfCheck);

  const auth = createAuthMiddleware(config);
  const authLimiter = createAuthRateLimiter(options.authRateLimit);

  app.use('/api/auth', createAuthRouter(auth, authLimiter));
  app.use('/api/items', createItemsRouter());
  app.use('/api/reservations', createReservationsRouter(auth));
  app.use('/api/reports', createReportsRouter(auth));
  app.use('/api/summary', createSummaryRouter(auth));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

module.exports = { createApp };
