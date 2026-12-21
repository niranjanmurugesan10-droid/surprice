import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import mongoose from 'mongoose'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import multer from 'multer'
import crypto from 'crypto'
import path from 'path'
import fs from 'fs'
import { fileURLToPath } from 'url'
import { User, Surprise, Payment } from './models.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const { MONGO_URI, JWT_SECRET, ADMIN_EMAIL = '', PRICE = 99, UPI_ID = '', PORT = 5000 } = process.env
if (!MONGO_URI || !JWT_SECRET) { console.error('Set MONGO_URI and JWT_SECRET in server/.env'); process.exit(1) }

const app = express()
app.use(cors()); app.use(express.json({ limit: '300kb' }))

const uploadDir = path.join(__dirname, 'uploads'); fs.mkdirSync(uploadDir, { recursive: true })
const upload = multer({
  storage: multer.diskStorage({
    destination: uploadDir,
    filename: (_, f, cb) => cb(null, crypto.randomBytes(12).toString('hex') + path.extname(f.originalname).toLowerCase().slice(0, 6))
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_, f, cb) => cb(null, /^image\//.test(f.mimetype))
})

/* ---------- auth ---------- */
const roleFor = email => (email === ADMIN_EMAIL.trim().toLowerCase() ? 'admin' : 'user')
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

app.get('/api/config', (_, res) => res.json({ price: Number(PRICE), upiId: UPI_ID }))

app.post('/api/auth/register', wrap(async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase(), pw = String(req.body.password || '')
  const whatsapp = String(req.body.whatsapp || '').replace(/[^\d+]/g, '')
  if (!/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ error: 'Valid email kudunga' })
  if (pw.length < 6) return res.status(400).json({ error: 'Password min 6 characters' })
  if (!/^\+?\d{7,15}$/.test(whatsapp)) return res.status(400).json({ error: 'Enter a valid WhatsApp number with country code' })
  if (await User.findOne({ email })) return res.status(400).json({ error: 'Intha email already irukku, login pannunga' })
  const u = await User.create({ email, password: await bcrypt.hash(pw, 10), whatsapp, role: roleFor(email) })
  res.json({ token: sign(u), user: pub(u) })
}))

app.post('/api/auth/login', wrap(async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase()
  const u = await User.findOne({ email })
  if (!u || !(await bcrypt.compare(String(req.body.password || ''), u.password))) return res.status(400).json({ error: 'Email or password thappu' })
  if (u.role !== roleFor(email) && roleFor(email) === 'admin') { u.role = 'admin'; await u.save() }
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
  const s = await Surprise.create({ user: req.user._id, config: f })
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

// Payment proof submission creates a pending request; admins publish approved links.
app.post('/api/surprises/:id/pay', auth, upload.single('screenshot'), wrap(async (req, res) => {
  const s = await Surprise.findOne({ _id: req.params.id, user: req.user._id, status: 'draft' })
  if (!s) return res.status(400).json({ error: 'Already submitted or not found' })
  const utr = str(req.body.utr, 40).trim()
  if (!utr && !req.file) return res.status(400).json({ error: 'UTR number or screenshot venum' })
  if (!req.user.whatsapp) {
    const whatsapp = String(req.body.whatsapp || '').replace(/[^\d+]/g, '')
    if (!/^\+?\d{7,15}$/.test(whatsapp)) return res.status(400).json({ error: 'Enter a valid WhatsApp number with country code' })
    req.user.whatsapp = whatsapp
    await req.user.save()
  }
  await Payment.create({ surprise: s._id, user: req.user._id, utr, screenshot: req.file?.filename, amount: Number(PRICE) })
  s.status = 'pending'
  await s.save()
  res.json({ status: s.status })
}))

// Legacy submitted links stay available; new links are public only after approval.
app.get('/api/public/:slug', wrap(async (req, res) => {
  const s = await Surprise.findOne({ slug: req.params.slug, status: { $in: ['approved', 'submitted'] } })
  s ? res.json({ config: s.config }) : res.status(404).json({ error: 'Not found' })
}))

/* ---------- admin ---------- */
app.get('/api/admin/payments', auth, admin, wrap(async (_, res) =>
  res.json(await Payment.find().sort('-createdAt')
    .populate('user', 'email whatsapp')
    .populate('surprise', 'slug status config.nick'))))

app.patch('/api/admin/surprises/:id/status', auth, admin, wrap(async (req, res) => {
  if (!['approved', 'revoked'].includes(req.body.status)) return res.status(400).json({ error: 'bad status' })
  const s = await Surprise.findById(req.params.id)
  if (!s) return res.status(404).json({ error: 'Not found' })
  if (req.body.status === 'approved') {
    if (s.status === 'draft') return res.status(400).json({ error: 'A payment request is required before approval' })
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

app.get('/api/admin/payments/:id/proof', auth, admin, wrap(async (req, res) => {
  const p = await Payment.findById(req.params.id)
  if (!p?.screenshot) return res.status(404).json({ error: 'No proof' })
  res.sendFile(path.join(uploadDir, path.basename(p.screenshot)))
}))

/* ---------- serve React build in production ---------- */
const dist = path.join(__dirname, '../client/dist')
if (fs.existsSync(dist)) {
  app.use(express.static(dist))
  app.get('*', (req, res) => (req.path.startsWith('/api') ? res.status(404).json({ error: 'Not found' }) : res.sendFile(path.join(dist, 'index.html'))))
}

mongoose.connect(MONGO_URI).then(() => {
  app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`))
}).catch(e => { console.error('MongoDB connection failed:', e.message); process.exit(1) })
