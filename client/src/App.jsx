import { useEffect, useState } from 'react'
import { Routes, Route, Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { api, apiUrl } from './api'
import { DEFAULT_TALK, DEFAULT_UI } from './defaultText'

/* ---------- helpers ---------- */
const esc = s => String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const linkFor = slug => `${location.origin}/s/${slug}`
const BLANK = { nick: '', from: '', name: 'letter', pin: '', date: '', sky1: 'Happy Birthday', sky2: '', letter: '', talk: DEFAULT_TALK, ui: DEFAULT_UI }
const withDefaults = d => ({ ...BLANK, ...d, talk: { ...DEFAULT_TALK, ...(d?.talk || {}) }, ui: { ...DEFAULT_UI, ...(d?.ui || {}) } })

function buildDoc(tpl, raw) {
  const f = withDefaults(raw)
  const [y, m, d] = (f.date || '2026-01-01').split('-').map(Number)
  const cfg = { pin: f.pin, name: f.name || 'letter', nick: esc(f.nick), from: f.from || '', month: [y, m - 1, d],
    talk: f.talk, ui: f.ui, sky: [esc(f.sky1), esc(f.sky2)], letter: f.letter || '' }
  const json = JSON.stringify(cfg).replace(/</g, '\\u003c')
  return tpl.replace('<head>', () => `<head><script>window.__CFG=${json}</script>`)
}

function useTemplate() {
  const [tpl, setTpl] = useState('')
  useEffect(() => { fetch('/surprise-template.html').then(r => r.text()).then(setTpl) }, [])
  return tpl
}

/* ---------- app shell ---------- */
export default function App() {
  const [user, setUser] = useState(undefined)
  useEffect(() => {
    if (!localStorage.getItem('token')) return setUser(null)
    api('/auth/me').then(r => setUser(r.user)).catch(() => { localStorage.removeItem('token'); setUser(null) })
  }, [])
  const onAuth = r => { localStorage.setItem('token', r.token); setUser(r.user) }
  const logout = () => { localStorage.removeItem('token'); setUser(null) }
  if (user === undefined) return <div className="wrap">Loading…</div>
  const guard = el => (user ? el : <Navigate to="/login" />)
  return (
    <Routes>
      <Route path="/s/:slug" element={<Public />} />
      <Route path="/preview" element={<Preview />} />
      <Route path="*" element={
        <>
          <nav>
            <b>💌 Surprise Maker</b>
            <Link to="/create">Create</Link>
            {user ? <>
              <Link to="/my">My surprises</Link>
              {user.role === 'admin' && <Link to="/admin">Admin</Link>}
              <a href="#" onClick={e => { e.preventDefault(); logout() }}>Logout</a>
            </> : <Link to="/login">Login</Link>}
          </nav>
          <div className="wrap">
            <Routes>
              <Route path="/" element={<Navigate to="/create" />} />
              <Route path="/login" element={user ? <Navigate to="/create" /> : <Login onAuth={onAuth} />} />
              <Route path="/create" element={<Create user={user} />} />
              <Route path="/pay/:id" element={guard(<Pay user={user} />)} />
              <Route path="/my" element={guard(<My />)} />
              <Route path="/admin" element={guard(user?.role === 'admin' ? <Admin /> : <p>Admins only.</p>)} />
            </Routes>
          </div>
        </>
      } />
    </Routes>
  )
}

/* ---------- login / signup ---------- */
function Login({ onAuth }) {
  const [email, setEmail] = useState(''), [pw, setPw] = useState(''), [whatsapp, setWhatsapp] = useState('')
  const [mode, setMode] = useState('login'), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false)
  const submit = async e => {
    e.preventDefault(); setBusy(true); setMsg('')
    try { onAuth(await api(`/auth/${mode}`, { method: 'POST', body: { email, password: pw, ...(mode === 'register' ? { whatsapp } : {}) } })) }
    catch (err) { setMsg(err.message) }
    setBusy(false)
  }
  return (
    <form className="card" onSubmit={submit} style={{ maxWidth: 400, margin: '40px auto' }}>
      <h2>{mode === 'login' ? 'Login' : 'Sign up'}</h2>
      <label>Email</label><input type="email" required value={email} onChange={e => setEmail(e.target.value)} />
      {mode === 'register' && <>
        <label>WhatsApp number (include country code)</label>
        <input type="tel" required placeholder="+91 98765 43210" value={whatsapp} onChange={e => setWhatsapp(e.target.value)} />
      </>}
      <label>Password</label><input type="password" required minLength={6} value={pw} onChange={e => setPw(e.target.value)} />
      <p className="err">{msg}</p>
      <div className="row">
        <button disabled={busy}>{mode === 'login' ? 'Login' : 'Create account'}</button>
        <button type="button" className="alt" onClick={() => setMode(mode === 'login' ? 'register' : 'login')}>
          {mode === 'login' ? 'New? Sign up' : 'Have account? Login'}
        </button>
      </div>
    </form>
  )
}

