import { ArrowRight, CheckCircle2, Clock3, LocateFixed, MapPin, Menu, ShieldCheck, Sparkles, Upload, Users, X } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { GarbageMap, type MapComplaint } from './components/GarbageMap'
import { loadCurrentProfile, roleHome, type CurrentProfile } from './lib/auth'
import { isSupabaseConfigured, supabase } from './lib/supabase'
import './App.css'

function normalizeMapComplaints(rows: unknown[]): MapComplaint[] {
  return rows.flatMap((row) => {
    if (!row || typeof row !== 'object') return []
    const item = row as Record<string, unknown>
    const latitude = Number(item.latitude)
    const longitude = Number(item.longitude)
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) return []
    return [{ ...item, latitude, longitude } as MapComplaint]
  })
}

function normalizePathname(pathname: string) {
  return pathname.replace(/\/+/g, '/').replace(/\/+$/, '') || '/'
}

function routeId(path: string, prefix: string) {
  if (!path.startsWith(prefix)) return ''
  const value = path.slice(prefix.length).split('/')[0]
  return value ? decodeURIComponent(value) : ''
}

function queryErrorMessage(error: { code?: string; message?: string } | null, fallback: string) {
  if (!error) return fallback
  if (error.code === '42501' || error.code === '401') return "You don't have permission to view this complaint."
  return error.message || fallback
}

type EvidenceLoadResult = { urls: string[]; message: string }

async function loadEvidenceUrls(complaintId: string, imageType: 'before' | 'after'): Promise<EvidenceLoadResult> {
  if (!supabase) throw new Error('Supabase is not configured.')
  const { data: rows, error } = await supabase.from('complaint_images').select('storage_path').eq('complaint_id', complaintId).eq('image_type', imageType).order('created_at', { ascending: true })
  if (error) throw error
  if (!rows?.length) return { urls: [], message: '' }
  const results = await Promise.all((rows as Array<{ storage_path: string | null }>).map(async (row) => {
    if (!row.storage_path) return { url: '', failed: true, reason: 'Evidence record exists, but the image file path is missing.' }
    const result = await supabase!.storage.from('complaint-images').createSignedUrl(row.storage_path, 3600)
    if (import.meta.env.DEV) console.debug('[evidence signed URL]', { imageType, storagePath: row.storage_path, result: result.data, error: result.error && { code: result.error.name, message: result.error.message, statusCode: result.error.statusCode, ...result.error as unknown as Record<string, unknown> } })
    if (result.error || !result.data?.signedUrl) return { url: '', failed: true, reason: result.error ? `Unable to load ${imageType} evidence image.` : `Unable to load ${imageType} evidence image.` }
    return { url: result.data.signedUrl, failed: false, reason: '' }
  }))
  const failed = results.find((result) => result.failed)
  return { urls: results.filter((result) => result.url).map((result) => result.url), message: failed?.reason ?? '' }
}

function App() {
  const [menuOpen, setMenuOpen] = useState(false)
  const [authLoading, setAuthLoading] = useState(() => Boolean(supabase))
  const [profile, setProfile] = useState<CurrentProfile | null>(null)
  const [authError, setAuthError] = useState('')
  const path = normalizePathname(window.location.pathname)

  useEffect(() => {
    if (import.meta.env.DEV && window.location.hostname === '127.0.0.1') {
      window.location.replace(window.location.href.replace('127.0.0.1', 'localhost'))
    }
  }, [])

  useEffect(() => {
    if (!supabase) return

    let active = true
    async function syncProfile(session: Parameters<typeof loadCurrentProfile>[0]) {
      try {
        if (active) setAuthError('')
        const currentProfile = await loadCurrentProfile(session)
        if (active) setProfile(currentProfile)
      } catch (error) {
        if (active) setAuthError(error instanceof Error ? error.message : 'Unable to load your profile.')
      } finally {
        if (active) setAuthLoading(false)
      }
    }

    supabase.auth.getSession().then(({ data }) => syncProfile(data.session))
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setAuthLoading(true)
      void syncProfile(session)
    })
    return () => {
      active = false
      listener.subscription.unsubscribe()
    }
  }, [])

  const isCitizenRoute = path === '/citizen/report' || path === '/citizen/complaints' || path === '/citizen/map' || path.startsWith('/citizen/complaints/')
  const isRoleRoute = isCitizenRoute || path.startsWith('/officer/') || path.startsWith('/worker/')
  if (path === '/login' || path === '/register') return <AuthPage mode={path === '/login' ? 'login' : 'register'} />
  if (authLoading && isRoleRoute) return <LoadingPage />
  if (authError && isRoleRoute) return <AuthStateError message={authError} />
  if (profile?.role === 'officer' && isCitizenRoute) return <RoleRedirect to="/officer/dashboard" />
  if (profile?.role === 'worker' && isCitizenRoute) return <RoleRedirect to="/worker/dashboard" />
  if (path === '/citizen/report') return <ReportPage />
  if (path.startsWith('/citizen/complaints/') && path !== '/citizen/complaints/') return <CitizenComplaintDetailPage complaintId={routeId(path, '/citizen/complaints/')} />
  if (path === '/citizen/complaints') return <CitizenComplaintsPage />
  if (path === '/citizen/map') return <CitizenMapPage />
  if (path === '/officer/dashboard') return profile?.role === 'officer' ? <OfficerDashboardPage /> : <UnauthorizedPage />
  if (path === '/officer/analytics') return profile?.role === 'officer' ? <OfficerAnalyticsPage /> : <UnauthorizedPage />
  if (path === '/officer/map') return profile?.role === 'officer' ? <OfficerMapPage /> : <UnauthorizedPage />
  if (path.startsWith('/officer/complaints/') && path !== '/officer/complaints/') return profile?.role === 'officer' ? <OfficerComplaintDetailPage complaintId={routeId(path, '/officer/complaints/')} /> : <UnauthorizedPage />
  if (path === '/officer/complaints') return profile?.role === 'officer' ? <OfficerComplaintsPage /> : <UnauthorizedPage />
  if (path.startsWith('/worker/tasks/') && path !== '/worker/tasks/') return profile?.role === 'worker' ? <WorkerTaskDetailPage taskId={routeId(path, '/worker/tasks/')} /> : <UnauthorizedPage />
  if (path === '/worker/tasks') return profile?.role === 'worker' ? <WorkerTasksPage /> : <UnauthorizedPage />
  if (path === '/worker/map') return profile?.role === 'worker' ? <WorkerMapPage /> : <UnauthorizedPage />
  if (path === '/worker/dashboard') return profile?.role === 'worker' ? <WorkerDashboardPage /> : <UnauthorizedPage />
  if (path === '/notifications') return <NotificationsPage />

  return (
    <div className="app-shell">
      <header className="site-header">
        <a className="brand" href="/" aria-label="Swachh Nagar home">
          <span className="brand-mark"><Sparkles size={19} /></span>
          <span>Swachh <b>Nagar</b></span>
        </a>
        <nav className={menuOpen ? 'main-nav is-open' : 'main-nav'} aria-label="Main navigation">
          <a href="#how-it-works">How it works</a>
          <a href="#impact">Our impact</a>
          <a href="#about">About</a>
          <a className="nav-login" href="/login">Log in</a>
          <a className="button button-small" href="/register">Join the movement <ArrowRight size={16} /></a>
        </nav>
        <button className="icon-button menu-button" type="button" onClick={() => setMenuOpen(!menuOpen)} aria-label={menuOpen ? 'Close menu' : 'Open menu'}>
          {menuOpen ? <X size={22} /> : <Menu size={22} />}
        </button>
      </header>

      <main>
        <section className="hero-section">
          <div className="hero-copy">
            <p className="eyebrow"><span /> Civic action, made visible</p>
            <h1>A cleaner city starts with <em>you.</em></h1>
            <p className="hero-lede">Report garbage. Track the action. Build a Swachh Nagar together.</p>
            <div className="hero-actions">
              <a className="button" href="/register">Report an issue <ArrowRight size={17} /></a>
              <a className="text-link" href="#how-it-works">See how it works <ArrowRight size={16} /></a>
            </div>
            <div className="trust-row"><ShieldCheck size={16} /> Your report goes directly to your municipal team.</div>
          </div>
          <div className="hero-visual" aria-label="Civic cleanliness dashboard preview">
            <div className="visual-orbit orbit-one" />
            <div className="visual-orbit orbit-two" />
            <div className="city-card">
              <div className="city-card-head"><span>COMMUNITY MAP</span><span className="live-dot">OpenStreetMap</span></div>
              <div className="city-map"><span className="map-pin pin-a"><MapPin size={22} /></span><span className="map-pin pin-b"><MapPin size={22} /></span><span className="map-pin pin-c"><MapPin size={22} /></span><div className="map-road road-a" /><div className="map-road road-b" /><div className="map-road road-c" /></div>
              <div className="city-card-foot"><span>Reports appear here after you sign in</span><span className="status-pill"><span /> Real-time updates</span></div>
            </div>
            <div className="floating-note note-top"><span className="note-icon green"><CheckCircle2 size={17} /></span><span><b>Track every update</b><small>Verified status history</small></span></div>
            <div className="floating-note note-bottom"><span className="note-icon amber"><Clock3 size={17} /></span><span><b>Stay informed</b><small>Notifications for your reports</small></span></div>
          </div>
        </section>

        <section className="stats-strip" id="impact">
          <div><strong>One simple flow</strong><span>from report to resolution</span></div>
          <div><strong><Users size={19} /> Everyone has a role</strong><span>Citizens · Officers · Workers</span></div>
          <div><strong><MapPin size={19} /> Every report is mapped</strong><span>Real-time, local action</span></div>
        </section>

        <section className="how-section" id="how-it-works">
          <div className="section-intro"><p className="eyebrow"><span /> How it works</p><h2>From complaint to clean street.</h2><p>One transparent workflow that keeps every report moving and every community informed.</p></div>
          <div className="steps-grid">
            <article className="step-card"><span className="step-number">01</span><MapPin size={25} /><h3>Spot it</h3><p>See a garbage issue? Pin the location, add a photo, and tell us what happened.</p></article>
            <article className="step-card featured-step"><span className="step-number">02</span><ShieldCheck size={25} /><h3>We route it</h3><p>Your municipal team verifies the report and assigns it to the right sanitation worker.</p></article>
            <article className="step-card"><span className="step-number">03</span><CheckCircle2 size={25} /><h3>Watch it clear</h3><p>Follow progress in real time, from the first action to the final resolution.</p></article>
          </div>
        </section>
      </main>

      <footer className="site-footer" id="about"><span>Swachh Nagar</span><span>Built for cleaner, kinder cities.</span><span>© 2026</span></footer>
    </div>
  )
}

