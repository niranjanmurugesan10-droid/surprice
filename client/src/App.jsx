import { useEffect, useRef, useState } from 'react'
import { Routes, Route, Link, Navigate, useNavigate, useParams, useLocation } from 'react-router-dom'
import { api } from './api'
import { DEFAULT_TALK, DEFAULT_UI } from './defaultText'

/* ---------- helpers ---------- */
const esc = s => String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const linkFor = slug => `${location.origin}/s/${slug}`
const BLANK = { nick: '', from: '', name: 'letter', pin: '', date: '', sky1: 'Happy Birthday', sky2: '', letter: '', talk: DEFAULT_TALK, ui: DEFAULT_UI }
const withDefaults = d => ({ ...BLANK, ...d, talk: { ...DEFAULT_TALK, ...(d?.talk || {}) }, ui: { ...DEFAULT_UI, ...(d?.ui || {}) } })

function templateConfig(raw, securePin = false) {
  const f = withDefaults(raw)
  const [y, m, d] = (f.date || '2026-01-01').split('-').map(Number)
  const cfg = { name: f.name || 'letter', nick: esc(f.nick), from: f.from || '', month: [y, m - 1, d],
    talk: f.talk, ui: f.ui, sky: [esc(f.sky1), esc(f.sky2)], letter: f.letter || '' }
  if (securePin) cfg.securePin = true
  else cfg.pin = f.pin
  return cfg
}

function buildDoc(tpl, raw, securePin = false) {
  const cfg = templateConfig(raw, securePin)
  const json = JSON.stringify(cfg).replace(/</g, '\\u003c')
  return tpl.replace('<head>', () => `<head><script>window.__CFG=${json}</script>`)
}

function useTemplate() {
  const [tpl, setTpl] = useState('')
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    fetch('/surprise-template.html')
      .then(r => {
        if (!r.ok) throw new Error('Template request failed')
        return r.text()
      })
      .then(text => { if (active) setTpl(text) })
      .catch(() => { if (active) setError('Could not load the surprise page. Check your connection and try again.') })
    return () => { active = false }
  }, [])
  return { tpl, error }
}

/* ---------- app shell ---------- */
export default function App() {
  const [user, setUser] = useState(undefined)
  const [menuOpen, setMenuOpen] = useState(false)
  const location = useLocation()
  useEffect(() => {
    if (!localStorage.getItem('token')) return setUser(null)
    api('/auth/me').then(r => setUser(r.user)).catch(() => { localStorage.removeItem('token'); setUser(null) })
  }, [])
  useEffect(() => { setMenuOpen(false) }, [location.pathname])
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
          <a className="skip-link" href="#main-content">Skip to content</a>
          <nav className="site-nav">
            <div className="site-nav-inner">
              <Link to="/" className="nav-brand" onClick={() => setMenuOpen(false)}><span className="brand-mark">✦</span>Surprise Maker</Link>
              <button className="menu-toggle" type="button" aria-label={menuOpen ? 'Close menu' : 'Open menu'} aria-expanded={menuOpen} aria-controls="primary-navigation" onClick={() => setMenuOpen(open => !open)}>
                <span /><span /><span />
              </button>
              <div className={`nav-links ${menuOpen ? 'open' : ''}`} id="primary-navigation">
                <Link to="/" onClick={() => setMenuOpen(false)}>Home</Link>
                <Link to="/create" onClick={() => setMenuOpen(false)}>Create</Link>
                {user ? <>
                  <Link to="/my" onClick={() => setMenuOpen(false)}>My surprises</Link>
                  {user.role === 'admin' && <Link to="/admin" onClick={() => setMenuOpen(false)}>Admin</Link>}
                  <button type="button" className="nav-logout" onClick={() => { logout(); setMenuOpen(false) }}>Logout</button>
                </> : <Link to="/login" className="nav-login" onClick={() => setMenuOpen(false)}>Login</Link>}
              </div>
            </div>
          </nav>
          <main id="main-content" className={`wrap ${location.pathname === '/' ? 'wrap-home' : ''} ${location.pathname === '/admin' ? 'wrap-admin' : ''}`}>
            <Routes>
              <Route path="/" element={<Home user={user} />} />
              <Route path="/login" element={user ? <Navigate to={user.role === 'admin' ? '/admin' : '/create'} replace /> : <Login onAuth={onAuth} />} />
              <Route path="/create" element={<Create user={user} />} />
              <Route path="/submit/:id" element={guard(<SubmitApplication />)} />
              <Route path="/my" element={guard(<My />)} />
              <Route path="/admin" element={guard(user?.role === 'admin' ? <Admin /> : <p>Admins only.</p>)} />
            </Routes>
          </main>
        </>
      } />
    </Routes>
  )
}

