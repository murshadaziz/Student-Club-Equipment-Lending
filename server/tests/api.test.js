const mongoose = require('mongoose');
const request = require('supertest');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { createApp } = require('../src/app');
const { seedDatabase, DEMO_PASSWORD } = require('../scripts/seed');
const { offsetDate } = require('../src/utils/dates');

const CSRF_HEADER = { 'X-Requested-With': 'club-gear' };
const JSON_WRITE_HEADERS = {
  'Content-Type': 'application/json',
  'X-Requested-With': 'club-gear',
};

const TEST_CONFIG = {
  nodeEnv: 'test',
  isProd: false,
  isTest: true,
  port: 5000,
  mongoUri: 'memory',
  jwtSecret: 'test-only-jwt-secret-key-for-jest-suite',
  cookieSecure: false,
  cookieName: 'clubgear_token',
  jwtExpiresIn: '8h',
  cookieMaxAgeMs: 8 * 60 * 60 * 1000,
};

let mongoServer;
let app;
let seeded;
let itemsByName;

async function loginAgent(email, password = DEMO_PASSWORD) {
  const agent = request.agent(app);
  const res = await agent
    .post('/api/auth/login')
    .set(JSON_WRITE_HEADERS)
    .send({ email, password });
  return { agent, res };
}

beforeAll(async () => {
  if (process.env.TEST_MONGODB_URI) {
    await mongoose.connect(process.env.TEST_MONGODB_URI);
  } else {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
  }
  app = createApp(TEST_CONFIG, { authRateLimit: { max: 100, windowMs: 60000 } });
  seeded = await seedDatabase({ bcryptCost: 4 });
  itemsByName = Object.fromEntries(seeded.items.map((i) => [i.name, i]));
}, 180000);

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) {
    await mongoServer.stop();
  }
});

describe('Health & Public Inventory', () => {
  test('GET /api/health returns ok and connected db', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.db).toBe('connected');
  });

  test('GET /api/items returns seeded inventory with computed statuses', async () => {
    const res = await request(app).get('/api/items');
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(8);
    expect(res.body.shown).toBe(8);

    const byName = Object.fromEntries(res.body.items.map((i) => [i.name, i]));
    expect(byName['Canon DSLR camera'].status).toBe('Reserved');
    expect(byName['Epson projector'].status).toBe('In use');
    expect(byName['20m extension cable'].status).toBe('Under repair');
    expect(byName['Tripod'].status).toBe('Available');
  });

  test('GET /api/items escapes regex special characters in q (TC10)', async () => {
    const res1 = await request(app).get('/api/items').query({ q: '.*' });
    expect(res1.status).toBe(200);
    expect(res1.body.shown).toBe(0);

    const res2 = await request(app).get('/api/items').query({ q: "' OR 1=1 --" });
    expect(res2.status).toBe(200);
    expect(res2.body.shown).toBe(0);
  });

  test('GET /api/items rejects unknown filter values with 422', async () => {
    const res = await request(app).get('/api/items').query({ condition: 'Broken' });
    expect(res.status).toBe(422);
    expect(res.body.code).toBe('validation');
    expect(res.body.fields.condition).toBeDefined();
  });

  test('GET /api/items filters by computed status', async () => {
    const res = await request(app).get('/api/items').query({ status: 'In use' });
    expect(res.status).toBe(200);
    expect(res.body.items.every((i) => i.status === 'In use')).toBe(true);
    expect(res.body.items.some((i) => i.name === 'Epson projector')).toBe(true);
  });
});