function LoadingPage() {
  return <div className="auth-page"><div className="auth-panel"><p className="state-message">Loading your Swachh Nagar profile...</p></div></div>
}

function AuthStateError({ message }: { message: string }) {
  return <div className="auth-page"><div className="auth-panel"><h1>Profile unavailable.</h1><p className="form-message error-message">{message}</p><a className="button auth-submit" href="/login">Return to login <ArrowRight size={17} /></a></div></div>
}

function RoleRedirect({ to }: { to: string }) {
  useEffect(() => { window.location.replace(to) }, [to])
  return <LoadingPage />
}

function UnauthorizedPage() {
  return <div className="auth-page"><div className="auth-panel"><p className="eyebrow"><span /> Access denied</p><h1>Not your workspace.</h1><p className="auth-copy">Your account does not have permission to open this area.</p><a className="button auth-submit" href={roleHome(undefined)}>Go to my workspace <ArrowRight size={17} /></a></div></div>
}

const reportCategories = ['Household Waste', 'Plastic Waste', 'Construction Waste', 'Open Dumping', 'Overflowing Dustbin', 'Organic Waste', 'Mixed Waste', 'Other'] as const
const severityOptions = ['low', 'medium', 'high', 'critical'] as const

function ReportPage() {
  const [latitude, setLatitude] = useState('')
  const [longitude, setLongitude] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const [loadingLocation, setLoadingLocation] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  function useCurrentLocation() {
    setError('')
    if (!navigator.geolocation) {
      setError('Location is unavailable in this browser. Enter latitude and longitude manually.')
      return
    }
    setLoadingLocation(true)
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLatitude(position.coords.latitude.toFixed(6))
        setLongitude(position.coords.longitude.toFixed(6))
        setLoadingLocation(false)
      },
      () => {
        setLoadingLocation(false)
        setError('Location permission was denied or unavailable. Enter latitude and longitude manually.')
      },
      { enableHighAccuracy: true, timeout: 10000 },
    )
  }

  function handleFiles(event: React.ChangeEvent<HTMLInputElement>) {
    const selected = Array.from(event.target.files ?? [])
    const allowed = ['image/jpeg', 'image/png', 'image/webp']
    const invalid = selected.find((file) => !allowed.includes(file.type) || file.size > 10 * 1024 * 1024)
    if (invalid) {
      setError('Images must be JPG, PNG, or WEBP files smaller than 10 MB.')
      return
    }
    setError('')
    setFiles(selected)
  }

  async function submitReport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setSuccess('')
    if (!supabase || !isSupabaseConfigured) {
      setError('Supabase is not configured. Add the project credentials to .env.')
      return
    }
    if (!latitude || !longitude || files.length === 0) {
      setError('Add a location and at least one garbage photograph before submitting.')
      return
    }
    const form = new FormData(event.currentTarget)
    const lat = Number(latitude)
    const lng = Number(longitude)
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      setError('Enter valid latitude and longitude values.')
      return
    }
    setSubmitting(true)
    const { data: sessionData, error: sessionError } = await supabase.auth.getSession()
    if (sessionError || !sessionData.session) {
      setSubmitting(false)
      setError('Please log in as a citizen before submitting a report.')
      return
    }
    const userId = sessionData.session.user.id
    const { data: complaint, error: complaintError } = await supabase.from('complaints').insert({
      citizen_id: userId,
      category: String(form.get('category')),
      severity: String(form.get('severity')),
      priority: String(form.get('severity')),
      description: String(form.get('description')),
      address: String(form.get('address') ?? '') || null,
      locality: String(form.get('locality') ?? '') || null,
      latitude: lat,
      longitude: lng,
    }).select('id, complaint_number').single()
    if (complaintError || !complaint) {
      setSubmitting(false)
      setError(complaintError?.message ?? 'The complaint could not be created.')
      return
    }
    for (const file of files) {
      const storagePath = `${userId}/${complaint.id}/${crypto.randomUUID()}-${file.name}`
      const { error: uploadError } = await supabase.storage.from('complaint-images').upload(storagePath, file, { contentType: file.type, upsert: false })
      if (uploadError) {
        setSubmitting(false)
        const bucketMessage = uploadError.message.toLowerCase().includes('bucket not found')
          ? ' Run supabase/migrations/002_storage.sql in the Supabase SQL Editor, then try again.'
          : ''
        const policyMessage = uploadError.message.toLowerCase().includes('row-level security')
          ? ' Run the Storage policies in supabase/migrations/002_storage.sql for the complaint-images bucket, then try again.'
          : ''
        setError(`Complaint ${complaint.complaint_number} was created, but image upload failed: ${uploadError.message}.${bucketMessage}${policyMessage}`)
        return
      }
      const { error: imageError } = await supabase.from('complaint_images').insert({ complaint_id: complaint.id, uploaded_by: userId, image_type: 'before', storage_path: storagePath, latitude: lat, longitude: lng, captured_at: new Date().toISOString() })
      if (imageError) {
        setSubmitting(false)
        setError(`Complaint ${complaint.complaint_number} was created, but image metadata could not be saved: ${imageError.message}`)
        return
      }
    }
    setSubmitting(false)
    setSuccess(`Report ${complaint.complaint_number} submitted successfully.`)
    event.currentTarget.reset()
    setFiles([])
  }

  return <div className="report-page"><header className="report-header"><a className="brand" href="/"><span className="brand-mark"><Sparkles size={19} /></span><span>Swachh <b>Nagar</b></span></a><nav className="report-nav"><a href="/citizen/complaints">My complaints</a><a className="text-link" href="/">Home <ArrowRight size={16} /></a></nav></header><main className="report-main"><div className="report-heading"><p className="eyebrow"><span /> Citizen report</p><h1>Make your street visible.</h1><p>Share what needs attention and your municipal team can take it from there.</p></div><form className="report-form" onSubmit={submitReport}><section className="report-section"><div className="section-label"><span>01</span><div><h2>Where is the issue?</h2><p>Use your current location or enter coordinates manually.</p></div></div><button className="location-button" type="button" onClick={useCurrentLocation} disabled={loadingLocation}><LocateFixed size={17} /> {loadingLocation ? 'Finding location...' : 'Use my current location'}</button><div className="field-grid"><label>Latitude<input value={latitude} onChange={(event) => setLatitude(event.target.value)} inputMode="decimal" placeholder="e.g. 19.0760" required /></label><label>Longitude<input value={longitude} onChange={(event) => setLongitude(event.target.value)} inputMode="decimal" placeholder="e.g. 72.8777" required /></label></div><div className="field-grid"><label>Address<input name="address" placeholder="Street or landmark" /></label><label>Locality<input name="locality" placeholder="Neighbourhood" /></label></div></section><section className="report-section"><div className="section-label"><span>02</span><div><h2>Add evidence</h2><p>Upload a clear photograph of the garbage issue.</p></div></div><label className="upload-box"><Upload size={23} /><strong>{files.length ? `${files.length} image${files.length > 1 ? 's' : ''} selected` : 'Choose photographs'}</strong><small>JPG, PNG, or WEBP · max 10 MB each</small><input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={handleFiles} /></label></section><section className="report-section"><div className="section-label"><span>03</span><div><h2>Describe the issue</h2><p>Help the team understand what they will find.</p></div></div><div className="field-grid"><label>Category<select name="category" defaultValue="Household Waste">{reportCategories.map((category) => <option key={category}>{category}</option>)}</select></label><label>Severity<select name="severity" defaultValue="medium">{severityOptions.map((severity) => <option key={severity} value={severity}>{severity[0].toUpperCase() + severity.slice(1)}</option>)}</select></label></div><label>Description<textarea name="description" minLength={10} required placeholder="What is happening at this location?" /></label></section>{error && <p className="form-message error-message">{error}</p>}{success && <div className="success-block"><p className="form-message success-message">{success}</p><a className="button button-small" href="/citizen/complaints">View my complaints <ArrowRight size={16} /></a></div>}<button className="button report-submit" type="submit" disabled={submitting}>{submitting ? 'Submitting report...' : 'Submit report'} <ArrowRight size={17} /></button></form></main></div>
}