function Home({ user }) {
  return (
    <div className="landing">
      <section className="landing-hero">
        <div className="hero-copy">
          <p className="eyebrow"><span className="eyebrow-dot" /> A LITTLE SURPRISE, A LOT OF HEART</p>
          <h1>Make a moment<br />they'll <span>remember.</span></h1>
          <p className="hero-description">
            Turn your words, memories, and a special date into a private surprise page made for someone you love.
          </p>
          <div className="hero-actions">
            <Link to="/create" className="btn hero-primary">{user ? 'Create a surprise' : 'Start creating'} <span aria-hidden="true">→</span></Link>
            <a href="#how-it-works" className="hero-secondary">See how it works <span aria-hidden="true">↓</span></a>
          </div>
          <div className="hero-assurance">
            <span><span aria-hidden="true">✦</span> Made personal</span>
            <span><span aria-hidden="true">⌑</span> Protected by a secret PIN</span>
          </div>
        </div>

        <div className="hero-art" aria-label="Preview of a personalized surprise page">
          <div className="art-glow" />
          <div className="art-orbit orbit-one" />
          <div className="art-orbit orbit-two" />
          <article className="surprise-preview">
            <div className="preview-top">
              <span className="preview-mark">s.</span>
              <span className="preview-label">MADE JUST FOR YOU</span>
              <span className="preview-heart" aria-hidden="true">♥</span>
            </div>
            <div className="preview-illustration" aria-hidden="true">
              <span className="illustration-sun">✦</span>
              <span className="illustration-heart">♥</span>
              <span className="illustration-star star-left">✧</span>
              <span className="illustration-star star-right">✦</span>
            </div>
            <p className="preview-kicker">A LITTLE NOTE FOR</p>
            <h2>Someone<br /><em>special.</em></h2>
            <p className="preview-message">Some feelings deserve a little page of their own.</p>
            <div className="preview-bottom">
              <span><span aria-hidden="true">✦</span> Written with love</span>
              <span><span aria-hidden="true">⌑</span> PIN protected</span>
            </div>
          </article>
          <div className="floating-note"><span className="note-icon">↗</span><span>One link. A forever memory.</span></div>
        </div>
      </section>

      <section className="landing-intro">
        <p className="eyebrow">MORE THAN A MESSAGE</p>
        <h2>Your words, wrapped<br />in a moment they'll love.</h2>
        <p>A thoughtful way to celebrate birthdays, anniversaries, and all the little moments in between.</p>
      </section>

      <section className="feature-grid" aria-label="Surprise Maker features">
        <article className="feature-card">
          <span className="feature-icon icon-letter" aria-hidden="true">Aa</span>
          <h3>Make it personal</h3>
          <p>Add their nickname, your letter, and a date that means something to both of you.</p>
        </article>
        <article className="feature-card">
          <span className="feature-icon icon-lock" aria-hidden="true">⌑</span>
          <h3>Keep it just for them</h3>
          <p>Your surprise is protected by a PIN, so the reveal belongs to the right person.</p>
        </article>
        <article className="feature-card">
          <span className="feature-icon icon-link" aria-hidden="true">↗</span>
          <h3>Share the big moment</h3>
          <p>After reviewing your application, the admin sends your finished surprise link through WhatsApp.</p>
        </article>
      </section>

      <section className="how-section" id="how-it-works">
        <div className="how-heading">
          <p className="eyebrow">THREE SIMPLE STEPS</p>
          <h2>Thoughtful doesn't have to be complicated.</h2>
        </div>
        <div className="steps-grid">
          <article className="step-card">
            <span className="step-number">01</span>
            <h3>Build your surprise</h3>
            <p>Choose the details and write a note in your own words.</p>
          </article>
          <article className="step-card">
            <span className="step-number">02</span>
            <h3>Preview and submit</h3>
            <p>Preview your page, then submit your application for the admin to review.</p>
          </article>
          <article className="step-card">
            <span className="step-number">03</span>
            <h3>Get it on WhatsApp</h3>
            <p>The admin reviews your application and sends your link through WhatsApp.</p>
          </article>
        </div>
      </section>

      <section className="landing-cta">
        <div>
          <p className="eyebrow">THE BEST GIFTS FEEL PERSONAL</p>
          <h2>Ready to make someone smile?</h2>
          <p>Start with a few details. Finish with a moment they'll remember.</p>
        </div>
        <Link to="/create" className="btn cta-button">Create your surprise <span aria-hidden="true">→</span></Link>
      </section>

      <footer className="landing-footer">
        <span>Surprise Maker</span>
        <span>Made for the people who make life special.</span>
      </footer>
    </div>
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
      <label htmlFor="auth-email">Email</label>
      <input id="auth-email" name="email" type="email" autoComplete="email" spellCheck={false} required value={email} onChange={e => setEmail(e.target.value)} />
      {mode === 'register' && <>
        <label htmlFor="auth-whatsapp">WhatsApp number (include country code)</label>
        <input id="auth-whatsapp" name="whatsapp" type="tel" autoComplete="tel" required placeholder="+91 98765 43210" value={whatsapp} onChange={e => setWhatsapp(e.target.value)} />
      </>}
      <label htmlFor="auth-password">Password</label>
      <input id="auth-password" name="password" type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} required minLength={6} value={pw} onChange={e => setPw(e.target.value)} />
      <p className="err" role="alert" aria-live="polite">{msg}</p>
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
  const prefix = title.toLowerCase().replace(/[^a-z0-9]+/g, '-')
  const renderInput = (key, index) => {
    const id = `${prefix}-${key}${index === undefined ? '' : `-${index}`}`
    return (
      <div key={id}>
        <label htmlFor={id}>{key}{index === undefined ? '' : ` #${index + 1}`}</label>
        <input id={id} name={id} autoComplete="off"
          value={index === undefined ? values[key] ?? '' : values[key]?.[index] ?? ''}
          onChange={e => onChange(key, e.target.value, index)} />
      </div>
    )
  }
  return (
    <>
      <h3>{title}</h3>
      <div className="grid">
        {Object.keys(defaults).map(k => Array.isArray(defaults[k])
          ? defaults[k].map((_, i) => renderInput(k, i))
          : renderInput(k))}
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
      nav(`/submit/${r.id}`)
    } catch (x) { setErr(x.message); localStorage.removeItem('resume') }
    setBusy(false)
  }
  useEffect(() => { if (user && localStorage.getItem('resume') === '1') getLink() }, [user])
  return (
    <div className="card">
      <h2>Create your surprise</h2>
      <p>Free ah try pannunga. Link venumna mattum last la login pannanum.</p>
      <div className="grid">
        <div><label htmlFor="surprise-nick">Nickname (Happy Birthday ___)</label><input id="surprise-nick" name="nick" autoComplete="off" value={f.nick} onChange={set('nick')} /></div>
        <div><label htmlFor="surprise-from">From (letter la kila varum)</label><input id="surprise-from" name="from" autoComplete="off" value={f.from} onChange={set('from')} /></div>
        <div><label htmlFor="surprise-pin">Secret PIN (4 digits)</label><input id="surprise-pin" name="pin" inputMode="numeric" autoComplete="off" maxLength={4} value={f.pin} onChange={e => setF({ ...f, pin: e.target.value.replace(/\D/g, '') })} /></div>
        <div><label htmlFor="surprise-date">Special day</label><input id="surprise-date" name="date" type="date" value={f.date} onChange={set('date')} /></div>
        <div><label htmlFor="surprise-sky1">Sky text line 1</label><input id="surprise-sky1" name="sky1" autoComplete="off" value={f.sky1} onChange={set('sky1')} /></div>
        <div><label htmlFor="surprise-sky2">Sky text line 2</label><input id="surprise-sky2" name="sky2" autoComplete="off" value={f.sky2} onChange={set('sky2')} /></div>
      </div>
      <label htmlFor="surprise-letter">Letter</label><textarea id="surprise-letter" name="letter" autoComplete="off" value={f.letter} onChange={set('letter')} />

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
      <p className="err" role="alert" aria-live="polite">{err}</p>
      <div className="row">
        <button className="alt" onClick={showPreview}>▶ Free trial preview</button>
        <button onClick={getLink} disabled={busy}>Continue to submit</button>
      </div>
    </div>
  )
}

