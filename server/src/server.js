const mongoose = require('mongoose');
const { loadConfig } = require('./config');
const { createApp } = require('./app');

async function main() {
  const config = loadConfig();

  try {
    await mongoose.connect(config.mongoUri);
    console.log('[clubgear] Connected to MongoDB.');
  } catch (err) {
    console.error('[clubgear] Failed to connect to MongoDB:', err.message);
    process.exit(1);
  }

  const app = createApp(config);
  const server = app.listen(config.port, () => {
    console.log(`[clubgear] API listening on port ${config.port} (${config.nodeEnv}).`);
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
