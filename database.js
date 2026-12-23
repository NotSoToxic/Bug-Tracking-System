import { MongoClient } from 'mongodb';
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const deriveKey = promisify(scrypt);

export async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const hash = await deriveKey(password, salt, 64);
  return salt + ':' + hash.toString('hex');
}

export async function matchesPassword(password, stored) {
  const [salt, hash] = stored.split(':');
  const candidate = await deriveKey(password, salt, 64);
  return timingSafeEqual(candidate, Buffer.from(hash, 'hex'));
}

export const demo = process.argv.includes('--demo');
const uri = process.env.MONGODB_URI;
if (!uri) {
  console.error('Add MONGODB_URI to .env before starting Bug Tracking System. See README.md.');
  process.exit(1);
}

const client = new MongoClient(uri, { serverSelectionTimeoutMS: 10000 });
const db = client.db(demo ? 'bug_tracking_system_demo' : 'bug_tracking_system');
export const users = db.collection('users');
export const projects = db.collection('projects');
export const tickets = db.collection('tickets');
const counters = db.collection('counters');

// Atomic increments give tickets short IDs such as BUG-024 even with simultaneous requests.
export async function nextId(collection) {
  const counter = await counters.findOneAndUpdate(
    { _id: collection.collectionName }, { $inc: { value: 1 } },
    { upsert: true, returnDocument: 'after' }
  );
  return counter.value;
}

// Keep related changes together, e.g. removing a member and unassigning their tickets.
export function transaction(work) {
  return client.withSession(session => session.withTransaction(() => work(session)));
}

try {
  await client.connect();
  await users.createIndex({ email: 1 }, { unique: true });
  await projects.createIndex({ name: 1 }, { unique: true, collation: { locale: 'en', strength: 2 } });
  await tickets.createIndex({ updatedAt: -1, _id: -1 });
  await tickets.createIndex({ projectId: 1 });
  await tickets.createIndex({ assigneeId: 1 });
  // ID 1 is reserved for the initial administrator.
  await counters.updateOne({ _id: 'users' }, { $setOnInsert: { value: 1 } }, { upsert: true });
  if (demo && !await users.findOne()) await seedDemo();
} catch (error) {
  console.error('MongoDB connection or setup failed. Check the URI, database permissions and Atlas IP access list.', error.name, error.code || '');
  await client.close();
  process.exit(1);
}

async function seedDemo() {
  const people = ['Alex Morgan', 'Sarah Chen', 'James Wilson', 'Priya Patel', 'Daniel Kim'];
  const members = await Promise.all(people.map(async (name, index) => ({
    _id: index + 1, name, email: name.split(' ')[0].toLowerCase() + '@example.com',
    password: await hashPassword('tracker123'), role: index ? 'Member' : 'Admin', version: 1
  })));
  const projectsList = [
    { _id: 1, name: 'Web App', description: 'Customer website and checkout' },
    { _id: 2, name: 'Mobile App', description: 'iOS and Android apps' },
    { _id: 3, name: 'Backend API', description: 'Shared services and integrations' },
    { _id: 4, name: 'Admin Panel', description: 'Internal tools for the support team' }
  ];
  // Title, project, status, priority, assignee, minutes since last update.
  const samples = [
    ['Login button unresponsive on Safari', 1, 'Open', 'High', 2, 5],
    ['App crashes when uploading a photo', 2, 'In progress', 'High', 3, 18],
    ['Search results show duplicate entries', 3, 'In review', 'Medium', 4, 42],
    ['Incorrect date format in reports', 4, 'Open', 'Low', 1, 65],
    ['Checkout page loads slowly', 1, 'In progress', 'Medium', 5, 135],
    ['Push notifications sent twice', 2, 'Closed', 'High', 2, 182],
    ['Password reset link expires too early', 3, 'Open', 'Medium', null, 310],
    ['Sidebar overlaps content on tablets', 4, 'In review', 'Low', 1, 431],
    ['Cart count does not update after removal', 1, 'Open', 'Medium', 4, 530],
    ['Profile image appears stretched', 2, 'Closed', 'Low', 3, 610],
    ['Session ends during a file upload', 3, 'In progress', 'High', 1, 920],
    ['User list fails to sort by name', 4, 'Open', 'Medium', 5, 1400],
    ['Order history missing older purchases', 1, 'In progress', 'High', 2, 1500],
    ['Dark mode resets on restart', 2, 'Open', 'Low', null, 1610],
    ['Empty response for invalid order ID', 3, 'In review', 'Medium', 5, 1800],
    ['CSV export skips the last row', 4, 'Closed', 'Medium', 4, 1980],
    ['Footer links open the wrong page', 1, 'Closed', 'Low', 1, 2140],
    ['Keyboard covers the submit button', 2, 'In progress', 'Medium', 3, 2200],
    ['Invoice totals rounded incorrectly', 3, 'Open', 'High', 4, 2600],
    ['Role changes take effect after refresh', 4, 'In progress', 'Low', 2, 2900],
    ['Address form accepts blank spaces', 1, 'In review', 'Low', 3, 3300],
    ['Order details disappear when offline', 2, 'Open', 'Medium', null, 4000],
    ['Timezone offset missing from events', 3, 'Closed', 'Low', 5, 5300],
    ['New accounts missing from dashboard', 4, 'Closed', 'High', 1, 6000]
  ];
  const issues = samples.map(([title, projectId, status, priority, assigneeId, minutes], i) => ({
    _id: samples.length - i, title, projectId, status, priority, assigneeId,
    updatedAt: Date.now() - minutes * 60000,
    description: i === 0
      ? 'In Safari, enter a valid email and password and click Log in. The page stays on the form. Pressing Enter still works.'
      : ''
  }));

  await transaction(async session => {
    await users.insertMany(members, { session });
    await projects.insertMany(projectsList, { session });
    await tickets.insertMany(issues, { session });
    await counters.updateOne({ _id: 'users' }, { $set: { value: members.length } }, { session });
    await counters.insertMany([
      { _id: 'projects', value: projectsList.length },
      { _id: 'tickets', value: issues.length }
    ], { session });
  });
}