/* ---------- application submission ---------- */
function SubmitApplication() {
  const { id } = useParams()
  const [s, setS] = useState(null)
  const [err, setErr] = useState(''), [busy, setBusy] = useState(false)
  const load = async () => {
    setErr('')
    try { setS(await api(`/surprises/${id}`)) }
    catch (e) { setErr(e.message) }
  }
  useEffect(() => {
    setS(null)
    load()
  }, [id])
  if (!s) return <div role="status"><p className="err" aria-live="polite">{err || 'Loading…'}</p>{err && <button className="alt" onClick={load}>Try again</button>}</div>
  if (s.status !== 'draft') return (
    <div className="card request-card">
      <span className="request-icon" aria-hidden="true">✓</span>
      <h2>Application submitted</h2>
      <p>{s.status === 'pending'
        ? 'The admin will contact you on WhatsApp to manage your request and send your link.'
        : s.status === 'approved'
          ? 'Your application is approved. Check My surprises for the latest update.'
          : s.status === 'revoked'
            ? 'This application is not active. Check My surprises for more information.'
            : 'Your application has already been submitted.'}</p>
      <Link to="/my">Go to My surprises</Link>
    </div>
  )

  const submit = async () => {
    setBusy(true); setErr('')
    try {
      const result = await api(`/surprises/${id}/submit`, { method: 'POST' })
      setS(current => ({ ...current, status: result.status }))
    }
    catch (e) { setErr(e.message) }
    finally { setBusy(false) }
  }
  return (
    <div className="card request-card">
      <span className="request-icon" aria-hidden="true">✦</span>
      <h2>Submit your surprise application</h2>
      <p>Submit your application now. The admin will contact you on WhatsApp to manage your request and send your link.</p>
      <p className="err" role="alert" aria-live="polite">{err}</p>
      <button type="button" onClick={submit} disabled={busy}>{busy ? 'Submitting…' : 'Submit application'}</button>
    </div>
  )
}

