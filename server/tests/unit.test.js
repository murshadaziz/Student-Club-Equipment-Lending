const request = require('supertest');
const { spawnSync } = require('child_process');
const path = require('path');
const { createApp } = require('../src/app');
const { parseDate, escapeRegex, todayStr, offsetDate } = require('../src/utils/dates');
const { itemStatus } = require('../src/utils/itemStatus');
const { hasDangerousKey } = require('../src/middleware/sanitize');

const JSON_WRITE_HEADERS = {
  'Content-Type': 'application/json',
  'X-Requested-With': 'club-gear',
};

const TEST_CONFIG = {
  nodeEnv: 'test',
  isProd: false,
  isTest: true,
  port: 5000,
  mongoUri: 'mongodb://127.0.0.1:27017/clubgear-unit',
  jwtSecret: 'test-only-jwt-secret-key-for-unit-tests',
  cookieSecure: false,
  cookieName: 'clubgear_token',
  jwtExpiresIn: '8h',
  cookieMaxAgeMs: 8 * 60 * 60 * 1000,
};

describe('Date & regex utilities', () => {
  test('parseDate accepts valid YYYY-MM-DD and rejects impossible/malformed dates', () => {
    expect(parseDate('2026-12-25')).toBe('2026-12-25');
    expect(parseDate('2024-02-29')).toBe('2024-02-29'); // leap year
    expect(parseDate('2026-02-29')).toBeNull();
    expect(parseDate('2026-02-31')).toBeNull();
    expect(parseDate('2026-2-5')).toBeNull();
    expect(parseDate('not-a-date')).toBeNull();
    expect(parseDate(20261225)).toBeNull();
    expect(parseDate(null)).toBeNull();
  });

  test('offsetDate advances and rewinds calendar dates accurately', () => {
    expect(offsetDate(1, '2026-12-31')).toBe('2027-01-01');
    expect(offsetDate(-1, '2026-01-01')).toBe('2025-12-31');
    expect(todayStr()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  test('escapeRegex escapes metacharacters for literal search', () => {
    const escaped = escapeRegex('camera.*(pro)+$');
    const re = new RegExp(escaped, 'i');
    expect(re.test('camera.*(pro)+$')).toBe(true);
    expect(re.test('camera123pro')).toBe(false);
  });
});

describe('Computed itemStatus()', () => {
  const today = '2026-12-21';

  test('returns Under repair when condition is Needs repair even if approved ranges exist', () => {
    expect(
      itemStatus('Needs repair', [{ startDate: '2026-12-20', endDate: '2026-12-22' }], today)
    ).toBe('Under repair');
  });

  test('returns In use when today falls inside an approved range', () => {
    expect(
      itemStatus('Good', [{ startDate: '2026-12-20', endDate: '2026-12-22' }], today)
    ).toBe('In use');
  });

  test('returns Reserved when only future approved ranges exist', () => {
    expect(
      itemStatus('Fair', [{ startDate: '2026-12-25', endDate: '2026-12-27' }], today)
    ).toBe('Reserved');
  });

  test('returns Available when no active or future approved ranges exist', () => {
    expect(
      itemStatus('Good', [{ startDate: '2026-12-10', endDate: '2026-12-12' }], today)
    ).toBe('Available');
  });
});

describe('Security middleware (DB-free Express tests)', () => {
  const app = createApp(TEST_CONFIG, { authRateLimit: { max: 2, windowMs: 60000 } });

  test('hasDangerousKey detects $-prefixed and dotted keys recursively', () => {
    expect(hasDangerousKey({ email: { $ne: null } })).toBe(true);
    expect(hasDangerousKey({ 'user.role': 'manager' })).toBe(true);
    expect(hasDangerousKey([{ nested: { $gt: '' } }])).toBe(true);
    expect(hasDangerousKey({ email: 'user@club.test', purpose: 'Test $5 fee ok.' })).toBe(false);
  });

  test('GET /api/health responds 200 without auth or CSRF headers', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });

  test('CSRF guard rejects write requests without X-Requested-With or JSON Content-Type', async () => {
    const noHeader = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send({ email: 'a@b.test', password: 'secret' });
    expect(noHeader.status).toBe(403);
    expect(noHeader.body.code).toBe('csrf');

    const badType = await request(app)
      .post('/api/auth/login')
      .set('X-Requested-With', 'club-gear')
      .set('Content-Type', 'text/plain')
      .send('hello');
    expect(badType.status).toBe(403);
    expect(badType.body.code).toBe('csrf');
  });

  test('NoSQL injection payload returns 400 bad_input before reaching route handler', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .set(JSON_WRITE_HEADERS)
      .send({ email: { $ne: null } });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('bad_input');
  });

  test('Protected endpoints reject unauthenticated requests with 401', async () => {
    expect((await request(app).get('/api/auth/me')).status).toBe(401);
    expect((await request(app).get('/api/reservations')).status).toBe(401);
    expect((await request(app).get('/api/reports')).status).toBe(401);
    expect((await request(app).get('/api/summary')).status).toBe(401);
  });

  test('Validation returns 422 with per-field errors on register with weak password', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .set(JSON_WRITE_HEADERS)
      .send({
        name: 'A',
        email: 'bad-email',
        studentId: '123',
        password: 'short',
      });
    expect(res.status).toBe(422);
    expect(res.body.code).toBe('validation');
    expect(res.body.fields.name).toBeDefined();
    expect(res.body.fields.email).toBeDefined();
    expect(res.body.fields.studentId).toBeDefined();
    expect(res.body.fields.password).toBeDefined();
  });

  test('Rate limiter returns 429 after max auth requests', async () => {
    const limitedApp = createApp(TEST_CONFIG, { authRateLimit: { max: 2, windowMs: 60000 } });
    await request(limitedApp).post('/api/auth/register').set(JSON_WRITE_HEADERS).send({});
    await request(limitedApp).post('/api/auth/register').set(JSON_WRITE_HEADERS).send({});
    const third = await request(limitedApp).post('/api/auth/register').set(JSON_WRITE_HEADERS).send({});
    expect(third.status).toBe(429);
    expect(third.body.code).toBe('rate_limited');
  });

  test('config.js exits with error when required env vars are missing', () => {
    const configPath = path.resolve(__dirname, '../src/config.js');
    const result = spawnSync(
      process.execPath,
      ['-e', `require(${JSON.stringify(configPath)}).loadConfig({})`],
      { encoding: 'utf8' }
    );
    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(/MONGODB_URI/);
    expect(result.stderr).toMatch(/JWT_SECRET/);
  });

  test('config.js defaults to PORT=3000, HOST=0.0.0.0, COOKIE_SECURE=false, TRUST_PROXY=false', () => {
    const { loadConfig } = require('../src/config');
    const cfg = loadConfig({
      MONGODB_URI: 'mongodb://127.0.0.1:27017/test',
      JWT_SECRET: 'dummy-test-value',
    });
    expect(cfg.port).toBe(3000);
    expect(cfg.host).toBe('0.0.0.0');
    expect(cfg.cookieSecure).toBe(false);
    expect(cfg.trustProxy).toBe(false);
  });

  test('Unknown /api/* returns JSON 404, never HTML', async () => {
    const res = await request(app).get('/api/nope');
    expect(res.status).toBe(404);
    expect(res.headers['content-type']).toMatch(/application\/json/i);
    expect(res.body.code).toBe('not_found');
  });

  test('Helmet omits upgrade-insecure-requests and HSTS over plain HTTP (COOKIE_SECURE=false)', async () => {
    const res = await request(app).get('/api/health');
    expect(res.headers['strict-transport-security']).toBeUndefined();
    expect(res.headers['content-security-policy'] || '').not.toMatch(/upgrade-insecure-requests/i);
  });

  test('Production mode enables trust proxy=1 and HTTPS security headers when COOKIE_SECURE=true', async () => {
    const prodApp = createApp({
      ...TEST_CONFIG,
      nodeEnv: 'production',
      isProd: true,
      cookieSecure: true,
      trustProxy: false,
    });
    expect(prodApp.get('trust proxy')).toBe(1);

    const res = await request(prodApp)
      .get('/api/health')
      .set('X-Forwarded-Proto', 'https');
    expect(res.status).toBe(200);
    expect(res.headers['strict-transport-security']).toBeDefined();
    expect(res.headers['content-security-policy'] || '').toMatch(/upgrade-insecure-requests/i);
  });

  test('Serves React build HTML on / and SPA fallback /reservations when client/dist exists', async () => {
    const resHome = await request(app).get('/');
    const resSpa = await request(app).get('/reservations');
    expect(resHome.status).toBe(200);
    expect(resHome.headers['content-type']).toMatch(/text\/html/i);
    expect(resHome.text).toMatch(/Club Gear Room/);
    expect(resSpa.status).toBe(200);
    expect(resSpa.headers['content-type']).toMatch(/text\/html/i);
    expect(resSpa.text).toBe(resHome.text);
  });
});