describe('Auth: Register, Login, Logout, Me, Rate Limit & NoSQL Injection', () => {
  test('POST /api/auth/register creates member and ignores role field', async () => {
    const agent = request.agent(app);
    const res = await agent
      .post('/api/auth/register')
      .set(JSON_WRITE_HEADERS)
      .send({
        name: 'New Student',
        email: 'newstudent@club.test',
        studentId: '200999',
        password: 'strongpassword',
        role: 'manager',
      });
    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe('member');
    expect(res.body.user.passwordHash).toBeUndefined();
    expect(res.headers['set-cookie']).toBeDefined();
    expect(res.headers['set-cookie'][0]).toMatch(/HttpOnly/i);
  });

  test('POST /api/auth/register rejects duplicate email with 409', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .set(JSON_WRITE_HEADERS)
      .send({
        name: 'Dup Student',
        email: 'armaghan@club.test',
        studentId: '200888',
        password: 'strongpassword',
      });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('conflict');
  });

  test('POST /api/auth/register rejects weak password with 422', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .set(JSON_WRITE_HEADERS)
      .send({
        name: 'Short Pass',
        email: 'shortpass@club.test',
        studentId: '200777',
        password: 'short',
      });
    expect(res.status).toBe(422);
    expect(res.body.code).toBe('validation');
    expect(res.body.fields.password).toBeDefined();
  });

  test('POST /api/auth/login sets httpOnly cookie; wrong password returns 401 with same message (TC1)', async () => {
    const { res: okRes } = await loginAgent('armaghan@club.test');
    expect(okRes.status).toBe(200);
    expect(okRes.body.user.role).toBe('member');
    expect(okRes.headers['set-cookie'][0]).toMatch(/HttpOnly/i);
    expect(okRes.headers['set-cookie'][0]).toMatch(/SameSite=Lax/i);

    const badPass = await request(app)
      .post('/api/auth/login')
      .set(JSON_WRITE_HEADERS)
      .send({ email: 'armaghan@club.test', password: 'wrong-password' });
    const badEmail = await request(app)
      .post('/api/auth/login')
      .set(JSON_WRITE_HEADERS)
      .send({ email: 'nobody@club.test', password: 'wrong-password' });

    expect(badPass.status).toBe(401);
    expect(badEmail.status).toBe(401);
    expect(badPass.body.error).toBe(badEmail.body.error);
  });

  test('NoSQL injection payload {"email": {"$ne": null}} is rejected (400/422)', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .set(JSON_WRITE_HEADERS)
      .send({ email: { $ne: null }, password: { $ne: null } });
    expect([400, 422]).toContain(res.status);
    expect(res.headers['set-cookie']).toBeUndefined();
  });

  test('POST /api/auth/login enforces rate limit 429', async () => {
    const strictApp = createApp(TEST_CONFIG, { authRateLimit: { max: 2, windowMs: 60000 } });
    await request(strictApp).post('/api/auth/login').set(JSON_WRITE_HEADERS).send({ email: 'a@b.test', password: 'x' });
    await request(strictApp).post('/api/auth/login').set(JSON_WRITE_HEADERS).send({ email: 'a@b.test', password: 'x' });
    const res = await request(strictApp).post('/api/auth/login').set(JSON_WRITE_HEADERS).send({ email: 'a@b.test', password: 'x' });
    expect(res.status).toBe(429);
    expect(res.body.code).toBe('rate_limited');
  });

  test('GET /api/auth/me and POST /api/auth/logout (TC11)', async () => {
    const { agent } = await loginAgent('armaghan@club.test');
    const me = await agent.get('/api/auth/me');
    expect(me.status).toBe(200);
    expect(me.body.user.role).toBe('member');
    expect(me.body.user.passwordHash).toBeUndefined();

    const logout = await agent.post('/api/auth/logout').set(JSON_WRITE_HEADERS).send({});
    expect(logout.status).toBe(200);

    const after = await agent.get('/api/auth/me');
    expect(after.status).toBe(401);
  });
});