/* ---------- my surprises ---------- */
function My() {
  const [rows, setRows] = useState(null)
  const [error, setError] = useState('')
  const [deleteId, setDeleteId] = useState(''), [deletingId, setDeletingId] = useState('')
  const load = async () => {
    setError('')
    try { setRows(await api('/surprises/mine')) }
    catch (e) { setError(e.message) }
  }
  useEffect(() => { load() }, [])
  if (!rows) return <div role="status"><p className="err" aria-live="polite">{error || 'Loading…'}</p>{error && <button className="alt" onClick={load}>Try again</button>}</div>
  return (
    <>
      <h2>My surprises</h2>
      {error && <p className="err" role="alert">{error}</p>}
      {!rows.length && <p>Innum edhuvum create pannala. <Link to="/create">Create one</Link></p>}
      {rows.map(r => (
        <div className="card" key={r._id}>
          <div className="row">
            <b>{r.config.nick}</b><span className={`pill ${r.status}`}>{r.status}</span>
            <span style={{ marginLeft: 'auto' }}>{new Date(r.createdAt).toLocaleDateString()}</span>
          </div>
          {r.status === 'draft' && <div className="row" style={{ marginTop: 10 }}>
            <Link className="btn" to={`/submit/${r._id}`}>Submit application</Link>
            {deleteId === r._id ? <div className="inline-confirm" role="group" aria-label="Confirm draft deletion">
              <span>Delete this draft? This cannot be undone.</span>
              <button type="button" disabled={deletingId === r._id} onClick={async () => {
                setDeletingId(r._id); setError('')
                try { await api(`/surprises/${r._id}`, { method: 'DELETE' }); setDeleteId(''); await load() }
                catch (e) { setError(e.message) }
                finally { setDeletingId('') }
              }}>{deletingId === r._id ? 'Deleting…' : 'Confirm delete'}</button>
              <button type="button" className="alt" disabled={deletingId === r._id} onClick={() => setDeleteId('')}>Cancel</button>
            </div> : <button type="button" className="alt" onClick={() => setDeleteId(r._id)}>Delete</button>}
          </div>}
          {r.status === 'pending' && <p>Your application is under review. The admin will contact you on WhatsApp.</p>}
          {['approved', 'submitted'].includes(r.status) && <p>Your application is approved. The admin will send your link via WhatsApp.</p>}
          {r.status === 'revoked' && <p className="err">This application was not approved.</p>}
        </div>
      ))}
    </>
  )
}