/* ---------- create (basic + advanced edit) ---------- */
function TextEditor({ title, defaults, values, onChange }) {
  return (
    <>
      <h3>{title}</h3>
      <div className="grid">
        {Object.keys(defaults).map(k => Array.isArray(defaults[k])
          ? defaults[k].map((_, i) => <div key={k + i}><label>{k} #{i + 1}</label>
              <input value={values[k]?.[i] ?? ''} onChange={e => onChange(k, e.target.value, i)} /></div>)
          : <div key={k}><label>{k}</label><input value={values[k] ?? ''} onChange={e => onChange(k, e.target.value)} /></div>)}
      </div>
    </>
  )
}

function Create({ user }) {
  const nav = useNavigate()
  const [f, setF] = useState(() => { try { return withDefaults(JSON.parse(localStorage.getItem('draft') || '{}')) } catch { return withDefaults({}) } })
  const [adv, setAdv] = useState(false), [err, setErr] = useState(''), [busy, setBusy] = useState(false)
  useEffect(() => { localStorage.setItem('draft', JSON.stringify(f)) }, [f])
  const set = k => e => setF({ ...f, [k]: e.target.value })
  const setText = group => (k, v, i) => setF({ ...f, [group]: { ...f[group], [k]: i === undefined ? v : f[group][k].map((x, j) => (j === i ? v : x)) } })
  const valid = () => {
    if (!f.nick.trim()) return 'Nickname venum'
    if (!/^\d{4}$/.test(f.pin)) return 'PIN exactly 4 digits irukkanum'
    if (!f.date) return 'Date select pannunga'
    if (!f.letter.trim()) return 'Letter ezhuthunga'
    return ''
  }
  const showPreview = () => { const e = valid(); setErr(e); if (!e) { localStorage.setItem('draft', JSON.stringify(f)); nav('/preview') } }
  const getLink = async () => {
    const e = valid(); setErr(e); if (e) return
    if (!user) { localStorage.setItem('resume', '1'); return nav('/login') }   // login only now
    setBusy(true)
    try {
      const r = await api('/surprises', { method: 'POST', body: { config: f } })
      localStorage.removeItem('draft'); localStorage.removeItem('resume')
      nav(`/pay/${r.id}`)
    } catch (x) { setErr(x.message); localStorage.removeItem('resume') }
    setBusy(false)
  }
  useEffect(() => { if (user && localStorage.getItem('resume') === '1') getLink() }, [user])
  return (
    <div className="card">
      <h2>Create your surprise</h2>
      <p>Free ah try pannunga. Link venumna mattum last la login pannanum.</p>
      <div className="grid">
        <div><label>Nickname (Happy Birthday ___)</label><input value={f.nick} onChange={set('nick')} /></div>
        <div><label>From (letter la kila varum)</label><input value={f.from} onChange={set('from')} /></div>
        <div><label>Secret PIN (4 digits)</label><input inputMode="numeric" maxLength={4} value={f.pin} onChange={e => setF({ ...f, pin: e.target.value.replace(/\D/g, '') })} /></div>
        <div><label>Special day</label><input type="date" value={f.date} onChange={set('date')} /></div>
        <div><label>Sky text line 1</label><input value={f.sky1} onChange={set('sky1')} /></div>
        <div><label>Sky text line 2</label><input value={f.sky2} onChange={set('sky2')} /></div>
      </div>
      <label>Letter</label><textarea value={f.letter} onChange={set('letter')} />

      <div style={{ marginTop: 14 }}>
        <button type="button" className="alt" onClick={() => setAdv(!adv)}>{adv ? '▲ Close advanced edit' : '✏️ Edit all texts (Advanced)'}</button>
        {!adv && <span style={{ marginLeft: 10, fontSize: 13 }}>Venam na skip pannunga, basic mattum pothum.</span>}
      </div>
      {adv && (
        <div style={{ marginTop: 10 }}>
          <TextEditor title="Screen & button texts" defaults={DEFAULT_UI} values={f.ui} onChange={setText('ui')} />
          <TextEditor title="Story dialogues" defaults={DEFAULT_TALK} values={f.talk} onChange={setText('talk')} />
          <button type="button" className="alt" style={{ marginTop: 10 }} onClick={() => setF({ ...f, talk: DEFAULT_TALK, ui: DEFAULT_UI })}>Reset all texts to default</button>
        </div>
      )}
      <p className="err">{err}</p>
      <div className="row">
        <button className="alt" onClick={showPreview}>▶ Free trial preview</button>
        <button onClick={getLink} disabled={busy}>Get link</button>
      </div>
    </div>
  )
}