describe('CSRF, Auth, Roles, Validation & Reservation CRUD (TC1–TC10)', () => {
  let armaghan;
  let rida;
  let manager;
  let createdId;

  beforeAll(async () => {
    armaghan = (await loginAgent('armaghan@club.test')).agent;
    rida = (await loginAgent('rida@club.test')).agent;
    manager = (await loginAgent('manager@club.test')).agent;
  });

  test('TC3: Unauthenticated requests to protected endpoints return 401', async () => {
    expect((await request(app).get('/api/reservations')).status).toBe(401);
    expect((await request(app).post('/api/reservations').set(JSON_WRITE_HEADERS).send({})).status).toBe(401);
    expect((await request(app).get('/api/reports')).status).toBe(401);
    expect((await request(app).get('/api/summary')).status).toBe(401);
    expect((await request(app).post('/api/auth/logout').set(JSON_WRITE_HEADERS).send({})).status).toBe(401);
  });

  test('TC6: Missing CSRF header or wrong Content-Type returns 403 csrf', async () => {
    const noHeader = await armaghan
      .post('/api/reservations')
      .set('Content-Type', 'application/json')
      .send({});
    expect(noHeader.status).toBe(403);
    expect(noHeader.body.code).toBe('csrf');

    const badType = await armaghan
      .post('/api/reservations')
      .set(CSRF_HEADER)
      .set('Content-Type', 'text/plain')
      .send('hello');
    expect(badType.status).toBe(403);
    expect(badType.body.code).toBe('csrf');
  });

  test('TC1: Validation errors on empty, past, impossible, end<start, repair, unknown item', async () => {
    const empty = await armaghan.post('/api/reservations').set(JSON_WRITE_HEADERS).send({});
    expect(empty.status).toBe(422);
    expect(empty.body.fields.itemId).toBeDefined();
    expect(empty.body.fields.startDate).toBeDefined();
    expect(empty.body.fields.endDate).toBeDefined();
    expect(empty.body.fields.purpose).toBeDefined();

    const bannerId = String(itemsByName['Banner stand']._id);
    const cableId = String(itemsByName['20m extension cable']._id);

    const endBefore = await armaghan.post('/api/reservations').set(JSON_WRITE_HEADERS).send({
      itemId: bannerId, startDate: offsetDate(5), endDate: offsetDate(3), purpose: 'Banner for recruitment',
    });
    expect(endBefore.status).toBe(422);
    expect(endBefore.body.fields.endDate).toBeDefined();

    const past = await armaghan.post('/api/reservations').set(JSON_WRITE_HEADERS).send({
      itemId: bannerId, startDate: '2020-01-01', endDate: '2020-01-02', purpose: 'Past booking',
    });
    expect(past.status).toBe(422);
    expect(past.body.fields.startDate).toBeDefined();

    const impossible = await armaghan.post('/api/reservations').set(JSON_WRITE_HEADERS).send({
      itemId: bannerId, startDate: '2026-02-31', endDate: '2026-03-01', purpose: 'Impossible date',
    });
    expect(impossible.status).toBe(422);
    expect(impossible.body.fields.startDate).toBeDefined();

    const needsRepair = await armaghan.post('/api/reservations').set(JSON_WRITE_HEADERS).send({
      itemId: cableId, startDate: offsetDate(20), endDate: offsetDate(21), purpose: 'Power cable needed',
    });
    expect(needsRepair.status).toBe(422);
    expect(needsRepair.body.fields.itemId).toBeDefined();

    const unknownItem = await armaghan.post('/api/reservations').set(JSON_WRITE_HEADERS).send({
      itemId: new mongoose.Types.ObjectId().toString(),
      startDate: offsetDate(20),
      endDate: offsetDate(21),
      purpose: 'Unknown item booking',
    });
    expect(unknownItem.status).toBe(422);
    expect(unknownItem.body.fields.itemId).toBeDefined();
  });

  test('TC2: Create, update, and read back a pending reservation', async () => {
    const bannerId = String(itemsByName['Banner stand']._id);
    const createRes = await armaghan.post('/api/reservations').set(JSON_WRITE_HEADERS).send({
      itemId: bannerId,
      startDate: offsetDate(20),
      endDate: offsetDate(21),
      purpose: 'Banner for open day',
    });
    expect(createRes.status).toBe(201);
    expect(createRes.body.reservation.status).toBe('pending');
    createdId = createRes.body.reservation.id;

    const updateRes = await armaghan.put(`/api/reservations/${createdId}`).set(JSON_WRITE_HEADERS).send({
      itemId: bannerId,
      startDate: offsetDate(22),
      endDate: offsetDate(23),
      purpose: 'Banner for the open day',
    });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.reservation.purpose).toBe('Banner for the open day');

    const listRes = await armaghan.get('/api/reservations');
    expect(listRes.status).toBe(200);
    const found = listRes.body.reservations.find((r) => r.id === createdId);
    expect(found).toBeDefined();
    expect(found.startDate).toBe(offsetDate(22));
  });

  test('TC4: Ownership prevents editing, deleting, or listing another member booking', async () => {
    const bannerId = String(itemsByName['Banner stand']._id);
    const putRes = await rida.put(`/api/reservations/${createdId}`).set(JSON_WRITE_HEADERS).send({
      itemId: bannerId,
      startDate: offsetDate(40),
      endDate: offsetDate(41),
      purpose: 'Taking over booking',
    });
    expect(putRes.status).toBe(403);
    expect(putRes.body.code).toBe('forbidden');

    const delRes = await rida.delete(`/api/reservations/${createdId}`).set(JSON_WRITE_HEADERS).send({});
    expect(delRes.status).toBe(403);

    const listRes = await rida.get('/api/reservations');
    expect(listRes.status).toBe(200);
    expect(listRes.body.reservations.some((r) => r.id === createdId)).toBe(false);
  });

  test('TC5: Only manager can decide and return; editing approved booking returns 409', async () => {
    const mDecide = await armaghan
      .post(`/api/reservations/${createdId}/decision`)
      .set(JSON_WRITE_HEADERS)
      .send({ decision: 'approved' });
    expect(mDecide.status).toBe(403);

    const mReturn = await armaghan
      .post(`/api/reservations/${seeded.reservations[0]._id}/return`)
      .set(JSON_WRITE_HEADERS)
      .send({ condition: 'Good', checklist: [true, true, true, true] });
    expect(mReturn.status).toBe(403);

    const approve = await manager
      .post(`/api/reservations/${createdId}/decision`)
      .set(JSON_WRITE_HEADERS)
      .send({ decision: 'approved' });
    expect(approve.status).toBe(200);
    expect(approve.body.reservation.status).toBe('approved');

    const editAfter = await armaghan.put(`/api/reservations/${createdId}`).set(JSON_WRITE_HEADERS).send({
      itemId: String(itemsByName['Banner stand']._id),
      startDate: offsetDate(24),
      endDate: offsetDate(25),
      purpose: 'Edit after approval',
    });
    expect(editAfter.status).toBe(409);
    expect(editAfter.body.code).toBe('not_editable');
  });

  test('TC7: Overlapping booking dates return 409 conflict', async () => {
    const res = await armaghan.post('/api/reservations').set(JSON_WRITE_HEADERS).send({
      itemId: String(itemsByName['Banner stand']._id),
      startDate: offsetDate(7),
      endDate: offsetDate(8),
      purpose: 'Overlaps seeded approved booking',
    });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('conflict');
  });

  test('TC8: Return checklist validation, condition update, and double-return 409', async () => {
    const projectorResId = String(seeded.reservations[1]._id);

    const incomplete = await manager
      .post(`/api/reservations/${projectorResId}/return`)
      .set(JSON_WRITE_HEADERS)
      .send({ condition: 'Good', checklist: [true, true, false, true] });
    expect(incomplete.status).toBe(422);

    const malformed = await manager
      .post(`/api/reservations/${projectorResId}/return`)
      .set(JSON_WRITE_HEADERS)
      .send({ condition: 'Good', checklist: 'yes' });
    expect(malformed.status).toBe(422);

    const valid = await manager
      .post(`/api/reservations/${projectorResId}/return`)
      .set(JSON_WRITE_HEADERS)
      .send({ condition: 'Needs repair', checklist: [true, true, false, true] });
    expect(valid.status).toBe(200);
    expect(valid.body.reservation.status).toBe('returned');

    const itemCheck = await request(app).get('/api/items').query({ q: 'projector' });
    expect(itemCheck.body.items[0].status).toBe('Under repair');

    const twice = await manager
      .post(`/api/reservations/${projectorResId}/return`)
      .set(JSON_WRITE_HEADERS)
      .send({ condition: 'Fair', checklist: [true, true, true, true] });
    expect(twice.status).toBe(409);
    expect(twice.body.code).toBe('not_approved');
  });

  test('TC9: Cancel own pending reservation, delete twice 404, bad id 400', async () => {
    const created = await armaghan.post('/api/reservations').set(JSON_WRITE_HEADERS).send({
      itemId: String(itemsByName['Tripod']._id),
      startDate: offsetDate(50),
      endDate: offsetDate(51),
      purpose: 'Booking to cancel',
    });
    const cancelId = created.body.reservation.id;

    const del1 = await armaghan.delete(`/api/reservations/${cancelId}`).set(JSON_WRITE_HEADERS).send({});
    expect(del1.status).toBe(200);
    expect(del1.body.deleted).toBe(true);

    const del2 = await armaghan.delete(`/api/reservations/${cancelId}`).set(JSON_WRITE_HEADERS).send({});
    expect(del2.status).toBe(404);

    const badId = await armaghan.delete('/api/reservations/not-an-object-id').set(JSON_WRITE_HEADERS).send({});
    expect(badId.status).toBe(400);
    expect(badId.body.code).toBe('bad_id');
  });

  test('TC10: Unsupported HTTP method returns 405', async () => {
    const res = await armaghan
      .patch(`/api/reservations/${createdId}`)
      .set(JSON_WRITE_HEADERS)
      .send({});
    expect(res.status).toBe(405);
  });
});