function CitizenComplaintsPage() {
  const [complaints, setComplaints] = useState<Array<{ id: string; complaint_number: string; category: string; severity: string; status: string; locality: string | null; created_at: string }>>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    async function loadComplaints() {
      if (!supabase) {
        if (active) { setError('Supabase is not configured.'); setLoading(false) }
        return
      }
      const { data: sessionData } = await supabase.auth.getSession()
      if (!sessionData.session) {
        if (active) { setError('Please log in to view your complaints.'); setLoading(false) }
        return
      }
      const { data, error: queryError } = await supabase.from('complaints').select('id, complaint_number, category, severity, status, locality, created_at').eq('citizen_id', sessionData.session.user.id).order('created_at', { ascending: false })
      if (active) {
        if (queryError) setError(queryError.message)
        else setComplaints(data ?? [])
        setLoading(false)
      }
    }
    loadComplaints()
    return () => { active = false }
  })

  return <div className="report-page"><header className="report-header"><a className="brand" href="/"><span className="brand-mark"><Sparkles size={19} /></span><span>Swachh <b>Nagar</b></span></a><a className="button button-small" href="/citizen/report">Report an issue <ArrowRight size={16} /></a></header><main className="complaints-main"><div className="report-heading"><p className="eyebrow"><span /> Citizen dashboard</p><h1>My complaints.</h1><p>Follow every report from submission through resolution.</p></div>{loading && <p className="state-message">Loading your complaints...</p>}{error && <p className="form-message error-message">{error}</p>}{!loading && !error && complaints.length === 0 && <div className="empty-state"><CheckCircle2 size={28} /><h2>No complaints yet</h2><p>Your submitted reports will appear here.</p><a className="button" href="/citizen/report">Report your first issue <ArrowRight size={17} /></a></div>}{!loading && !error && complaints.length > 0 && <div className="complaints-list">{complaints.map((complaint) => <a className="complaint-row" href={`/citizen/complaints/${complaint.id}`} key={complaint.id}><div><span className="complaint-number">{complaint.complaint_number}</span><h2>{complaint.category}</h2><p>{complaint.locality || 'Location provided'} · {new Date(complaint.created_at).toLocaleDateString()}</p></div><div className="complaint-meta"><span className={`status-badge status-${complaint.status}`}>{complaint.status.replaceAll('_', ' ')}</span><span className={`severity-${complaint.severity}`}>{complaint.severity}</span></div></a>)}</div>}</main></div>
}

function CitizenComplaintDetailPage({ complaintId }: { complaintId: string }) {
  const [complaint, setComplaint] = useState<Record<string, string | null> | null>(null)
  const [history, setHistory] = useState<Array<{ id: string; old_status: string | null; new_status: string; changed_at: string; remarks: string | null }>>([])
  const [images, setImages] = useState<string[]>([])
  const [afterImages, setAfterImages] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    async function loadDetail() {
      if (!complaintId) { setError('Complaint ID is missing from the URL.'); setLoading(false); return }
      if (!supabase) { setError('Supabase is not configured.'); setLoading(false); return }
      const { data: sessionData } = await supabase.auth.getSession()
      if (!sessionData.session) { setError('Please log in to view this complaint.'); setLoading(false); return }
      const [complaintResult, historyResult, imageResult] = await Promise.all([
        supabase.from('complaints').select('id, complaint_number, category, severity, priority, description, address, locality, latitude, longitude, status, created_at, updated_at, verified_at, assigned_at, completed_at, resolved_at').eq('id', complaintId).eq('citizen_id', sessionData.session.user.id).maybeSingle(),
        supabase.from('complaint_status_history').select('id, old_status, new_status, changed_at, remarks').eq('complaint_id', complaintId).order('changed_at', { ascending: true }),
        supabase.from('complaint_images').select('storage_path').eq('complaint_id', complaintId).eq('image_type', 'before').order('created_at', { ascending: true }),
      ])
      if (!active) return
      if (complaintResult.error) { setError(queryErrorMessage(complaintResult.error, 'Unable to load complaint. Please try again.')); setLoading(false); return }
      if (!complaintResult.data) { setError('Complaint not found.'); setLoading(false); return }
      setComplaint(complaintResult.data)
      setHistory(historyResult.data ?? [])
      setLoading(false)
      if (historyResult.error || imageResult.error) setError('Unable to load the complaint timeline or evidence.')
      const [signedUrls, signedAfterUrls] = await Promise.all([loadEvidenceUrls(complaintId, 'before'), loadEvidenceUrls(complaintId, 'after')])
      if (!active) return
      setImages(signedUrls.urls)
      setAfterImages(signedAfterUrls.urls)
      if (signedUrls.message || signedAfterUrls.message) setError([signedUrls.message, signedAfterUrls.message].filter(Boolean).join(' '))
    }
    loadDetail().catch((reason: unknown) => { if (active) { setError(reason instanceof Error ? reason.message : 'Complaint evidence could not be loaded.'); setLoading(false) } })
    return () => { active = false }
  }, [complaintId])

  return <div className="report-page"><header className="report-header"><a className="brand" href="/"><span className="brand-mark"><Sparkles size={19} /></span><span>Swachh <b>Nagar</b></span></a><a className="text-link" href="/citizen/complaints">Back to my complaints <ArrowRight size={16} /></a></header><main className="complaints-main">{loading && <p className="state-message">Loading complaint details...</p>}{error && <p className="form-message error-message">{error}</p>}{complaint && <><div className="detail-heading"><p className="eyebrow"><span /> {complaint.complaint_number}</p><h1>{complaint.category}</h1><span className={`status-badge status-${complaint.status}`}>{String(complaint.status).replaceAll('_', ' ')}</span></div><div className="detail-grid"><section className="detail-panel"><h2>Report details</h2><p>{complaint.description}</p><dl><div><dt>Severity</dt><dd className={`severity-${complaint.severity}`}>{complaint.severity}</dd></div><div><dt>Location</dt><dd>{complaint.address || 'Address not provided'}{complaint.locality ? ` · ${complaint.locality}` : ''}</dd></div><div><dt>Coordinates</dt><dd>{complaint.latitude}, {complaint.longitude}</dd></div><div><dt>Submitted</dt><dd>{new Date(String(complaint.created_at)).toLocaleString()}</dd></div></dl></section><section className="detail-panel"><h2>Cleanup Evidence</h2><div className="evidence-columns"><div><h3>Before cleaning</h3>{images.length ? <div className="evidence-grid">{images.map((image) => <img src={image} alt="Before cleaning evidence" key={image} />)}</div> : <p className="state-message">Before-cleaning image not uploaded yet.</p>}</div><div><h3>After cleaning</h3>{afterImages.length ? <div className="evidence-grid">{afterImages.map((image) => <img src={image} alt="After cleaning evidence" key={image} />)}</div> : <p className="state-message">After-cleaning image not uploaded yet.</p>}</div></div></section></div><section className="detail-panel history-panel"><h2>Cleanup timeline</h2><div className="history-list">{history.map((item) => <div className="history-item" key={item.id}><span className="history-dot" /><div><strong>{item.new_status.replaceAll('_', ' ')}</strong><p>{new Date(item.changed_at).toLocaleString()}{item.remarks ? ` · ${item.remarks}` : ''}</p></div></div>)}</div></section></>}</main></div>
}

