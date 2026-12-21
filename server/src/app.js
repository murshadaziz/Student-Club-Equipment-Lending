const fs = require('fs');
const path = require('path');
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

const DEFAULT_CLIENT_DIST = path.resolve(__dirname, '../../client/dist');

function createApp(config, options = {}) {
  const app = express();
  app.disable('x-powered-by');

  if (config.isProd || config.trustProxy) {
    app.set('trust proxy', 1);
  }

  // Only emit HSTS and CSP upgrade-insecure-requests when serving over HTTPS (COOKIE_SECURE=true).
  // When COOKIE_SECURE=false (plain HTTP local testing), omit them so /assets/* stay on http://.
  const cspDirectives = {
    ...helmet.contentSecurityPolicy.getDefaultDirectives(),
    'upgrade-insecure-requests': config.cookieSecure ? [] : null,
  };

  app.use(
    helmet({
      strictTransportSecurity: config.cookieSecure,
      contentSecurityPolicy: { directives: cspDirectives },
    })
  );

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

  // Unknown /api/* routes always return JSON 404, never the SPA HTML.
  app.use('/api', notFoundHandler);

  // Serve built React app from the same Express process (single port, same origin, no CORS needed).
  const clientDist = options.clientDist || DEFAULT_CLIENT_DIST;
  const indexHtml = path.join(clientDist, 'index.html');
  const shouldServeClient = (config.isProd || fs.existsSync(indexHtml)) && fs.existsSync(indexHtml);

  if (shouldServeClient) {
    app.use(express.static(clientDist));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api')) {
        return next();
      }
      return res.sendFile(indexHtml, (err) => {
        if (err) next(err);
      });
    });
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

module.exports = { createApp, DEFAULT_CLIENT_DIST };