/* ---------- payment ---------- */
function Pay({ user }) {
  const { id } = useParams()
  const [s, setS] = useState(null), [cfg, setCfg] = useState({ price: 0, upiId: '' })
  const [utr, setUtr] = useState(''), [file, setFile] = useState(null), [whatsapp, setWhatsapp] = useState(user.whatsapp || '')
  const [err, setErr] = useState(''), [busy, setBusy] = useState(false), [showNotice, setShowNotice] = useState(false)
  useEffect(() => {
    api(`/surprises/${id}`).then(setS).catch(e => setErr(e.message))
    api('/config').then(setCfg)
  }, [id])
  if (!s) return <p className="err">{err || 'Loading…'}</p>
  if (s.status !== 'draft' && !showNotice) return (
    <div className="card">
      <h2>Request already submitted</h2>
      <p>The admin will send your link via WhatsApp after approval.</p>
      <Link to="/my">Go to My surprises</Link>
    </div>
  )

  const submit = async () => {
    if (!utr.trim() && !file) return setErr('UTR number or screenshot venum')
    if (!user.whatsapp && !/^\+?\d{7,15}$/.test(whatsapp.replace(/[^\d+]/g, ''))) {
      return setErr('Enter a valid WhatsApp number with country code')
    }
    setBusy(true); setErr('')
    const form = new FormData(); form.append('utr', utr.trim()); if (file) form.append('screenshot', file)
    if (!user.whatsapp) form.append('whatsapp', whatsapp)
    try {
      await api(`/surprises/${id}/pay`, { method: 'POST', form })
      setS(current => ({ ...current, status: 'pending' }))
      setShowNotice(true)
    }
    catch (e) { setErr(e.message) }
    setBusy(false)
  }
  return (
    <div className="card" style={{ textAlign: 'center' }}>
      <h2>Pay ₹{cfg.price} to get your link</h2>
      <img src="/qr.png" alt="UPI QR" width="240" /><p>UPI: <b>{cfg.upiId}</b></p>
      {!user.whatsapp && <>
        <label>WhatsApp number (include country code)</label>
        <input type="tel" placeholder="+91 98765 43210" value={whatsapp} onChange={e => setWhatsapp(e.target.value)} />
      </>}
      <label>UTR / Transaction ID</label><input value={utr} onChange={e => setUtr(e.target.value)} />
      <label>Payment screenshot</label><input type="file" accept="image/*" onChange={e => setFile(e.target.files[0])} />
      <p className="err">{err}</p>
      <button onClick={submit} disabled={busy}>{busy ? 'Submitting…' : 'Submit'}</button>
      {showNotice && (
        <div className="modal"><div className="card">
          <h2>Request submitted</h2>
          <p>The admin will send you the link via WhatsApp after approval.</p>
          <div className="row" style={{ justifyContent: 'center', marginTop: 12 }}>
            <button onClick={() => setShowNotice(false)}>Okay</button>
            <Link className="btn alt" to="/my">My surprises</Link>
          </div>
        </div></div>
      )}
    </div>
  )
}

/* ---------- my surprises ---------- */
function My() {
  const [rows, setRows] = useState(null)
  const load = () => api('/surprises/mine').then(setRows)
  useEffect(() => { load() }, [])
  if (!rows) return <p>Loading…</p>
  return (
    <>
      <h2>My surprises</h2>
      {!rows.length && <p>Innum edhuvum create pannala. <Link to="/create">Create one</Link></p>}
      {rows.map(r => (
        <div className="card" key={r._id}>
          <div className="row">
            <b>{r.config.nick}</b><span className={`pill ${r.status}`}>{r.status}</span>
            <span style={{ marginLeft: 'auto' }}>{new Date(r.createdAt).toLocaleDateString()}</span>
          </div>
          {r.status === 'draft' && <div className="row" style={{ marginTop: 10 }}>
            <Link className="btn" to={`/pay/${r._id}`}>Pay & get link</Link>
            <button className="alt" onClick={async () => { await api(`/surprises/${r._id}`, { method: 'DELETE' }); load() }}>Delete</button>
          </div>}
          {r.status === 'pending' && <p>The admin is reviewing your request. The admin will send your link via WhatsApp after approval.</p>}
          {['approved', 'submitted'].includes(r.status) && <p>Your request is approved. The admin will send your link via WhatsApp.</p>}
          {r.status === 'revoked' && <p className="err">Intha link disable pannitaanga (payment verify aagala).</p>}
        </div>
      ))}
    </>
  )
}