function OfficerDashboardPage() {
  const [stats, setStats] = useState<Record<string, number>>({ total: 0, reported: 0, verified: 0, assigned: 0, in_progress: 0, completed: 0, resolved: 0, rejected: 0, high_priority: 0, workers: 0 })
  const [recent, setRecent] = useState<Array<{ id: string; complaint_number: string; category: string; status: string; severity: string; locality: string | null; created_at: string }>>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    async function loadDashboard() {
      if (!supabase) { setError('Supabase is not configured.'); setLoading(false); return }
      const client = supabase
      const { data: sessionData } = await supabase.auth.getSession()
      if (!sessionData.session) { setError('Please log in with a municipal officer account.'); setLoading(false); return }
      const { data: profile } = await supabase.from('profiles').select('role').eq('id', sessionData.session.user.id).maybeSingle()
      if (profile?.role !== 'officer') { setError('Unauthorized. This dashboard is for municipal officers.'); setLoading(false); return }
      const statuses = ['reported', 'verified', 'assigned', 'in_progress', 'completed', 'resolved', 'rejected']
      const results = await Promise.all([
        ...statuses.map((status) => client.from('complaints').select('id', { count: 'exact', head: true }).eq('status', status)),
        client.from('complaints').select('id', { count: 'exact', head: true }),
        client.from('complaints').select('id', { count: 'exact', head: true }).in('severity', ['high', 'critical']),
        client.from('workers').select('id', { count: 'exact', head: true }).eq('is_active', true),
        client.from('complaints').select('id, complaint_number, category, status, severity, locality, created_at').order('created_at', { ascending: false }).limit(8),
      ])
      if (!active) return
      const recentResult = results[results.length - 1]
      if (recentResult.error) { setError(recentResult.error.message); setLoading(false); return }
      const values = Object.fromEntries(statuses.map((status, index) => [status, results[index].count ?? 0]))
      setStats({ ...values, total: results[statuses.length].count ?? 0, high_priority: results[statuses.length + 1].count ?? 0, workers: results[statuses.length + 2].count ?? 0 })
      setRecent((recentResult.data ?? []) as typeof recent)
      setLoading(false)
    }
    loadDashboard()
    return () => { active = false }
  }, [])

  const cards = [['total', 'Total complaints'], ['reported', 'Pending verification'], ['verified', 'Verified'], ['assigned', 'Assigned'], ['in_progress', 'In progress'], ['completed', 'Completed'], ['resolved', 'Resolved'], ['rejected', 'Rejected'], ['high_priority', 'High priority'], ['workers', 'Active workers']] as const
  return <div className="dashboard-page"><header className="dashboard-header"><a className="brand" href="/"><span className="brand-mark"><Sparkles size={19} /></span><span>Swachh <b>Nagar</b></span></a><div className="dashboard-nav"><span>Municipal officer</span><a className="text-link" href="/">Home <ArrowRight size={16} /></a></div></header><main className="dashboard-main"><div className="dashboard-heading"><div><p className="eyebrow"><span /> Operations overview</p><h1>Keep the city moving.</h1><p>Live activity from the Swachh Nagar complaint system.</p></div><a className="button button-small" href="/officer/complaints">Manage complaints <ArrowRight size={16} /></a></div>{loading && <p className="state-message">Loading municipal data...</p>}{error && <p className="form-message error-message">{error}</p>}{!loading && !error && <><div className="stats-grid">{cards.map(([key, label]) => <div className="dashboard-stat" key={key}><span>{label}</span><strong>{stats[key]}</strong></div>)}</div><section className="recent-section"><div className="section-title"><h2>Recent complaints</h2><a className="text-link" href="/officer/complaints">View all <ArrowRight size={15} /></a></div>{recent.length === 0 ? <div className="empty-state"><CheckCircle2 size={26} /><h2>No complaints yet</h2><p>New citizen reports will appear here.</p></div> : <div className="complaints-list">{recent.map((complaint) => <a className="complaint-row" href={`/officer/complaints/${complaint.id}`} key={complaint.id}><div><span className="complaint-number">{complaint.complaint_number}</span><h2>{complaint.category}</h2><p>{complaint.locality || 'Location provided'} · {new Date(complaint.created_at).toLocaleDateString()}</p></div><div className="complaint-meta"><span className={`status-badge status-${complaint.status}`}>{complaint.status.replaceAll('_', ' ')}</span><span className={`severity-${complaint.severity}`}>{complaint.severity}</span></div></a>)}</div>}</section></>}</main></div>
}

function OfficerComplaintsPage() {
  const [complaints, setComplaints] = useState<Array<{ id: string; complaint_number: string; category: string; status: string; severity: string; priority: string; locality: string | null; created_at: string }>>([])
  const [statusFilter, setStatusFilter] = useState('all')
  const [severityFilter, setSeverityFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    async function loadComplaints() {
      if (!supabase) { setError('Supabase is not configured.'); setLoading(false); return }
      const client = supabase
      const { data: sessionData } = await client.auth.getSession()
      if (!sessionData.session) { setError('Please log in with a municipal officer account.'); setLoading(false); return }
      const { data: profile } = await client.from('profiles').select('role').eq('id', sessionData.session.user.id).maybeSingle()
      if (profile?.role !== 'officer') { setError('Unauthorized. This list is for municipal officers.'); setLoading(false); return }
      let query = client.from('complaints').select('id, complaint_number, category, status, severity, priority, locality, created_at').order('created_at', { ascending: false })
      if (statusFilter !== 'all') query = query.eq('status', statusFilter)
      if (severityFilter !== 'all') query = query.eq('severity', severityFilter)
      const { data, error: queryError } = await query
      if (!active) return
      if (queryError) setError(queryError.message)
      else setComplaints(data ?? [])
      setLoading(false)
    }
    loadComplaints()
    return () => { active = false }
  }, [statusFilter, severityFilter])

  const visibleComplaints = complaints.filter((complaint) => {
    const term = search.trim().toLowerCase()
    return !term || [complaint.complaint_number, complaint.category, complaint.locality ?? ''].some((value) => value.toLowerCase().includes(term))
  })
  const statuses = ['reported', 'under_verification', 'verified', 'assigned', 'in_progress', 'completed', 'resolved', 'rejected']
  return <div className="dashboard-page"><header className="dashboard-header"><a className="brand" href="/"><span className="brand-mark"><Sparkles size={19} /></span><span>Swachh <b>Nagar</b></span></a><nav className="dashboard-nav"><a href="/officer/dashboard">Dashboard</a><a className="text-link" href="/">Home <ArrowRight size={16} /></a></nav></header><main className="dashboard-main"><div className="dashboard-heading"><div><p className="eyebrow"><span /> Municipal operations</p><h1>Complaint queue.</h1><p>Review and prioritize reports from across the city.</p></div></div><div className="filter-bar"><input aria-label="Search complaints" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search number, category, locality" /><select aria-label="Filter by status" value={statusFilter} onChange={(event) => { setLoading(true); setError(''); setStatusFilter(event.target.value) }}><option value="all">All statuses</option>{statuses.map((status) => <option value={status} key={status}>{status.replaceAll('_', ' ')}</option>)}</select><select aria-label="Filter by severity" value={severityFilter} onChange={(event) => { setLoading(true); setError(''); setSeverityFilter(event.target.value) }}><option value="all">All severity</option>{severityOptions.map((severity) => <option value={severity} key={severity}>{severity}</option>)}</select></div>{loading && <p className="state-message">Loading complaints...</p>}{error && <p className="form-message error-message">{error}</p>}{!loading && !error && visibleComplaints.length === 0 && <div className="empty-state"><CheckCircle2 size={26} /><h2>No matching complaints</h2><p>Live reports will appear here when they match your filters.</p></div>}{!loading && !error && visibleComplaints.length > 0 && <div className="complaints-list officer-list">{visibleComplaints.map((complaint) => <a className="complaint-row" href={`/officer/complaints/${complaint.id}`} key={complaint.id}><div><span className="complaint-number">{complaint.complaint_number}</span><h2>{complaint.category}</h2><p>{complaint.locality || 'Location provided'} · {new Date(complaint.created_at).toLocaleString()}</p></div><div className="complaint-meta"><span className={`status-badge status-${complaint.status}`}>{complaint.status.replaceAll('_', ' ')}</span><span className={`severity-${complaint.severity}`}>{complaint.severity} priority: {complaint.priority}</span></div></a>)}</div>}</main></div>
}