/* ---------- admin ---------- */
function Admin() {
  const [rows, setRows] = useState(null), [copied, setCopied] = useState('')
  const [filter, setFilter] = useState('all'), [query, setQuery] = useState('')
  const [error, setError] = useState(''), [busyId, setBusyId] = useState(''), [confirmingId, setConfirmingId] = useState('')
  const load = async () => {
    setError('')
    try { setRows(await api('/admin/requests')) }
    catch (e) { setError(e.message) }
  }
  useEffect(() => { load() }, [])
  const setStatus = async (id, status) => {
    if (status === 'revoked') { setConfirmingId(id); return }
    await updateStatus(id, status)
  }
  const updateStatus = async (id, status) => {
    setBusyId(id); setError('')
    try { await api(`/admin/surprises/${id}/status`, { method: 'PATCH', body: { status } }); setConfirmingId(''); await load() }
    catch (e) { setError(e.message) }
    finally { setBusyId('') }
  }
  const copyLink = async (id, link) => {
    try { await navigator.clipboard.writeText(link); setCopied(id) }
    catch (e) { setError('Could not copy the link. Copy it from the address bar instead.') }
  }
  if (!rows) return <div className="wrap"><p>{error || 'Loading requests…'}</p>{error && <button className="alt" onClick={load}>Try again</button>}</div>
  const count = status => rows.filter(r => status === 'approved'
    ? ['approved', 'submitted'].includes(r.status)
    : r.status === status).length
  const search = query.trim().toLowerCase()
  const visibleRows = rows.filter(r => {
    const status = ['approved', 'submitted'].includes(r.status) ? 'approved' : r.status
    const matchesStatus = filter === 'all' || filter === status
    const matchesSearch = !search || `${r.config?.nick || ''} ${r.user?.email || ''} ${r.user?.whatsapp || ''}`.toLowerCase().includes(search)
    return matchesStatus && matchesSearch
  })
  return (
    <div className="admin-page">
      <header className="admin-heading">
        <div>
          <p className="eyebrow">ADMIN WORKSPACE</p>
          <h1>Applications</h1>
          <p>Review applications, contact users on WhatsApp, and share approved links.</p>
        </div>
        <button className="alt admin-refresh" onClick={load}>↻ Refresh</button>
      </header>

      <section className="admin-stats" aria-label="Request summary">
        <article className="admin-stat"><span>Total requests</span><strong>{rows.length}</strong><small>All applications</small></article>
        <article className="admin-stat stat-pending"><span>Pending review</span><strong>{count('pending')}</strong><small>Waiting for review</small></article>
        <article className="admin-stat stat-approved"><span>Approved</span><strong>{count('approved')}</strong><small>Links ready to share</small></article>
        <article className="admin-stat stat-revoked"><span>Revoked</span><strong>{count('revoked')}</strong><small>Disabled requests</small></article>
      </section>

      {error && <p className="err admin-error" role="alert">{error}</p>}

      <section className="admin-list-section">
        <div className="admin-list-heading">
          <div>
            <h2>Request inbox</h2>
            <p>Use WhatsApp to follow up with applicants.</p>
          </div>
          <label className="admin-search">
            <span className="visually-hidden">Search requests</span>
            <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search name, email or WhatsApp" />
          </label>
        </div>

        <div className="admin-filters" role="group" aria-label="Filter requests">
          {[
            ['all', 'All', rows.length],
            ['pending', 'Pending', count('pending')],
            ['approved', 'Approved', count('approved')],
            ['revoked', 'Revoked', count('revoked')]
          ].map(([value, label, total]) => (
            <button key={value} className={`admin-filter ${filter === value ? 'selected' : ''}`} aria-pressed={filter === value} onClick={() => setFilter(value)}>
              {label}<span>{total}</span>
            </button>
          ))}
        </div>

        <div className="admin-requests">
          {visibleRows.map(s => {
        const active = ['approved', 'submitted'].includes(s.status)
        const publicLink = s.slug ? linkFor(s.slug) : ''
        const status = s.status === 'submitted' ? 'approved' : s.status || 'unknown'
        const nickname = s.config?.nick || 'Application'
        const initials = nickname.slice(0, 2).toUpperCase()
        const whatsappNumber = String(s.user?.whatsapp || '').replace(/\D/g, '')
        const whatsappText = publicLink
          ? `Hi ${nickname}, your Surprise Maker link is ready: ${publicLink}`
          : `Hi ${nickname}, we received your Surprise Maker application.`
        const whatsappUrl = whatsappNumber ? `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(whatsappText)}` : ''
        return (
          <article className="admin-request" key={s._id}>
            <div className="admin-request-top">
              <span className="request-avatar">{initials}</span>
              <div className="admin-request-person">
                <h3>{nickname}</h3>
                <span>{s.user?.email || 'Email unavailable'}</span>
              </div>
              <span className={`admin-status ${status}`}>{status === 'pending' ? 'Pending review' : status}</span>
            </div>
            <div className="admin-request-details">
              <div><span>WhatsApp</span><strong>{s.user?.whatsapp || 'Not provided'}</strong></div>
              <div><span>Submitted</span><strong>{new Date(s.createdAt).toLocaleString()}</strong></div>
            </div>
            <div className="admin-request-actions">
              {s.status === 'pending' && <>
                <button disabled={busyId === s._id} onClick={() => setStatus(s._id, 'approved')}>{busyId === s._id ? 'Approving…' : 'Approve & generate link'}</button>
                <button className="alt" disabled={busyId === s._id} onClick={() => setStatus(s._id, 'revoked')}>Reject</button>
              </>}
              {active && <button className="alt" disabled={busyId === s._id} onClick={() => setStatus(s._id, 'revoked')}>Revoke link</button>}
              {s.status === 'revoked' && <button className="alt" disabled={busyId === s._id} onClick={() => setStatus(s._id, 'approved')}>Restore</button>}
              {whatsappUrl && <a className="btn alt" href={whatsappUrl} target="_blank" rel="noreferrer">Open WhatsApp</a>}
              {active && publicLink && <>
                <button className="alt" onClick={() => copyLink(s._id, publicLink)}>
                  {copied === s._id ? 'Copied ✓' : 'Copy link to send on WhatsApp'}
                </button>
                <a className="btn alt" href={`/s/${s.slug}`} target="_blank" rel="noreferrer">Open link</a>
              </>}
              {confirmingId === s._id && <div className="inline-confirm" role="group" aria-label="Confirm application rejection">
                <span>Reject or revoke this application?</span>
                <button type="button" disabled={busyId === s._id} onClick={() => updateStatus(s._id, 'revoked')}>
                  {busyId === s._id ? 'Updating…' : 'Confirm'}
                </button>
                <button type="button" className="alt" disabled={busyId === s._id} onClick={() => setConfirmingId('')}>Cancel</button>
              </div>}
            </div>
          </article>
        )
          })}
          {!visibleRows.length && <div className="admin-empty"><h3>No matching requests</h3><p>Try changing the search or selected filter.</p></div>}
        </div>
      </section>
    </div>
  )
}