describe('Damage Reports & Summary Dashboard', () => {
  let armaghan;
  let rida;
  let manager;
  let majorReportId;

  beforeAll(async () => {
    armaghan = (await loginAgent('armaghan@club.test')).agent;
    rida = (await loginAgent('rida@club.test')).agent;
    manager = (await loginAgent('manager@club.test')).agent;
  });

  test('Member files major report -> item becomes Needs repair; member cannot resolve; manager resolves; resolve twice 409', async () => {
    const tripodId = String(itemsByName['Tripod']._id);
    const create = await armaghan.post('/api/reports').set(JSON_WRITE_HEADERS).send({
      itemId: tripodId,
      description: 'Tripod leg lock snapped completely during shoot.',
      severity: 'major',
    });
    expect(create.status).toBe(201);
    majorReportId = create.body.report.id;

    const itemAfterMajor = await request(app).get('/api/items').query({ q: 'Tripod' });
    expect(itemAfterMajor.body.items[0].condition).toBe('Needs repair');
    expect(itemAfterMajor.body.items[0].status).toBe('Under repair');

    // Member only sees own reports
    const ridaReports = await rida.get('/api/reports');
    expect(ridaReports.status).toBe(200);
    expect(ridaReports.body.reports.some((r) => r.id === majorReportId)).toBe(false);

    // Member cannot resolve
    const forbid = await armaghan
      .patch(`/api/reports/${majorReportId}/resolve`)
      .set(JSON_WRITE_HEADERS)
      .send({ resolutionNote: 'Trying to resolve', conditionAfter: 'Good' });
    expect(forbid.status).toBe(403);

    // Manager resolves and restores condition
    const resolve = await manager
      .patch(`/api/reports/${majorReportId}/resolve`)
      .set(JSON_WRITE_HEADERS)
      .send({ resolutionNote: 'Replaced leg lock clamp.', conditionAfter: 'Good' });
    expect(resolve.status).toBe(200);
    expect(resolve.body.report.status).toBe('resolved');
    expect(resolve.body.itemUpdated).toBe(true);

    const itemRestored = await request(app).get('/api/items').query({ q: 'Tripod' });
    expect(itemRestored.body.items[0].condition).toBe('Good');

    // Resolve twice -> 409
    const resolveAgain = await manager
      .patch(`/api/reports/${majorReportId}/resolve`)
      .set(JSON_WRITE_HEADERS)
      .send({ resolutionNote: 'Again' });
    expect(resolveAgain.status).toBe(409);
  });

  test('GET /api/summary returns counts for manager, 403 for member', async () => {
    const memberRes = await armaghan.get('/api/summary');
    expect(memberRes.status).toBe(403);

    const managerRes = await manager.get('/api/summary');
    expect(managerRes.status).toBe(200);
    expect(managerRes.body.itemsByStatus).toBeDefined();
    expect(managerRes.body.reservationsByStatus).toBeDefined();
    expect(typeof managerRes.body.openDamageReports).toBe('number');
    expect(Array.isArray(managerRes.body.topBorrowedItems)).toBe(true);
    expect(managerRes.body.topBorrowedItems.length).toBeLessThanOrEqual(3);
  });
});