function OfficerComplaintDetailPage({ complaintId }: { complaintId: string }) {
  const [complaint, setComplaint] = useState<{ id: string; complaint_number: string; category: string; severity: string; priority: string; description: string; address: string | null; locality: string | null; latitude: number; longitude: number; status: string; created_at: string } | null>(null)
  const [workers, setWorkers] = useState<Array<{ id: string; full_name: string }>>([])
  const [history, setHistory] = useState<Array<{ id: string; new_status: string; changed_at: string; remarks: string | null }>>([])
  const [images, setImages] = useState<string[]>([])
  const [afterImages, setAfterImages] = useState<string[]>([])
  const [status, setStatus] = useState('')
  const [priority, setPriority] = useState('')
  const [workerId, setWorkerId] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const loadDetail = useCallback(async () => {
    if (!complaintId) { setError('Complaint ID is missing from the URL.'); setLoading(false); return }
    if (!supabase) { setError('Supabase is not configured.'); setLoading(false); return }
    const client = supabase
    const [complaintResult, historyResult, imageResult, workersResult] = await Promise.all([
      client.from('complaints').select('id, complaint_number, category, severity, priority, description, address, locality, latitude, longitude, status, created_at').eq('id', complaintId).maybeSingle(),
      client.from('complaint_status_history').select('id, new_status, changed_at, remarks').eq('complaint_id', complaintId).order('changed_at', { ascending: true }),
      client.from('complaint_images').select('storage_path').eq('complaint_id', complaintId).eq('image_type', 'before').order('created_at', { ascending: true }),
      client.from('workers').select('id, full_name').eq('is_active', true).order('full_name'),
    ])
    if (complaintResult.error) { setError(queryErrorMessage(complaintResult.error, 'Unable to load complaint. Please try again.')); setLoading(false); return }
    if (!complaintResult.data) { setError('Complaint not found.'); setLoading(false); return }
    setComplaint(complaintResult.data)
    setStatus(complaintResult.data.status)
    setPriority(complaintResult.data.priority)
    setWorkers(workersResult.data ?? [])
    setHistory(historyResult.data ?? [])
    setLoading(false)
    if (historyResult.error || imageResult.error || workersResult.error) setError('Unable to load the complaint timeline or supporting data.')
    const [signedUrls, signedAfterUrls] = await Promise.all([loadEvidenceUrls(complaintId, 'before'), loadEvidenceUrls(complaintId, 'after')])
    setImages(signedUrls.urls)
    setAfterImages(signedAfterUrls.urls)
    if (signedUrls.message || signedAfterUrls.message) setError([signedUrls.message, signedAfterUrls.message].filter(Boolean).join(' '))
  }, [complaintId])

  useEffect(() => { void loadDetail().catch((reason: unknown) => { setError(reason instanceof Error ? reason.message : 'Complaint evidence could not be loaded.'); setLoading(false) }) }, [loadDetail])

  async function saveChanges() {
    if (!supabase || !complaint) return
    setSaving(true); setError(''); setMessage('')
    const client = supabase
    const { data: sessionData } = await client.auth.getSession()
    if (!sessionData.session) { setError('Your session has expired. Please log in again.'); setSaving(false); return }

    if (workerId) {
      const { data: worker, error: workerError } = await client.from('workers').select('id, is_active').eq('id', workerId).maybeSingle()
      if (workerError || !worker) { setError(workerError?.message ?? 'The selected worker was not found.'); setSaving(false); return }
      if (!worker.is_active) { setError('The selected worker is inactive. Choose an active worker.'); setSaving(false); return }
      const { data: existingAssignments, error: existingError } = await client.from('worker_assignments').select('id, worker_id').eq('complaint_id', complaint.id).is('completed_at', null).limit(1)
      if (existingError) { setError(existingError.message); setSaving(false); return }
      const existingAssignment = existingAssignments?.[0]
      if (existingAssignment) {
        setError(existingAssignment.worker_id === workerId ? 'This worker is already assigned to the complaint.' : 'This complaint already has an active worker assignment.')
        setSaving(false)
        return
      }
      const { error: assignmentError } = await client.from('worker_assignments').insert({ complaint_id: complaint.id, worker_id: workerId, assigned_by: sessionData.session.user.id }).select('id').single()
      if (assignmentError) { setError(assignmentError.message); setSaving(false); return }
    }

    const nextStatus = workerId ? 'assigned' : status
    const now = new Date().toISOString()
    const updates: { status?: string; priority?: string; assigned_at?: string; verified_at?: string; completed_at?: string; resolved_at?: string } = { status: nextStatus, priority }
    if (nextStatus === 'assigned' && complaint.status !== 'assigned') updates.assigned_at = now
    if (nextStatus === 'verified' && complaint.status !== 'verified') updates.verified_at = now
    if (nextStatus === 'completed' && complaint.status !== 'completed') updates.completed_at = now
    if (nextStatus === 'resolved' && complaint.status !== 'resolved') updates.resolved_at = now
    const { error: updateError } = await client.from('complaints').update(updates).eq('id', complaint.id)
    if (updateError) { setError(updateError.message); setSaving(false); return }
    setMessage('Complaint updates saved.')
    setSaving(false)
    await loadDetail()
  }

  return <div className="dashboard-page"><header className="dashboard-header"><a className="brand" href="/"><span className="brand-mark"><Sparkles size={19} /></span><span>Swachh <b>Nagar</b></span></a><a className="text-link" href="/officer/complaints">Back to queue <ArrowRight size={16} /></a></header><main className="complaints-main">{loading && <p className="state-message">Loading complaint details...</p>}{error && <p className="form-message error-message">{error}</p>}{complaint && <><div className="detail-heading"><p className="eyebrow"><span /> {complaint.complaint_number}</p><h1>{complaint.category}</h1><span className={`status-badge status-${complaint.status}`}>{complaint.status.replaceAll('_', ' ')}</span></div><div className="detail-grid"><section className="detail-panel"><h2>Complaint details</h2><p>{complaint.description}</p><dl><div><dt>Severity</dt><dd className={`severity-${complaint.severity}`}>{complaint.severity}</dd></div><div><dt>Location</dt><dd>{complaint.address || 'Address not provided'}{complaint.locality ? ` · ${complaint.locality}` : ''}</dd></div><div><dt>Coordinates</dt><dd>{complaint.latitude}, {complaint.longitude}</dd></div><div><dt>Submitted</dt><dd>{new Date(complaint.created_at).toLocaleString()}</dd></div></dl></section><section className="detail-panel"><h2>Before evidence</h2>{images.length ? <div className="evidence-grid">{images.map((image) => <img src={image} alt="Garbage report evidence" key={image} />)}</div> : <p className="state-message">No evidence image available.</p>}</section></div><section className="detail-panel review-panel"><h2>After-cleaning evidence</h2>{afterImages.length ? <div className="evidence-grid">{afterImages.map((image) => <img src={image} alt="After-cleaning evidence" key={image} />)}</div> : <p className="state-message">Worker evidence has not been submitted yet.</p>}{complaint.status === 'completed' && afterImages.length > 0 && <button className="button report-submit" type="button" disabled={saving} onClick={() => { setStatus('resolved'); void saveChanges() }}>Approve and resolve <CheckCircle2 size={17} /></button>}</section><section className="detail-panel officer-actions"><h2>Update workflow</h2><div className="field-grid"><label>Status<select value={status} onChange={(event) => setStatus(event.target.value)}>{['reported', 'under_verification', 'verified', 'assigned', 'in_progress', 'completed', 'resolved', 'rejected'].map((value) => <option value={value} key={value}>{value.replaceAll('_', ' ')}</option>)}</select></label><label>Priority<select value={priority} onChange={(event) => setPriority(event.target.value)}>{severityOptions.map((value) => <option value={value} key={value}>{value}</option>)}</select></label></div><label>Assign sanitation worker<select value={workerId} onChange={(event) => setWorkerId(event.target.value)}><option value="">Select a worker</option>{workers.map((worker) => <option value={worker.id} key={worker.id}>{worker.full_name}</option>)}</select></label><button className="button report-submit" type="button" disabled={saving} onClick={saveChanges}>{saving ? 'Saving...' : 'Save workflow updates'} <ArrowRight size={17} /></button>{error && <p className="form-message error-message">{error}</p>}{message && <p className="form-message success-message">{message}</p>}</section><section className="detail-panel history-panel"><h2>Status history</h2><div className="history-list">{history.map((item) => <div className="history-item" key={item.id}><span className="history-dot" /><div><strong>{item.new_status.replaceAll('_', ' ')}</strong><p>{new Date(item.changed_at).toLocaleString()}{item.remarks ? ` · ${item.remarks}` : ''}</p></div></div>)}</div></section></>}</main></div>
}