/* ---------- public surprise page ---------- */
function Public() {
  const { slug } = useParams(), { tpl, error: templateError } = useTemplate()
  const [doc, setDoc] = useState(''), [failure, setFailure] = useState(''), [attempt, setAttempt] = useState(0)
  const frame = useRef(null)
  useEffect(() => {
    if (!tpl) return
    let active = true
    setDoc('')
    setFailure('')
    api(`/public/${slug}`)
      .then(r => { if (active) setDoc(buildDoc(tpl, { ui: r.ui }, true)) })
      .catch(e => { if (active) setFailure(e.status === 404 ? 'not-found' : 'load-failed') })
    return () => { active = false }
  }, [tpl, slug, attempt])
  useEffect(() => {
    let active = true
    const onMessage = async event => {
      const target = frame.current?.contentWindow
      if (!target || event.source !== target || event.data?.type !== 'verify-pin' ||
          !/^\d{4}$/.test(event.data.pin)) return
      try {
        const result = await api(`/public/${slug}/verify-pin`, { method: 'POST', body: { pin: event.data.pin } })
        if (active) target.postMessage({ type: 'pin-result', ok: true, config: templateConfig(result.config, true) }, '*')
      } catch (e) {
        if (active) target.postMessage({ type: 'pin-result', ok: false, status: e.status || 0, retryAfter: e.retryAfter }, '*')
      }
    }
    window.addEventListener('message', onMessage)
    return () => {
      active = false
      window.removeEventListener('message', onMessage)
    }
  }, [slug])
  if (templateError) return <div className="wrap" role="alert"><h2>Surprise page unavailable</h2><p>{templateError}</p></div>
  if (failure === 'not-found') return <div className="wrap"><h2>Link kidaikkala 😕</h2><p>Intha link illa or disable aagirukku.</p></div>
  if (failure) return <div className="wrap" role="alert"><h2>Could not load this surprise</h2><p>Check your connection and try again.</p><button onClick={() => setAttempt(value => value + 1)}>Try again</button></div>
  if (!doc) return <div className="wrap" role="status">Loading…</div>
  return <iframe ref={frame} title="surprise" sandbox="allow-scripts allow-downloads" srcDoc={doc}
    style={{ position: 'fixed', inset: 0, width: '100%', height: '100%', border: 0 }} />
}

