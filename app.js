require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcrypt');
const User = require('./models/user');
const Course = require('./models/coursemodel');
const app = express();
const { MONGO_URL, JWT_SECRET, PORT = '8000' } = process.env;
if (!MONGO_URL || !JWT_SECRET || JWT_SECRET.length < 32) {
  throw new Error('Set MONGO_URL and a random JWT_SECRET of at least 32 characters');
}
const cookie = { httpOnly: true, sameSite: 'lax', secure: process.env.COOKIE_SECURE !== 'false' };
const wrap = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
app.disable('x-powered-by');
app.set('view engine', 'ejs');
app.use(express.static('public'));
app.use(express.urlencoded({ extended: false, limit: '32kb' }));
app.use(express.json({ limit: '32kb' }));
app.use(require('cookie-parser')());
app.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  if (req.method === 'POST' && req.get('Sec-Fetch-Site') === 'cross-site') return res.sendStatus(403);
  next();
});
app.get('/health', (req, res) => {
  const ok = mongoose.connection.readyState === 1;
  res.status(ok ? 200 : 503).json({ ok });
});
app.get('/login', (req, res) => res.render('login'));
app.get('/signup', (req, res) => res.render('signup'));
app.post(['/login', '/create2'], wrap(async (req, res) => {
  const { username, password } = req.body;
  if (typeof username !== 'string' || !username.trim() || username.length > 100 ||
    typeof password !== 'string' || !password || Buffer.byteLength(password) > 72)
    return res.status(400).send('Check username and password');
  if (req.path.toLowerCase().replace(/\/$/, '') === '/create2') {
    if (password.length < 8) return res.status(400).send('Use at least 8 characters');
    await User.create({ username, password: await bcrypt.hash(password, 12) });
    return res.redirect('/login');
  }
  const user = await User.findOne({ username });
  if (!user || !(await bcrypt.compare(password, user.password))) return res.sendStatus(401);
  const token = jwt.sign({ sub: String(user._id) }, JWT_SECRET, { expiresIn: '8h' });
  res.cookie('token', token, { ...cookie, maxAge: 28800000 }).redirect('/Home');
}));
app.get('/logout', (req, res) => res.clearCookie('token', cookie).redirect('/Home'));
app.use((req, res, next) => {
  try {
    const claims = jwt.verify(req.cookies.token, JWT_SECRET, { algorithms: ['HS256'] });
    if (mongoose.isObjectIdOrHexString(claims.sub)) req.owner = claims.sub;
  } catch { /* Missing, expired or invalid cookie. */ }
  next();
});
app.get('/Home', (req, res) => res.render('Home', { cookies: { token: !!req.owner } }));
app.use((req, res, next) => req.owner ? next() : res.redirect('/login'));
app.get('/', (req, res) => res.render('index'));
const categories = new Map([['Tech', 'tech'], ['NonTech', 'nontech'], ['Others', 'others']]);
const titles = new Map([['/all', 'All Courses'], ['/tech', 'Tech Courses'], ['/nontech', 'Non-Tech Courses'], ['/others', 'Other Courses']]);
const listPath = path => titles.has(path) ? path : '/all';
for (const [Type, view] of [...categories, [null, 'all']]) {
  app.get('/' + view, wrap(async (req, res) => {
    const returnTo = '/' + view;
    const query = { owner: req.owner };
    if (Type) query.Type = Type;
    res.render('course-list', { title: titles.get(returnTo), returnTo, course: await Course.find(query) });
  }));
}
app.param('id', (req, res, next, id) => {
  if (!mongoose.isObjectIdOrHexString(id)) return res.sendStatus(404);
  req.courseFilter = { _id: id, owner: req.owner };
  next();
});
app.post(['/create', '/update/:id'], wrap(async (req, res) => {
  const current = req.courseFilter ? await Course.findOne(req.courseFilter).lean() : null;
  if (req.courseFilter && !current) return res.sendStatus(404);
  const fields = {};
  for (const key of ['name', 'image', 'code', 'credit', 'Type', 'Description']) {
    const value = req.body[key] ?? current?.[key] ?? '';
    if (typeof value !== 'string' && !(key === 'credit' && typeof value === 'number')) return res.sendStatus(400);
    fields[key] = String(value).trim();
  }
  const returnTo = listPath(req.body.returnTo);
  let error = '';
  if (!fields.name) error = 'Enter a course name.';
  else if (!categories.has(fields.Type)) error = 'Choose a course category.';
  else if (!fields.credit || !Number.isFinite(Number(fields.credit)) || Number(fields.credit) < 0)
    error = 'Enter a credit value of zero or more.';
  if (error) {
    if (!current) return res.status(400).send(error);
    return res.status(400).render('edit', { course: { ...fields, _id: current._id }, error, returnTo });
  }
  fields.credit = Number(fields.credit);
  const category = '/' + categories.get(fields.Type);
  if (current) {
    if (!await Course.findOneAndUpdate(req.courseFilter, { $set: fields }, { runValidators: true })) return res.sendStatus(404);
    return res.redirect(returnTo === '/all' ? returnTo : category);
  }
  await Course.create({ owner: req.owner, ...fields });
  res.redirect(category);
}));
for (const [route, view] of [['edit', 'edit'], ['Description', 'Description'], ['delete', 'confirm-delete']]) {
  app.get('/' + route + '/:id', wrap(async (req, res) => {
    const course = await Course.findOne(req.courseFilter);
    if (!course) return res.sendStatus(404);
    res.render(view, { course, returnTo: listPath(req.query.returnTo), error: '' });
  }));
}
app.post('/delete/:id', wrap(async (req, res) => {
  if (!await Course.findOneAndDelete(req.courseFilter)) return res.sendStatus(404);
  res.redirect(listPath(req.body.returnTo));
}));
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err.code === 11000) return res.status(409).send('Username already registered');
  console.error(err.name, err.code);
  res.sendStatus(err.status || 500);
});
async function start() {
  await mongoose.connect(MONGO_URL, { serverSelectionTimeoutMS: 10000 });
  await User.collection.createIndex({ username: 1 }, { unique: true });
  const server = app.listen(Number(PORT), '0.0.0.0', () => console.log('Listening on', PORT));
  process.once('SIGTERM', () => server.close(() => mongoose.disconnect()));
}
start().catch(err => {
  const safeMessage = String(err.message)
    .replace(/mongodb(?:\+srv)?:\/\/\S+/gi, '[REDACTED]');

  console.error("Error name:", err.name);
  console.error("Error message:", safeMessage);
  console.error("Error code:", err.code);
  console.error("Location:", err.stack?.split('\n').slice(1, 5));

  process.exit(1);
});