function OfficerAnalyticsPage() {
  const [rows, setRows] = useState<Array<{ category: string; status: string; created_at: string }>>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  useEffect(() => {
    async function loadAnalytics() {
      if (!supabase) { setError('Supabase is not configured.'); setLoading(false); return }
      const client = supabase
      const { data: sessionData } = await client.auth.getSession()
      if (!sessionData.session) { setError('Please log in with a municipal officer account.'); setLoading(false); return }
      const { data: profile } = await client.from('profiles').select('role').eq('id', sessionData.session.user.id).maybeSingle()
      if (profile?.role !== 'officer') { setError('Unauthorized. Analytics are for municipal officers.'); setLoading(false); return }
      const { data, error: queryError } = await client.from('complaints').select('category, status, created_at').order('created_at', { ascending: true })
      if (queryError) setError(queryError.message)
      else setRows(data ?? [])
      setLoading(false)
    }
    void loadAnalytics()
  }, [])
  const categoryData = Object.entries(rows.reduce<Record<string, number>>((counts, row) => { counts[row.category] = (counts[row.category] ?? 0) + 1; return counts }, {})).map(([name, value]) => ({ name, value }))
  const statusData = Object.entries(rows.reduce<Record<string, number>>((counts, row) => { counts[row.status] = (counts[row.status] ?? 0) + 1; return counts }, {})).map(([name, value]) => ({ name: name.replaceAll('_', ' '), value }))
  const trendData = Object.entries(rows.reduce<Record<string, number>>((counts, row) => { const day = row.created_at.slice(0, 10); counts[day] = (counts[day] ?? 0) + 1; return counts }, {})).map(([date, reports]) => ({ date, reports }))
  const colors = ['#1a7a4a', '#d88b20', '#1e3a5f', '#d04e40', '#7b8f74', '#946c45', '#557c8b', '#9b6b8e']
  return <div className="dashboard-page"><header className="dashboard-header"><a className="brand" href="/"><span className="brand-mark"><Sparkles size={19} /></span><span>Swachh <b>Nagar</b></span></a><nav className="dashboard-nav"><a href="/officer/dashboard">Dashboard</a><a href="/officer/complaints">Complaints</a><a className="text-link" href="/">Home <ArrowRight size={16} /></a></nav></header><main className="dashboard-main"><div className="dashboard-heading"><div><p className="eyebrow"><span /> Municipal intelligence</p><h1>What the city is telling us.</h1><p>Charts are generated only from real complaint records.</p></div></div>{loading && <p className="state-message">Loading analytics...</p>}{error && <p className="form-message error-message">{error}</p>}{!loading && !error && rows.length === 0 && <div className="empty-state"><CheckCircle2 size={26} /><h2>No data available yet</h2><p>Analytics will appear after citizens submit complaints.</p></div>}{!loading && !error && rows.length > 0 && <div className="analytics-grid"><section className="chart-panel chart-wide"><h2>Complaints over time</h2><ResponsiveContainer width="100%" height={270}><BarChart data={trendData}><CartesianGrid strokeDasharray="3 3" stroke="#e1e8df" /><XAxis dataKey="date" tick={{ fontSize: 10 }} /><YAxis allowDecimals={false} tick={{ fontSize: 10 }} /><Tooltip /><Bar dataKey="reports" fill="#1a7a4a" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></section><section className="chart-panel"><h2>By category</h2><ResponsiveContainer width="100%" height={270}><PieChart><Pie data={categoryData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={90} label>{categoryData.map((entry, index) => <Cell key={entry.name} fill={colors[index % colors.length]} />)}</Pie><Tooltip /></PieChart></ResponsiveContainer></section><section className="chart-panel"><h2>By status</h2><ResponsiveContainer width="100%" height={270}><PieChart><Pie data={statusData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={90} label>{statusData.map((entry, index) => <Cell key={entry.name} fill={colors[index % colors.length]} />)}</Pie><Tooltip /></PieChart></ResponsiveContainer></section></div>}</main></div>
}

function CitizenMapPage() {
  const [complaints, setComplaints] = useState<MapComplaint[]>([])
  const [hasComplaintsWithoutCoordinates, setHasComplaintsWithoutCoordinates] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  useEffect(() => {
    if (!supabase) { setError('Supabase is not configured.'); setLoading(false); return }
    const client = supabase
    let active = true
    async function load() {
      const { data: sessionData } = await client.auth.getSession()
      if (!sessionData.session) { if (active) { setError('Please log in to view permitted complaint locations.'); setLoading(false) }; return }
      const { data, error: queryError } = await client.from('complaints').select('id, complaint_number, category, description, severity, status, latitude, longitude, created_at').eq('citizen_id', sessionData.session.user.id)
      if (!active) return
      if (queryError) setError(queryError.message)
      else { const normalized = normalizeMapComplaints(data ?? []); setComplaints(normalized); setHasComplaintsWithoutCoordinates((data?.length ?? 0) > normalized.length) }
      setLoading(false)
    }
    void load()
    const channel = client.channel('citizen-complaint-map').on('postgres_changes', { event: '*', schema: 'public', table: 'complaints' }, () => { void load() }).subscribe()
    return () => { active = false; void client.removeChannel(channel) }
  }, [])
  return <MapPageShell title="Your community map." eyebrow="Citizen map" description="Permitted garbage complaint locations from your account." backHref="/citizen/report" backLabel="Report an issue"><MapPageState loading={loading} error={error} empty={!complaints.length} emptyText={hasComplaintsWithoutCoordinates ? 'Your complaints have no valid coordinates.' : 'No mapped complaints yet.'} /><GarbageMap complaints={complaints} viewBasePath="/citizen/complaints" /></MapPageShell>
}

function OfficerMapPage() {
  const [complaints, setComplaints] = useState<MapComplaint[]>([])
  const [status, setStatus] = useState('all')
  const [severity, setSeverity] = useState('all')
  const [category, setCategory] = useState('all')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const load = useCallback(async () => {
    if (!supabase) { setError('Supabase is not configured.'); setLoading(false); return }
    const client = supabase
    const { data, error: queryError } = await client.from('complaints').select('id, complaint_number, category, description, severity, status, latitude, longitude, created_at')
    if (queryError) setError(queryError.message)
    else setComplaints(normalizeMapComplaints(data ?? []))
    setLoading(false)
  }, [])
  useEffect(() => {
    void load()
    const client = supabase
    if (!client) return
    const channel = client.channel('officer-complaint-map').on('postgres_changes', { event: '*', schema: 'public', table: 'complaints' }, () => { void load() }).subscribe()
    return () => { void client.removeChannel(channel) }
  }, [load])
  const filtered = complaints.filter((complaint) => (status === 'all' || complaint.status === status) && (severity === 'all' || complaint.severity === severity) && (category === 'all' || complaint.category === category))
  const categories = Array.from(new Set(complaints.map((complaint) => complaint.category))).sort()
  return <MapPageShell title="See the work." eyebrow="Municipal map" description="Live complaint locations from authorized Supabase records." backHref="/officer/dashboard" backLabel="Dashboard"><div className="map-filters"><select value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Filter map by status"><option value="all">All statuses</option>{['reported', 'under_verification', 'verified', 'assigned', 'in_progress', 'completed', 'resolved', 'rejected'].map((value) => <option value={value} key={value}>{value.replaceAll('_', ' ')}</option>)}</select><select value={severity} onChange={(event) => setSeverity(event.target.value)} aria-label="Filter map by severity"><option value="all">All severity</option>{severityOptions.map((value) => <option value={value} key={value}>{value}</option>)}</select><select value={category} onChange={(event) => setCategory(event.target.value)} aria-label="Filter map by category"><option value="all">All categories</option>{categories.map((value) => <option value={value} key={value}>{value}</option>)}</select></div><MapPageState loading={loading} error={error} empty={!loading && !error && !filtered.length} emptyText={complaints.length ? 'No complaints match your filters.' : 'No mapped complaints yet.'} /><GarbageMap complaints={filtered} viewBasePath="/officer/complaints" /></MapPageShell>
}

function WorkerMapPage() {
  const [complaints, setComplaints] = useState<MapComplaint[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    const client = supabase
    async function load() {
      try {
        const tasks = await loadWorkerTasks()
        if (active) setComplaints(normalizeMapComplaints(tasks.map((task) => ({ ...task.complaint, created_at: task.assigned_at, viewId: task.id }))))
      } catch (reason) { setError(reason instanceof Error ? reason.message : 'Assigned map data could not be loaded.') }
      if (active) setLoading(false)
    }
    void load()
    const complaintChannel = client?.channel('worker-complaint-map').on('postgres_changes', { event: '*', schema: 'public', table: 'complaints' }, () => { void load() }).subscribe()
    const assignmentChannel = client?.channel('worker-assignment-map').on('postgres_changes', { event: '*', schema: 'public', table: 'worker_assignments' }, () => { void load() }).subscribe()
    return () => { active = false; if (client && complaintChannel) void client.removeChannel(complaintChannel); if (client && assignmentChannel) void client.removeChannel(assignmentChannel) }
  }, [])
  return <MapPageShell title="Your route map." eyebrow="Worker map" description="Only complaints assigned to your worker account are shown." backHref="/worker/tasks" backLabel="View tasks"><MapPageState loading={loading} error={error} empty={!loading && !error && !complaints.length} emptyText="No assigned complaints with valid coordinates." /><GarbageMap complaints={complaints} viewBasePath="/worker/tasks" /></MapPageShell>
}

function MapPageShell({ title, eyebrow, description, backHref, backLabel, children }: { title: string; eyebrow: string; description: string; backHref: string; backLabel: string; children: ReactNode }) {
  return <div className="dashboard-page"><header className="dashboard-header"><a className="brand" href="/"><span className="brand-mark"><Sparkles size={19} /></span><span>Swachh <b>Nagar</b></span></a><a className="text-link" href={backHref}>{backLabel} <ArrowRight size={16} /></a></header><main className="dashboard-main"><div className="dashboard-heading"><div><p className="eyebrow"><span /> {eyebrow}</p><h1>{title}</h1><p>{description}</p></div></div>{children}</main></div>
}

function MapPageState({ loading, error, empty, emptyText }: { loading: boolean; error: string; empty: boolean; emptyText: string }) {
  return <>{loading && <p className="state-message">Loading complaint locations...</p>}{error && <p className="form-message error-message">{error}</p>}{!loading && !error && empty && <div className="empty-state map-empty-message"><MapPin size={26} /><h2>{emptyText}</h2><p>Reports with valid coordinates will appear here.</p></div>}</>
}

function WorkerDashboardPage() {
  const [taskCount, setTaskCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    async function loadTasks() {
      if (!supabase) { setError('Supabase is not configured.'); setLoading(false); return }
      const { data: sessionData } = await supabase.auth.getSession()
      if (!sessionData.session) { setError('Please log in with a worker account.'); setLoading(false); return }
      const { data: worker, error: workerError } = await supabase.from('workers').select('id').eq('user_id', sessionData.session.user.id).maybeSingle()
      if (workerError || !worker) { setError(workerError?.message ?? 'No worker record is linked to this account.'); setLoading(false); return }
      const { count, error: assignmentError } = await supabase.from('worker_assignments').select('id', { count: 'exact', head: true }).eq('worker_id', worker.id).is('completed_at', null)
      if (assignmentError) setError(assignmentError.message)
      else setTaskCount(count ?? 0)
      setLoading(false)
    }
    loadTasks()
  }, [])

  return <div className="dashboard-page"><header className="dashboard-header"><a className="brand" href="/"><span className="brand-mark"><Sparkles size={19} /></span><span>Swachh <b>Nagar</b></span></a><a className="text-link" href="/">Home <ArrowRight size={16} /></a></header><main className="dashboard-main"><div className="dashboard-heading"><div><p className="eyebrow"><span /> Worker workspace</p><h1>Your next clean-up.</h1><p>Assigned sanitation tasks from your municipal team.</p></div><a className="button button-small" href="/worker/tasks">View tasks <ArrowRight size={16} /></a></div>{loading && <p className="state-message">Loading assigned tasks...</p>}{error && <p className="form-message error-message">{error}</p>}{!loading && !error && <div className="stats-grid"><div className="dashboard-stat"><span>Active assigned tasks</span><strong>{taskCount}</strong></div></div>}</main></div>
}

