import express from 'express';
import { rateLimit } from 'express-rate-limit';
import { parseCookie } from 'cookie';
import { SignJWT, jwtVerify } from 'jose';
import { randomBytes } from 'node:crypto';
import { join } from 'node:path';
import { buildSync } from 'esbuild';
import { demo, users, projects, tickets, nextId, transaction, hashPassword, matchesPassword } from './database.js';

const app = express();
const port = Number(process.env.PORT || (demo ? 3001 : 3000));
const publicDirectory = join(import.meta.dirname, 'public');
const secret = process.env.JWT_SECRET ? Buffer.from(process.env.JWT_SECRET) : randomBytes(32);
const cookieName = demo ? 'bug_tracking_system_demo_session' : 'bug_tracking_system_session';
const hasUsers = async () => Boolean(await users.findOne({}, { projection: { _id: 1 } }));
app.disable('x-powered-by');

// Rebuild React on refresh in development. Normal startup builds it once.
function buildFrontend() {
  return buildSync({
    entryPoints: ['App.js'], bundle: true, write: false, minify: true,
    loader: { '.js': 'jsx' }, jsx: 'automatic'
  }).outputFiles[0].text;
}
const bundle = process.env.VERCEL || process.argv.includes('--dev') ? null : buildFrontend();
app.use((req, res, next) => {
  res.set('Content-Security-Policy', "default-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'");
  next();
});
app.get('/', (req, res) => res.send(`<!doctype html>
  <html lang="en">
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1">
      <title>Bug Tracking System</title>
      <link rel="stylesheet" href="/styles.css">
      <script src="/app.js" defer></script>
    </head>
    <body><div id="root"></div></body>
  </html>`));
app.get('/app.js', (req, res) => {
  if (bundle !== null) return res.type('js').send(bundle);
  if (process.env.VERCEL) return res.sendFile('app.js', { root: publicDirectory });
  res.type('js').send(buildFrontend());
});
app.get('/favicon.ico', (req, res) => res.sendStatus(204));
app.get('/styles.css', (req, res) => res.sendFile(
  'styles.css', { root: process.env.VERCEL ? publicDirectory : import.meta.dirname }
));
app.get('/inter.woff2', (req, res) => res.sendFile(
  process.env.VERCEL ? 'inter.woff2' : 'node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2',
  { root: process.env.VERCEL ? publicDirectory : import.meta.dirname }
));

// Input validation shared by the forms.
function fail(status, message) {
  throw Object.assign(new Error(message), { status });
}

function field(value, label, max = 100, required = true) {
  const text = typeof value === 'string' ? value.trim() : '';
  if (required && !text) fail(400, label + ' is required.');
  if (text.length > max) fail(400, label + ' is too long.');
  return text;
}

function id(value) {
  if (typeof value !== 'number' && typeof value !== 'string') fail(400, 'Invalid ID.');
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < 1 || String(number) !== String(value)) {
    fail(400, 'Invalid ID.');
  }
  return number;
}

function choice(value, options) {
  if (!options.includes(value)) fail(400, 'Choose one of ' + options.join(', ') + '.');
  return value;
}

function found(row) {
  if (!row) fail(404, 'That record no longer exists.');
  return row;
}