/* ---------- admin ---------- */
function Admin() {
  const [rows, setRows] = useState(null), [copied, setCopied] = useState('')
  const load = () => api('/admin/payments').then(setRows)
  useEffect(() => { load() }, [])
  const setStatus = async (id, status) => { await api(`/admin/surprises/${id}/status`, { method: 'PATCH', body: { status } }); load() }
  const proof = async id => {
    const r = await fetch(apiUrl(`/api/admin/payments/${id}/proof`), { headers: { Authorization: 'Bearer ' + localStorage.getItem('token') } })
    if (!r.ok) return alert('Proof illa')
    window.open(URL.createObjectURL(await r.blob()), '_blank')
  }
  if (!rows) return <p>Loading…</p>
  return (
    <>
      <h2>Payments ({rows.length})</h2>
      {rows.map(p => {
        const s = p.surprise
        const active = s && ['approved', 'submitted'].includes(s.status)
        const publicLink = s?.slug ? linkFor(s.slug) : ''
        return (
          <div className="card" key={p._id}>
            <div className="row">
              <b>{s?.config?.nick}</b><span className={`pill ${s?.status}`}>{s?.status}</span>
              <span>₹{p.amount}</span><span>UTR: {p.utr || '—'}</span>
              <span>WhatsApp: {p.user?.whatsapp || 'Not provided'}</span>
              <span>Email: {p.user?.email || '—'}</span>
              <span style={{ marginLeft: 'auto' }}>{new Date(p.createdAt).toLocaleString()}</span>
            </div>
            <div className="row" style={{ marginTop: 10 }}>
              {p.screenshot && <button className="alt" onClick={() => proof(p._id)}>View proof</button>}
              {s?.status === 'pending' && <button onClick={() => setStatus(s._id, 'approved')}>Approve & generate link</button>}
              {active && <button onClick={() => setStatus(s._id, 'revoked')}>Revoke</button>}
              {s?.status === 'revoked' && <button className="alt" onClick={() => setStatus(s._id, 'approved')}>Restore</button>}
              {active && publicLink && <>
                <button className="alt" onClick={() => { navigator.clipboard.writeText(publicLink); setCopied(p._id) }}>
                  {copied === p._id ? 'Copied ✓' : 'Copy link to send on WhatsApp'}
                </button>
                <a className="btn alt" href={`/s/${s.slug}`} target="_blank" rel="noreferrer">Open link</a>
              </>}
            </div>
          </div>
        )
      })}
    </>
  )
}

/* ---------- public surprise page ---------- */
function Public() {
  const { slug } = useParams(), tpl = useTemplate()
  const [doc, setDoc] = useState(''), [bad, setBad] = useState(false)
  useEffect(() => {
    if (!tpl) return
    api(`/public/${slug}`).then(r => setDoc(buildDoc(tpl, r.config))).catch(() => setBad(true))
  }, [tpl, slug])
  if (bad) return <div className="wrap"><h2>Link kidaikkala 😕</h2><p>Intha link illa or disable aagirukku.</p></div>
  if (!doc) return <div className="wrap">Loading…</div>
  return <iframe title="surprise" sandbox="allow-scripts allow-downloads" srcDoc={doc}
    style={{ position: 'fixed', inset: 0, width: '100%', height: '100%', border: 0 }} />
}

/* ---------- full-screen trial preview (own page) ---------- */
function Preview() {
  const nav = useNavigate(), tpl = useTemplate()
  const [ended, setEnded] = useState(false)
  const draft = (() => { try { return JSON.parse(localStorage.getItem('draft') || 'null') } catch { return null } })()
  useEffect(() => {
    if (!draft) nav('/create', { replace: true })
    const onMsg = e => { if (e.data === 'surprise-end') setEnded(true) }
    addEventListener('message', onMsg); return () => removeEventListener('message', onMsg)
  }, [])
  useEffect(() => { if (ended) { const t = setTimeout(() => nav('/create'), 7000); return () => clearTimeout(t) } }, [ended])
  if (!draft || !tpl) return <div className="wrap">Loading…</div>
  return (
    <>
      <iframe title="trial" sandbox="allow-scripts allow-downloads" srcDoc={buildDoc(tpl, draft)}
        style={{ position: 'fixed', inset: 0, width: '100%', height: '100%', border: 0 }} />
      <button onClick={() => nav('/create')} style={{ position: 'fixed', top: 10, left: 10, zIndex: 99, padding: '8px 14px' }}>✕ Back</button>
      {ended && <div style={{ position: 'fixed', bottom: 14, left: 0, right: 0, textAlign: 'center', zIndex: 99 }}>
        <button onClick={() => nav('/create')}>Trial mudinjuchu ✓ Back to edit</button></div>}
    </>
  )
}