type WorkerTask = { id: string; complaint_id: string; assigned_at: string; completed_at: string | null; complaint: { id: string; complaint_number: string; category: string; severity: string; status: string; locality: string | null; description: string; latitude: number; longitude: number } }

async function loadWorkerTasks() {
  if (!supabase) throw new Error('Supabase is not configured.')
  const client = supabase
  const { data: sessionData } = await client.auth.getSession()
  if (!sessionData.session) throw new Error('Please log in with a worker account.')
  const { data: worker, error: workerError } = await client.from('workers').select('id').eq('user_id', sessionData.session.user.id).maybeSingle()
  if (workerError || !worker) throw new Error(workerError?.message ?? 'No worker record is linked to this account.')
  const { data: assignments, error: assignmentError } = await client.from('worker_assignments').select('id, complaint_id, assigned_at, completed_at').eq('worker_id', worker.id).order('assigned_at', { ascending: false })
  if (assignmentError) throw assignmentError
  const complaintIds = (assignments ?? []).map((assignment) => assignment.complaint_id)
  if (!complaintIds.length) return []
  const { data: complaints, error: complaintsError } = await client.from('complaints').select('id, complaint_number, category, severity, status, locality, description, latitude, longitude').in('id', complaintIds)
  if (complaintsError) throw complaintsError
  const complaintMap = new Map((complaints ?? []).map((complaint) => [complaint.id, complaint]))
  return (assignments ?? []).flatMap((assignment) => { const complaint = complaintMap.get(assignment.complaint_id); return complaint ? [{ ...assignment, complaint }] : [] }) as WorkerTask[]
}

function WorkerTasksPage() {
  const [tasks, setTasks] = useState<WorkerTask[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  useEffect(() => { loadWorkerTasks().then(setTasks).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : 'Tasks could not be loaded.')).finally(() => setLoading(false)) }, [])
  return <div className="dashboard-page"><header className="dashboard-header"><a className="brand" href="/"><span className="brand-mark"><Sparkles size={19} /></span><span>Swachh <b>Nagar</b></span></a><nav className="dashboard-nav"><a href="/worker/dashboard">Dashboard</a><a className="text-link" href="/">Home <ArrowRight size={16} /></a></nav></header><main className="dashboard-main"><div className="dashboard-heading"><div><p className="eyebrow"><span /> Assigned work</p><h1>Your task list.</h1><p>Reports assigned to your sanitation route.</p></div></div>{loading && <p className="state-message">Loading tasks...</p>}{error && <p className="form-message error-message">{error}</p>}{!loading && !error && tasks.length === 0 && <div className="empty-state"><CheckCircle2 size={26} /><h2>No assigned tasks</h2><p>Your municipal team has not assigned any work yet.</p></div>}{!loading && !error && tasks.length > 0 && <div className="complaints-list officer-list">{tasks.map((task) => <a className="complaint-row" href={`/worker/tasks/${task.id}`} key={task.id}><div><span className="complaint-number">{task.complaint.complaint_number}</span><h2>{task.complaint.category}</h2><p>{task.complaint.locality || 'Location provided'} · Assigned {new Date(task.assigned_at).toLocaleDateString()}</p></div><div className="complaint-meta"><span className={`status-badge status-${task.complaint.status}`}>{task.complaint.status.replaceAll('_', ' ')}</span><span className={`severity-${task.complaint.severity}`}>{task.complaint.severity}</span></div></a>)}</div>}</main></div>
}

function WorkerTaskDetailPage({ taskId }: { taskId: string }) {
  const [task, setTask] = useState<WorkerTask | null>(null)
  const [beforeImages, setBeforeImages] = useState<string[]>([])
  const [afterImages, setAfterImages] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [afterFile, setAfterFile] = useState<File | null>(null)
  const [location, setLocation] = useState<{ latitude: number; longitude: number } | null>(null)
  const [saving, setSaving] = useState(false)
  useEffect(() => { loadWorkerTasks().then(async (tasks) => { const current = tasks.find((item) => item.id === taskId); if (!current) { setError('Task not found or not assigned to this worker.'); return } setTask(current); const [before, after] = await Promise.all([loadEvidenceUrls(current.complaint.id, 'before'), loadEvidenceUrls(current.complaint.id, 'after')]); setBeforeImages(before.urls); setAfterImages(after.urls); if (before.message || after.message) setError([before.message, after.message].filter(Boolean).join(' ')) }).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : 'Task could not be loaded.')).finally(() => setLoading(false)) }, [taskId])

  async function startTask() {
    if (!supabase || !task) return
    setSaving(true); setError(''); setMessage('')
    const { error: updateError } = await supabase.from('complaints').update({ status: 'in_progress' }).eq('id', task.complaint.id)
    if (updateError) setError(updateError.message)
    else { setMessage('Task marked as in progress.'); setTask({ ...task, complaint: { ...task.complaint, status: 'in_progress' } }) }
    setSaving(false)
  }

  function captureCompletionLocation() {
    setError('')
    if (!navigator.geolocation) { setError('Location is unavailable. GPS is required for completion evidence.'); return }
    navigator.geolocation.getCurrentPosition((position) => setLocation({ latitude: position.coords.latitude, longitude: position.coords.longitude }), () => setError('Location permission is required to complete this task.'), { enableHighAccuracy: true, timeout: 10000 })
  }

  async function completeTask() {
    if (!supabase || !task) return
    if (!afterFile || !['image/jpeg', 'image/png', 'image/webp'].includes(afterFile.type) || afterFile.size > 10 * 1024 * 1024) { setError('Add a JPG, PNG, or WEBP after-cleaning image smaller than 10 MB.'); return }
    if (!location) { setError('Capture your GPS location before completing the task.'); return }
    setSaving(true); setError(''); setMessage('')
    const { data: sessionData, error: sessionError } = await supabase.auth.getSession()
    if (sessionError || !sessionData.session) { setError('Your session has expired. Please log in again.'); setSaving(false); return }
    const path = `${sessionData.session.user.id}/${task.complaint.id}/after-${crypto.randomUUID()}-${afterFile.name}`
    const { error: uploadError } = await supabase.storage.from('complaint-images').upload(path, afterFile, { contentType: afterFile.type, upsert: false })
    if (uploadError) { setError(uploadError.message); setSaving(false); return }
    const { error: imageError } = await supabase.from('complaint_images').insert({ complaint_id: task.complaint.id, uploaded_by: sessionData.session.user.id, image_type: 'after', storage_path: path, latitude: location.latitude, longitude: location.longitude, captured_at: new Date().toISOString() })
    if (imageError) { setError(imageError.message); setSaving(false); return }
    const { error: complaintError } = await supabase.from('complaints').update({ status: 'completed', completed_at: new Date().toISOString() }).eq('id', task.complaint.id)
    if (complaintError) { setError(complaintError.message); setSaving(false); return }
    const { error: assignmentError } = await supabase.from('worker_assignments').update({ completed_at: new Date().toISOString() }).eq('id', task.id)
    if (assignmentError) { setError(assignmentError.message); setSaving(false); return }
    const afterEvidence = await loadEvidenceUrls(task.complaint.id, 'after')
    setAfterImages(afterEvidence.urls)
    if (afterEvidence.message) setError(afterEvidence.message)
    setMessage('Task completed and evidence submitted for officer review.')
    setTask({ ...task, completed_at: new Date().toISOString(), complaint: { ...task.complaint, status: 'completed' } })
    setSaving(false)
  }

  return <div className="dashboard-page"><header className="dashboard-header"><a className="brand" href="/"><span className="brand-mark"><Sparkles size={19} /></span><span>Swachh <b>Nagar</b></span></a><a className="text-link" href="/worker/tasks">Back to tasks <ArrowRight size={16} /></a></header><main className="complaints-main">{loading && <p className="state-message">Loading task...</p>}{error && <p className="form-message error-message">{error}</p>}{task && <><div className="detail-heading"><p className="eyebrow"><span /> {task.complaint.complaint_number}</p><h1>{task.complaint.category}</h1><span className={`status-badge status-${task.complaint.status}`}>{task.complaint.status.replaceAll('_', ' ')}</span></div><div className="detail-grid"><section className="detail-panel"><h2>Task details</h2><p>{task.complaint.description}</p><dl><div><dt>Severity</dt><dd className={`severity-${task.complaint.severity}`}>{task.complaint.severity}</dd></div><div><dt>Location</dt><dd>{task.complaint.locality || 'Location provided'}</dd></div><div><dt>Coordinates</dt><dd>{task.complaint.latitude}, {task.complaint.longitude}</dd></div><div><dt>Assigned</dt><dd>{new Date(task.assigned_at).toLocaleString()}</dd></div></dl></section><section className="detail-panel"><h2>Cleanup evidence</h2><div className="evidence-columns"><div><h3>Before cleaning</h3>{beforeImages.length ? <div className="evidence-grid">{beforeImages.map((image) => <img src={image} alt="Before cleaning evidence" key={image} />)}</div> : <p className="state-message">Before-cleaning image not uploaded yet.</p>}</div><div><h3>After cleaning</h3>{afterImages.length ? <div className="evidence-grid">{afterImages.map((image) => <img src={image} alt="After cleaning evidence" key={image} />)}</div> : <p className="state-message">After-cleaning image not uploaded yet.</p>}</div></div></section><section className="detail-panel"><h2>Worker actions</h2><a className="button report-submit" href={`https://www.google.com/maps/dir/?api=1&destination=${task.complaint.latitude},${task.complaint.longitude}`} target="_blank" rel="noreferrer">Navigate to location <ArrowRight size={17} /></a>{task.complaint.status === 'assigned' && <button className="button report-submit" type="button" disabled={saving} onClick={startTask}>Start task <ArrowRight size={17} /></button>}{['in_progress', 'completed'].includes(task.complaint.status) && <><label className="worker-upload"><strong>After-cleaning evidence</strong><input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setAfterFile(event.target.files?.[0] ?? null)} /><small>{afterFile ? afterFile.name : 'JPG, PNG, or WEBP · max 10 MB'}</small></label><button className="location-button" type="button" onClick={captureCompletionLocation}><LocateFixed size={17} /> {location ? `${location.latitude.toFixed(5)}, ${location.longitude.toFixed(5)}` : 'Capture completion GPS'}</button>{task.complaint.status === 'in_progress' && <button className="button report-submit" type="button" disabled={saving} onClick={completeTask}>Complete task <ArrowRight size={17} /></button>}</>}</section></div>{error && <p className="form-message error-message">{error}</p>}{message && <p className="form-message success-message">{message}</p>}</>}</main></div>
}