function emailAddress(value) {
  const email = field(value, 'Email', 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(400, 'Enter a valid email address.');
  return email;
}

// Convert MongoDB's _id to the id used by React. Never send password hashes or session versions.
function record(document) {
  const { _id, password, version, ...fields } = found(document);
  return { id: _id, ...fields };
}

// Authentication
app.use('/api', express.json({ limit: '32kb' }), async (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  if (['POST', 'PUT'].includes(req.method) && (!req.is('json') || !req.body || Array.isArray(req.body))) {
    fail(400, 'Send a JSON object.');
  }
  const token = parseCookie(req.headers.cookie || '')[cookieName];
  if (token) {
    const session = await jwtVerify(token, secret, { algorithms: ['HS256'], audience: cookieName })
      .catch(() => null);
    if (session) {
      req.user = await users.findOne({ _id: Number(session.payload.sub), version: session.payload.version });
    }
  }
  next();
});

async function signIn(res, user) {
  const token = await new SignJWT({ version: user.version })
    .setProtectedHeader({ alg: 'HS256' }).setSubject(String(user._id))
    .setAudience(cookieName).setExpirationTime('8h').sign(secret);
  res.cookie(cookieName, token, { httpOnly: true, sameSite: 'strict', secure: res.req.secure, maxAge: 8 * 3600000 });
  res.json(record(user));
}

app.get('/api/session', async (req, res) => {
  res.json({ user: req.user ? record(req.user) : null, setup: !await hasUsers(), demo });
});

const attempts = rateLimit({
  windowMs: 15 * 60000, limit: 20, skipSuccessfulRequests: true,
  message: { error: 'Too many attempts. Try again in 15 minutes.' }
});
app.post('/api/login', attempts, async (req, res) => {
  const { email, password } = req.body;
  const user = await users.findOne({ email: emailAddress(email) });
  if (!user || typeof password !== 'string' || !await matchesPassword(password, user.password)) {
    fail(401, 'Incorrect email or password.');
  }
  await signIn(res, user);
});

async function userValues(body, editing = false) {
  const name = field(body.name, 'Name', 60);
  const email = emailAddress(body.email);
  const role = choice(body.role, ['Admin', 'Member']);
  if (editing && !body.password) return { name, email, role };
  if (typeof body.password !== 'string' || body.password.length < 8 || body.password.length > 128) {
    fail(400, 'Use a password with 8 to 128 characters.');
  }
  return { name, email, role, password: await hashPassword(body.password) };
}

app.post('/api/setup', attempts, async (req, res) => {
  if (await hasUsers()) fail(409, 'Setup is complete. Please sign in.');
  const values = await userValues({ ...req.body, role: 'Admin' });
  const admin = { _id: 1, ...values, version: 1 };
  await users.insertOne(admin);
  await signIn(res.status(201), admin);
});

// Everything below requires a valid session. Permissions are checked on the server.
app.use('/api', (req, res, next) => {
  if (!req.user) fail(401, 'Please sign in again.');
  next();
});

function admin(req, res, next) {
  if (req.user.role !== 'Admin') fail(403, 'Only an admin can do that.');
  next();
}

app.post('/api/logout', async (req, res) => {
  await users.updateOne({ _id: req.user._id }, { $inc: { version: 1 } });
  res.clearCookie(cookieName).sendStatus(204);
});

// All three resources support reading a list or a single record.
function readRoutes(collection, sort) {
  const path = '/api/' + collection.collectionName;
  app.get(path, async (req, res) => {
    const documents = await collection.find({}, { projection: { password: 0, version: 0 } }).sort(sort).toArray();
    res.json(documents.map(record));
  });
  app.get(path + '/:id', async (req, res) => {
    res.json(record(await collection.findOne({ _id: id(req.params.id) })));
  });
}

readRoutes(users, { name: 1 });
readRoutes(projects, { _id: 1 });
readRoutes(tickets, { updatedAt: -1, _id: -1 });

// Team
app.post('/api/users', admin, async (req, res) => {
  const values = await userValues(req.body);
  const user = { _id: await nextId(users), ...values, version: 1 };
  await users.insertOne(user);
  res.status(201).json(record(user));
});
app.put('/api/users/:id', admin, async (req, res) => {
  const target = id(req.params.id);
  const self = target === req.user._id;
  if (self && req.body.role !== 'Admin') fail(409, 'You cannot remove your own admin role.');
  const values = await userValues(req.body, true);
  const update = { $set: values };
  if (values.password) update.$inc = { version: 1 };
  const user = found(await users.findOneAndUpdate({ _id: target }, update, { returnDocument: 'after' }));
  if (self && values.password) return signIn(res, user);
  res.json(record(user));
});
app.delete('/api/users/:id', admin, async (req, res) => {
  const target = id(req.params.id);
  if (target === req.user._id) fail(409, 'You cannot delete your own account.');
  await transaction(async session => {
    found(await users.findOneAndDelete({ _id: target }, { session }));
    await tickets.updateMany({ assigneeId: target }, { $set: { assigneeId: null, updatedAt: Date.now() } }, { session });
  });
  res.sendStatus(204);
});

// Projects
function projectValues(body) {
  const name = field(body.name, 'Project name', 60);
  const description = field(body.description, 'Description', 1000, false);
  return { name, description };
}

app.post('/api/projects', admin, async (req, res) => {
  const project = { ...projectValues(req.body), _id: await nextId(projects) };
  await projects.insertOne(project);
  res.status(201).json(record(project));
});
app.put('/api/projects/:id', admin, async (req, res) => {
  const project = await projects.findOneAndUpdate({ _id: id(req.params.id) },
    { $set: projectValues(req.body) }, { returnDocument: 'after' });
  res.json(record(project));
});
app.delete('/api/projects/:id', admin, async (req, res) => {
  const target = id(req.params.id);
  await transaction(async session => {
    if (await tickets.findOne({ projectId: target }, { session })) {
      fail(409, 'Move or delete the tickets in this project first.');
    }
    found(await projects.findOneAndDelete({ _id: target }, { session }));
  });
  res.sendStatus(204);
});

// Tickets
async function sendAssignmentEmail(ticket, { member, projectName }, assignedBy) {
  const { EMAILJS_SERVICE_ID, EMAILJS_TEMPLATE_ID, EMAILJS_PUBLIC_KEY, EMAILJS_PRIVATE_KEY } = process.env;
  if (!EMAILJS_SERVICE_ID || !EMAILJS_TEMPLATE_ID || !EMAILJS_PUBLIC_KEY) return 'disabled';

  try {
    const response = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(5000),
      body: JSON.stringify({
        service_id: EMAILJS_SERVICE_ID,
        template_id: EMAILJS_TEMPLATE_ID,
        user_id: EMAILJS_PUBLIC_KEY,
        accessToken: EMAILJS_PRIVATE_KEY || undefined,
        template_params: {
          to_email: member.email,
          to_name: member.name,
          assigned_by: assignedBy,
          ticket_id: 'BUG-' + String(ticket.id).padStart(3, '0'),
          ticket_title: ticket.title,
          project_name: projectName,
          priority: ticket.priority,
          status: ticket.status
        }
      })
    });
    if (response.ok) return 'accepted';
    console.warn('EmailJS rejected assignment for ticket', ticket.id, 'HTTP', response.status);
  } catch (error) {
    console.warn('EmailJS request failed for ticket', ticket.id, error.name);
  }
  return 'failed';
}

