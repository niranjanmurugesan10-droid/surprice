import dotenv from 'dotenv'
import express from 'express'
import cors from 'cors'
import mongoose from 'mongoose'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import crypto from 'crypto'
import path from 'path'
import fs from 'fs'
import { fileURLToPath } from 'url'
import { User, Surprise, PinAttempt } from './models.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
dotenv.config({ path: path.join(__dirname, '.env') })
const { MONGO_URI, JWT_SECRET, ADMIN_EMAIL = '', ADMIN_PASSWORD = '', PORT = 5000 } = process.env
const adminEmail = ADMIN_EMAIL.trim().toLowerCase()
if (!MONGO_URI || !JWT_SECRET) { console.error('Set MONGO_URI and JWT_SECRET in server/.env'); process.exit(1) }
if ((adminEmail && ADMIN_PASSWORD.length < 6) || (!adminEmail && ADMIN_PASSWORD)) {
  console.error('Set both ADMIN_EMAIL and an ADMIN_PASSWORD of at least 6 characters in server/.env')
  process.exit(1)
}

const app = express()
app.set('trust proxy', 1)
app.use(cors()); app.use(express.json({ limit: '300kb' }))
app.get('/api/health', (_, res) => res.json({
  status: 'ok',
  revision: process.env.VERCEL_GIT_COMMIT_SHA || null
}))

/* ---------- auth ---------- */
const sign = u => jwt.sign({ id: u._id }, JWT_SECRET, { expiresIn: '30d' })
const pub = u => ({ id: u._id, email: u.email, whatsapp: u.whatsapp, role: u.role })
const wrap = fn => (req, res) => fn(req, res).catch(e => { console.error(e); res.status(500).json({ error: 'Server error' }) })

async function auth(req, res, next) {
  try {
    const { id } = jwt.verify((req.headers.authorization || '').replace('Bearer ', ''), JWT_SECRET)
    req.user = await User.findById(id)
    if (!req.user) throw 0
    next()
  } catch { res.status(401).json({ error: 'Login pannunga' }) }
}
const admin = (req, res, next) => (req.user.role === 'admin' ? next() : res.status(403).json({ error: 'Admins only' }))

app.post('/api/auth/register', wrap(async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase(), pw = String(req.body.password || '')
  const whatsapp = String(req.body.whatsapp || '').replace(/[^\d+]/g, '')
  if (!/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ error: 'Valid email kudunga' })
  if (email === adminEmail) return res.status(400).json({ error: 'Admin account is managed by the server configuration' })
  if (pw.length < 6) return res.status(400).json({ error: 'Password min 6 characters' })
  if (!/^\+?\d{7,15}$/.test(whatsapp)) return res.status(400).json({ error: 'Enter a valid WhatsApp number with country code' })
  if (await User.findOne({ email })) return res.status(400).json({ error: 'Intha email already irukku, login pannunga' })
  const u = await User.create({ email, password: await bcrypt.hash(pw, 10), whatsapp, role: 'user' })
  res.json({ token: sign(u), user: pub(u) })
}))

app.post('/api/auth/login', wrap(async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase()
  const u = await User.findOne({ email })
  if (!u || !(await bcrypt.compare(String(req.body.password || ''), u.password))) return res.status(400).json({ error: 'Email or password thappu' })
  res.json({ token: sign(u), user: pub(u) })
}))

app.get('/api/auth/me', auth, (req, res) => res.json({ user: pub(req.user) }))

/* ---------- surprises ---------- */
const str = (v, n) => String(v ?? '').slice(0, n)
const flat = (o, n = 300) => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).map(([k, v]) => [k.slice(0, 40), Array.isArray(v) ? v.slice(0, 10).map(x => str(x, n)) : str(v, n)]))

function cleanConfig(c = {}) {
  const f = { nick: str(c.nick, 40), from: str(c.from, 60), name: str(c.name, 40) || 'letter', pin: str(c.pin, 4),
    date: str(c.date, 10), sky1: str(c.sky1, 60), sky2: str(c.sky2, 60), letter: str(c.letter, 6000),
    talk: flat(c.talk), ui: flat(c.ui) }
  if (!f.nick.trim()) return { error: 'Nickname venum' }
  if (!/^\d{4}$/.test(f.pin)) return { error: 'PIN 4 digits irukkanum' }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.date)) return { error: 'Date select pannunga' }
  if (!f.letter.trim()) return { error: 'Letter ezhuthunga' }
  return { f }
}

app.post('/api/surprises', auth, wrap(async (req, res) => {
  const { f, error } = cleanConfig(req.body.config)
  if (error) return res.status(400).json({ error })
  const s = await Surprise.create({ user: req.user._id, config: { ...f, pin: await bcrypt.hash(f.pin, 10) } })
  res.json({ id: s._id })
}))

app.get('/api/surprises/mine', auth, wrap(async (req, res) =>
  res.json(await Surprise.find({ user: req.user._id }).sort('-createdAt'))))

app.get('/api/surprises/:id', auth, wrap(async (req, res) => {
  const s = await Surprise.findOne({ _id: req.params.id, user: req.user._id })
  s ? res.json(s) : res.status(404).json({ error: 'Not found' })
}))

app.delete('/api/surprises/:id', auth, wrap(async (req, res) => {
  await Surprise.deleteOne({ _id: req.params.id, user: req.user._id, status: 'draft' })
  res.json({ ok: true })
}))