type NotificationRecord = { id: string; title: string; message: string; notification_type: string; is_read: boolean; created_at: string; complaint_id: string | null }

function NotificationsPage() {
  const [notifications, setNotifications] = useState<NotificationRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!supabase) { setError('Supabase is not configured.'); setLoading(false); return }
    const client = supabase
    let active = true
    async function loadNotifications() {
      const { data: sessionData } = await client.auth.getSession()
      if (!sessionData.session) { if (active) { setError('Please log in to view notifications.'); setLoading(false) }; return }
      const { data, error: queryError } = await client.from('notifications').select('id, title, message, notification_type, is_read, created_at, complaint_id').eq('user_id', sessionData.session.user.id).order('created_at', { ascending: false })
      if (!active) return
      if (queryError) setError(queryError.message)
      else setNotifications(data ?? [])
      setLoading(false)
    }
    void loadNotifications()
    const channel = client.channel('swachh-nagar-notifications').on('postgres_changes', { event: '*', schema: 'public', table: 'notifications' }, () => { void loadNotifications() }).subscribe()
    return () => { active = false; void client.removeChannel(channel) }
  }, [])

  async function markRead(notification: NotificationRecord) {
    if (!supabase || notification.is_read) return
    const { error: updateError } = await supabase.from('notifications').update({ is_read: true }).eq('id', notification.id)
    if (updateError) setError(updateError.message)
    else setNotifications((current) => current.map((item) => item.id === notification.id ? { ...item, is_read: true } : item))
  }

  const unreadCount = notifications.filter((notification) => !notification.is_read).length
  return <div className="dashboard-page"><header className="dashboard-header"><a className="brand" href="/"><span className="brand-mark"><Sparkles size={19} /></span><span>Swachh <b>Nagar</b></span></a><a className="text-link" href="/">Home <ArrowRight size={16} /></a></header><main className="complaints-main"><div className="report-heading"><p className="eyebrow"><span /> Notifications</p><h1>Stay in the loop.</h1><p>{unreadCount ? `${unreadCount} unread update${unreadCount === 1 ? '' : 's'}.` : 'You are all caught up.'}</p></div>{loading && <p className="state-message">Loading notifications...</p>}{error && <p className="form-message error-message">{error}</p>}{!loading && !error && notifications.length === 0 && <div className="empty-state"><CheckCircle2 size={26} /><h2>No notifications yet</h2><p>Updates about your Swachh Nagar activity will appear here.</p></div>}{!loading && !error && notifications.length > 0 && <div className="notification-list">{notifications.map((notification) => <button className={notification.is_read ? 'notification-item' : 'notification-item unread'} type="button" key={notification.id} onClick={() => void markRead(notification)}><span className="notification-dot" /><span><strong>{notification.title}</strong><small>{notification.message}</small><time>{new Date(notification.created_at).toLocaleString()}</time></span></button>)}</div>}</main></div>
}

function AuthPage({ mode }: { mode: 'login' | 'register' }) {
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [emailForResend, setEmailForResend] = useState('')
  const isRegister = mode === 'register'

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setMessage('')
    if (!isSupabaseConfigured || !supabase) {
      setError('Connect Supabase first by adding VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env.')
      return
    }
    const form = new FormData(event.currentTarget)
    const email = String(form.get('email') ?? '')
    const password = String(form.get('password') ?? '')
    setEmailForResend(email)
    setLoading(true)
    const result = isRegister
      ? await supabase.auth.signUp({ email, password, options: { data: { full_name: String(form.get('full_name') ?? '') } } })
      : await supabase.auth.signInWithPassword({ email, password })
    setLoading(false)
    if (result.error) {
      setError(result.error.message)
      if (result.error.message.toLowerCase().includes('email not confirmed')) setMessage('Confirm your email address before signing in. Check your inbox or resend the confirmation below.')
    }
    else if (isRegister) setMessage('Account created. Check your email if confirmation is enabled, then log in.')
    else {
      const currentProfile = await loadCurrentProfile(result.data.session)
      window.location.href = roleHome(currentProfile?.role)
    }
  }

  async function resendConfirmation() {
    if (!supabase || !emailForResend) return
    setError('')
    setMessage('')
    const { error: resendError } = await supabase.auth.resend({ type: 'signup', email: emailForResend })
    if (resendError) setError(resendError.message)
    else setMessage('A new confirmation email has been sent. Check your inbox and spam folder.')
  }

  return <div className="auth-page"><a className="brand auth-brand" href="/"><span className="brand-mark"><Sparkles size={19} /></span><span>Swachh <b>Nagar</b></span></a><div className="auth-panel"><p className="eyebrow"><span /> Welcome to Swachh Nagar</p><h1>{isRegister ? 'Join your city.' : 'Welcome back.'}</h1><p className="auth-copy">{isRegister ? 'Create a citizen account to report and follow local cleanliness issues.' : 'Sign in to report issues and follow progress in your neighbourhood.'}</p><form onSubmit={handleSubmit}>{isRegister && <label>Full name<input name="full_name" required minLength={2} autoComplete="name" /></label>}<label>Email<input name="email" type="email" required autoComplete="email" /></label><label>Password<input name="password" type="password" required minLength={6} autoComplete={isRegister ? 'new-password' : 'current-password'} /></label><button className="button auth-submit" type="submit" disabled={loading}>{loading ? 'Please wait...' : isRegister ? 'Create citizen account' : 'Sign in'} <ArrowRight size={17} /></button></form>{error && <p className="form-message error-message">{error}</p>}{message && <p className="form-message success-message">{message}</p>}{!isRegister && emailForResend && error?.toLowerCase().includes('email not confirmed') && <button className="resend-button" type="button" onClick={resendConfirmation}>Resend confirmation email</button>}<p className="auth-switch">{isRegister ? 'Already have an account?' : 'New to Swachh Nagar?'} <a href={isRegister ? '/login' : '/register'}>{isRegister ? 'Log in' : 'Create an account'}</a></p></div></div>
}

export default App