/* ---------- full-screen trial preview (own page) ---------- */
function Preview() {
  const nav = useNavigate(), { tpl, error: templateError } = useTemplate()
  const [ended, setEnded] = useState(false)
  const draft = (() => { try { return JSON.parse(localStorage.getItem('draft') || 'null') } catch { return null } })()
  useEffect(() => {
    if (!draft) nav('/create', { replace: true })
    const onMsg = e => { if (e.data === 'surprise-end') setEnded(true) }
    addEventListener('message', onMsg); return () => removeEventListener('message', onMsg)
  }, [])
  useEffect(() => { if (ended) { const t = setTimeout(() => nav('/create'), 7000); return () => clearTimeout(t) } }, [ended])
  if (templateError) return <div className="wrap" role="alert"><p className="err">{templateError}</p><button onClick={() => nav('/create')}>Back to edit</button></div>
  if (!draft || !tpl) return <div className="wrap">Loading…</div>
  return (
    <>
      <iframe className="surprise-frame" title="trial" sandbox="allow-scripts allow-downloads" srcDoc={buildDoc(tpl, draft)} />
      <button onClick={() => nav('/create')} style={{ position: 'fixed', top: 10, left: 10, zIndex: 99, padding: '8px 14px' }}>✕ Back</button>
      {ended && <div style={{ position: 'fixed', bottom: 14, left: 0, right: 0, textAlign: 'center', zIndex: 99 }}>
        <button onClick={() => nav('/create')}>Trial mudinjuchu ✓ Back to edit</button></div>}
    </>
  )
}
