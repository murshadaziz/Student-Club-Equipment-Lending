const mongoose = require('mongoose');
const { loadConfig } = require('./config');
const { createApp } = require('./app');

async function main() {
  const config = loadConfig();

  if (config.isProd && !config.cookieSecure) {
    console.warn(
      '[clubgear] WARNING: NODE_ENV=production with COOKIE_SECURE=false. ' +
      'Cookies are not marked Secure; set COOKIE_SECURE=true when serving over HTTPS (e.g. Render).'
    );
  }

  try {
    await mongoose.connect(config.mongoUri);
    console.log('[clubgear] Connected to MongoDB.');
  } catch (err) {
    console.error('[clubgear] Failed to connect to MongoDB:', err.message);
    process.exit(1);
  }

  const app = createApp(config);
  const server = app.listen(config.port, config.host, () => {
    const displayHost = config.host === '0.0.0.0' ? 'localhost' : config.host;
    console.log(
      `[clubgear] Server listening on http://${config.host}:${config.port} ` +
      `(local: http://${displayHost}:${config.port}, env: ${config.nodeEnv}).`
    );
  });

  const shutdown = async (signal) => {
    console.log(`[clubgear] Received ${signal}, shutting down...`);
    server.close(async () => {
      await mongoose.disconnect();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main();
