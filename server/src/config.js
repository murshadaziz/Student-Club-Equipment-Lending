require('dotenv').config();

function loadConfig(env = process.env) {
  const missing = [];
  if (!env.MONGODB_URI || !String(env.MONGODB_URI).trim()) {
    missing.push('MONGODB_URI');
  }
  if (!env.JWT_SECRET || !String(env.JWT_SECRET).trim()) {
    missing.push('JWT_SECRET');
  }

  if (missing.length > 0) {
    console.error(
      `[config] Missing required environment variable(s): ${missing.join(', ')}. ` +
      'Copy server/.env.example to server/.env and fill in the values.'
    );
    process.exit(1);
  }

  const nodeEnv = env.NODE_ENV || 'development';
  const port = Number(env.PORT || 5000);
  const cookieSecure = String(env.COOKIE_SECURE || 'false').toLowerCase() === 'true';

  return {
    nodeEnv,
    isProd: nodeEnv === 'production',
    isTest: nodeEnv === 'test',
    port: Number.isFinite(port) && port > 0 ? port : 5000,
    mongoUri: String(env.MONGODB_URI).trim(),
    jwtSecret: String(env.JWT_SECRET).trim(),
    cookieSecure,
    cookieName: 'clubgear_token',
    jwtExpiresIn: '8h',
    cookieMaxAgeMs: 8 * 60 * 60 * 1000,
  };
}

module.exports = { loadConfig };