// Submitted applications are tracked directly on the surprise record.
app.post('/api/surprises/:id/submit', auth, wrap(async (req, res) => {
  const s = await Surprise.findOneAndUpdate(
    { _id: req.params.id, user: req.user._id, status: 'draft' },
    { $set: { status: 'pending' } },
    { new: true }
  )
  if (s) return res.json({ status: s.status })

  const existing = await Surprise.findOne({ _id: req.params.id, user: req.user._id }).select('status')
  if (!existing) return res.status(404).json({ error: 'Not found' })
  if (existing.status === 'pending') return res.json({ status: existing.status })
  return res.status(409).json({ error: 'Already submitted' })
}))

// Legacy submitted links stay available; new links are public only after approval.
app.get('/api/public/:slug', wrap(async (req, res) => {
  const s = await Surprise.findOne({ slug: req.params.slug, status: { $in: ['approved', 'submitted'] } }).select('config')
  if (!s) return res.status(404).json({ error: 'Not found' })
  const ui = s.config?.ui || {}
  const fields = ['pinTitle', 'pinHint', 'enter', 'pinError']
  res.json({ ui: Object.fromEntries(fields
    .filter(key => typeof ui[key] === 'string' && ui[key].trim())
    .map(key => [key, ui[key]])) })
}))

const PIN_WINDOW_MS = 15 * 60 * 1000
const MAX_PIN_ATTEMPTS = 5

async function reservePinAttempt(key, expiresAt) {
  try {
    const attempt = await PinAttempt.findOneAndUpdate(
      { key, attempts: { $lt: MAX_PIN_ATTEMPTS } },
      { $inc: { attempts: 1 }, $setOnInsert: { expiresAt } },
      { upsert: true, new: true }
    ).select('attempts')
    return attempt?.attempts ?? null
  } catch (error) {
    if (error.code !== 11000) throw error
    const attempt = await PinAttempt.findOneAndUpdate(
      { key, attempts: { $lt: MAX_PIN_ATTEMPTS } },
      { $inc: { attempts: 1 } },
      { new: true }
    ).select('attempts')
    return attempt?.attempts ?? null
  }
}

app.post('/api/public/:slug/verify-pin', wrap(async (req, res) => {
  const pin = String(req.body.pin ?? '')
  if (!/^\d{4}$/.test(pin)) return res.status(400).json({ error: 'PIN must be 4 digits' })

  const s = await Surprise.findOne({ slug: req.params.slug, status: { $in: ['approved', 'submitted'] } }).select('config')
  if (!s) return res.status(404).json({ error: 'Not found' })

  const now = Date.now()
  const windowStart = Math.floor(now / PIN_WINDOW_MS) * PIN_WINDOW_MS
  const expiresAt = new Date(windowStart + PIN_WINDOW_MS + 60_000)
  const window = Math.floor(now / PIN_WINDOW_MS)
  const key = crypto.createHash('sha256').update(`${req.params.slug}\0${req.ip}\0${window}`).digest('hex')
  const attempts = await reservePinAttempt(key, expiresAt)
  if (attempts === null) {
    const retryAfter = Math.max(1, Math.ceil((expiresAt.getTime() - now) / 1000))
    res.set('Retry-After', String(retryAfter))
    return res.status(429).json({ error: 'Too many PIN attempts', retryAfter })
  }

  const storedPin = String(s.config?.pin ?? '')
  const isHashedPin = /^\$2[aby]\$\d{2}\$/.test(storedPin)
  const matches = isHashedPin ? await bcrypt.compare(pin, storedPin) : pin === storedPin
  if (!matches) return res.status(401).json({ error: 'Incorrect PIN' })

  if (!isHashedPin) {
    s.config = { ...s.config, pin: await bcrypt.hash(storedPin, 10) }
    s.markModified('config')
    await s.save()
  }
  const config = { ...s.config }
  delete config.pin
  res.json({ config })
}))

/* ---------- admin ---------- */
app.get('/api/admin/requests', auth, admin, wrap(async (_, res) =>
  res.json(await Surprise.find({ status: { $in: ['pending', 'approved', 'submitted', 'revoked'] } })
    .sort('-createdAt')
    .populate('user', 'email whatsapp'))))

app.patch('/api/admin/surprises/:id/status', auth, admin, wrap(async (req, res) => {
  if (!['approved', 'revoked'].includes(req.body.status)) return res.status(400).json({ error: 'bad status' })
  const s = await Surprise.findById(req.params.id)
  if (!s) return res.status(404).json({ error: 'Not found' })
  if (req.body.status === 'approved') {
    if (s.status === 'draft') return res.status(400).json({ error: 'Submit the application before approval' })
    if (!s.slug) {
      for (let i = 0; i < 5; i++) {
        try { s.slug = crypto.randomBytes(4).toString('hex'); await s.save(); break }
        catch (e) { if (e.code !== 11000 || i === 4) throw e }
      }
    }
  }
  s.status = req.body.status
  await s.save()
  res.json({ ok: true, status: s.status })
}))

/* ---------- serve React build in production ---------- */
const dist = path.join(__dirname, '../client/dist')
if (fs.existsSync(dist)) {
  app.use(express.static(dist))
  app.get('*', (req, res) => (req.path.startsWith('/api') ? res.status(404).json({ error: 'Not found' }) : res.sendFile(path.join(dist, 'index.html'))))
}

async function ensureAdminAccount() {
  if (!adminEmail) return
  const password = await bcrypt.hash(ADMIN_PASSWORD, 10)
  const user = await User.findOne({ email: adminEmail })
  if (user) {
    user.password = password
    user.role = 'admin'
    await user.save()
  } else {
    await User.create({ email: adminEmail, password, role: 'admin' })
  }
  await User.updateMany({ email: { $ne: adminEmail }, role: 'admin' }, { $set: { role: 'user' } })
}

mongoose.connect(MONGO_URI).then(async () => {
  await ensureAdminAccount()
  app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`))
}).catch(e => { console.error('Server initialization failed:', e.message); process.exit(1) })

export default app
