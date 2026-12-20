const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { User } = require('../src/models/User');
const { Item } = require('../src/models/Item');
const { Reservation } = require('../src/models/Reservation');
const { DamageReport } = require('../src/models/DamageReport');
const { offsetDate } = require('../src/utils/dates');

const DEMO_PASSWORD = 'clubgear';

async function seedDatabase({ bcryptCost = 12 } = {}) {
  await Promise.all([
    DamageReport.deleteMany({}),
    Reservation.deleteMany({}),
    Item.deleteMany({}),
    User.deleteMany({}),
  ]);

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, bcryptCost);

  const users = await User.insertMany([
    { name: 'Murshad Aziz', email: 'manager@club.test', studentId: '100001', passwordHash, role: 'manager' },
    { name: 'Armaghan Mehmood', email: 'armaghan@club.test', studentId: '200101', passwordHash, role: 'member' },
    { name: 'Rida Shah', email: 'rida@club.test', studentId: '200102', passwordHash, role: 'member' },
    { name: 'Manahil Faran', email: 'manahil@club.test', studentId: '200103', passwordHash, role: 'member' },
    { name: 'Ali Abdullah Abbasi', email: 'ali@club.test', studentId: '200104', passwordHash, role: 'member' },
  ]);

  const items = await Item.insertMany([
    { name: 'Canon DSLR camera', category: 'Media', condition: 'Good' },
    { name: 'Tripod', category: 'Media', condition: 'Good' },
    { name: 'Epson projector', category: 'Display', condition: 'Fair' },
    { name: 'Wireless mic set', category: 'Audio', condition: 'Good' },
    { name: 'Portable speaker', category: 'Audio', condition: 'Fair' },
    { name: '20m extension cable', category: 'Power', condition: 'Needs repair' },
    { name: 'Laptop', category: 'Computing', condition: 'Good' },
    { name: 'Banner stand', category: 'Display', condition: 'Good' },
  ]);

  const reservations = await Reservation.insertMany([
    { item: items[0]._id, user: users[1]._id, startDate: offsetDate(2), endDate: offsetDate(4), purpose: 'Society photoshoot', status: 'approved' },
    { item: items[2]._id, user: users[2]._id, startDate: offsetDate(-1), endDate: offsetDate(1), purpose: 'Orientation session', status: 'approved' },
    { item: items[3]._id, user: users[3]._id, startDate: offsetDate(5), endDate: offsetDate(6), purpose: 'Debate night', status: 'pending' },
    { item: items[4]._id, user: users[4]._id, startDate: offsetDate(9), endDate: offsetDate(10), purpose: 'Club social', status: 'pending' },
    {
      item: items[6]._id,
      user: users[1]._id,
      startDate: offsetDate(-10),
      endDate: offsetDate(-8),
      purpose: 'Workshop slides',
      status: 'returned',
      returnedAt: new Date(Date.now() - 8 * 86400000),
      returnChecklist: { items: [true, true, true, true], conditionAfter: 'Good' },
    },
    { item: items[1]._id, user: users[2]._id, startDate: offsetDate(3), endDate: offsetDate(4), purpose: 'Personal project', status: 'rejected' },
    { item: items[7]._id, user: users[3]._id, startDate: offsetDate(7), endDate: offsetDate(8), purpose: 'Recruitment drive', status: 'approved' },
  ]);

  const reports = await DamageReport.insertMany([
    {
      item: items[5]._id,
      reporter: users[1]._id,
      reservation: null,
      description: 'Outer insulation is frayed near the plug end and sparks when bent.',
      severity: 'major',
      status: 'open',
    },
    {
      item: items[4]._id,
      reporter: users[4]._id,
      reservation: null,
      description: 'Slight scuff and small crack near the back carry handle; audio still works.',
      severity: 'minor',
      status: 'open',
    },
    {
      item: items[6]._id,
      reporter: users[1]._id,
      reservation: reservations[4]._id,
      description: 'Keyboard spacebar felt sticky after workshop setup.',
      severity: 'minor',
      status: 'resolved',
      resolvedBy: users[0]._id,
      resolvedAt: new Date(Date.now() - 6 * 86400000),
      resolutionNote: 'Cleaned under the keys and verified typing works properly.',
    },
  ]);

  return { users, items, reservations, reports };
}

async function runCli() {
  const force = process.argv.includes('--force');
  if (process.env.NODE_ENV === 'production' && !force) {
    console.error('[seed] Refusing to drop and reseed in production without --force.');
    process.exit(1);
  }

  const mongoUri = process.env.MONGODB_URI;
  if (!mongoUri || !mongoUri.trim()) {
    console.error('[seed] Missing MONGODB_URI environment variable.');
    process.exit(1);
  }

  await mongoose.connect(mongoUri.trim());
  try {
    const { users, items, reservations, reports } = await seedDatabase({ bcryptCost: 12 });
    console.log(
      `Seed complete: ${users.length} users, ${items.length} items, ` +
      `${reservations.length} reservations, ${reports.length} damage reports.`
    );
    console.log(`Demo password for every account: ${DEMO_PASSWORD}`);
  } finally {
    await mongoose.disconnect();
  }
}

if (require.main === module) {
  runCli().catch((err) => {
    console.error('[seed] Error:', err);
    process.exit(1);
  });
}

module.exports = { seedDatabase, DEMO_PASSWORD };