async function saveTicket(req, res) {
  const body = req.body;
  const values = {
    title: field(body.title, 'Title', 150),
    description: field(body.description, 'Description', 4000, false),
    projectId: id(body.projectId),
    assigneeId: body.assigneeId == null || body.assigneeId === '' ? null : id(body.assigneeId),
    status: choice(body.status, ['Open', 'In progress', 'In review', 'Closed']),
    priority: choice(body.priority, ['Low', 'Medium', 'High']),
    updatedAt: Date.now()
  };
  const editing = req.method === 'PUT';
  const target = editing ? id(req.params.id) : await nextId(tickets);

  const assignment = await transaction(async session => {
    // Touch both linked records in the transaction so a simultaneous deletion cannot leave a broken reference.
    const activity = { $set: { lastActivity: values.updatedAt } };
    const project = await projects.findOneAndUpdate({ _id: values.projectId }, activity,
      { session, projection: { name: 1 } });
    if (!project) fail(400, 'Choose an existing project.');
    let member;
    if (values.assigneeId) {
      member = await users.findOneAndUpdate({ _id: values.assigneeId }, activity,
        { session, projection: { name: 1, email: 1 } });
      if (!member) fail(400, 'Choose a team member.');
    }
    if (editing) {
      const previous = await tickets.findOneAndUpdate({ _id: target }, { $set: values },
        { session, returnDocument: 'before', projection: { assigneeId: 1 } });
      if (found(previous).assigneeId === values.assigneeId) return null;
    } else {
      await tickets.insertOne({ _id: target, ...values }, { session });
    }
    return member ? { member, projectName: project.name } : null;
  });

  // MongoDB can retry the transaction. Send only once, after it commits.
  const ticket = { id: target, ...values };
  if (assignment && !demo) {
    ticket.assignmentEmail = await sendAssignmentEmail(ticket, assignment, req.user.name);
  }
  res.status(editing ? 200 : 201).json(ticket);
}

app.post('/api/tickets', saveTicket);
app.put('/api/tickets/:id', saveTicket);
app.delete('/api/tickets/:id', admin, async (req, res) => {
  found(await tickets.findOneAndDelete({ _id: id(req.params.id) }));
  res.sendStatus(204);
});

app.use('/api', (req, res) => res.status(404).json({ error: 'Unknown endpoint.' }));
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON.' });
  if (err.code === 11000) {
    const message = err.keyPattern?.email ? 'That email is in use.' : 'That name is in use.';
    return res.status(409).json({ error: message });
  }
  if (err.status) return res.status(err.status).json({ error: err.message });
  console.error(err.name, err.code);
  res.status(500).json({ error: 'Something went wrong. Please try again.' });
});

app.listen(port, process.env.HOST || '127.0.0.1', error => {
  if (error?.code === 'EADDRINUSE') {
    console.error('Port ' + port + ' is busy. Stop the other server with Ctrl+C or set PORT in .env.');
    process.exit(1);
  }
  if (error) throw error;
  console.log('Bug Tracking System running at http://127.0.0.1:' + port + (demo ? '/#demo' : '/'));
});
