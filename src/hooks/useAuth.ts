import { useState, useEffect, useCallback } from 'react'

const SESSION_KEY = 'shulehub_secretary_session'
const API_URL = import.meta.env.VITE_SUPABASE_URL
const API_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

type Staff = {
  id: string; school_id: string; branch_id: string; role: string
  login_number: number | string; username?: string | null; display_name: string
  school?: { name?: string; status?: string; trial_ends_at?: string; logo_path?: string }
  branch?: { name?: string }
}
type AuthResult = { staff: Staff; token?: string }

async function staffAuth(action: string, payload: Record<string, unknown> = {}, token?: string): Promise<AuthResult> {
  if (!API_URL || !API_KEY) throw new Error('Mipangilio ya Supabase haijakamilika.')
  const headers: Record<string, string> = { 'Content-Type': 'application/json', apikey: API_KEY, Authorization: `Bearer ${API_KEY}` }
  if (token) headers['x-staff-token'] = token
  const res = await fetch(`${API_URL}/functions/v1/staff-auth`, {
    method: 'POST', headers, body: JSON.stringify({ action, portal_role: 'secretary', ...payload }), cache: 'no-store',
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok || data?.error) {
    const err: any = new Error(data?.error || 'Imeshindikana kuthibitisha akaunti.')
    err.status = res.status; err.data = data; throw err
  }
  return data as AuthResult
}

function readSession(): { token: string; staff: Staff } | null {
  try {
    const v = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null')
    return v?.token && v?.staff ? v : null
  } catch { return null }
}
function hasValidSchoolAccess(staff?: Staff | null) {
  if (!staff?.school) return false
  if (staff.school.status === 'active') return true
  if (staff.school.status !== 'trial') return false
  return !staff.school.trial_ends_at || new Date(staff.school.trial_ends_at).getTime() > Date.now()
}

export function useAuth() {
  const [isLoggedIn, setIsLoggedIn] = useState(false)
  const [hasActiveSubscription, setHasActiveSubscription] = useState(false)
  const [staff, setStaff] = useState<Staff | null>(null)
  const [sessionToken, setSessionToken] = useState('')
  const [loading, setLoading] = useState(true)

  const endSession = useCallback(async () => {
    const current = readSession()
    try { if (current?.token) await staffAuth('logout', {}, current.token) } catch {}
    finally {
      localStorage.removeItem(SESSION_KEY)
      setStaff(null); setSessionToken(''); setIsLoggedIn(false); setHasActiveSubscription(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    ;(async () => {
      const current = readSession()
      if (!current) { if (active) setLoading(false); return }
      try {
        const verified = await staffAuth('session', {}, current.token)
        if (!verified.staff || verified.staff.role !== 'secretary') throw new Error('Akaunti hii si ya Secretary.')
        localStorage.setItem(SESSION_KEY, JSON.stringify({ token: current.token, staff: verified.staff }))
        if (active) {
          setStaff(verified.staff); setSessionToken(current.token); setIsLoggedIn(true)
          setHasActiveSubscription(hasValidSchoolAccess(verified.staff))
        }
      } catch {
        localStorage.removeItem(SESSION_KEY)
        if (active) { setStaff(null); setSessionToken(''); setIsLoggedIn(false); setHasActiveSubscription(false) }
      } finally { if (active) setLoading(false) }
    })()
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!isLoggedIn) return
    const verify = async () => {
      const current = readSession()
      if (!current) { setIsLoggedIn(false); return }
      try {
        const r = await staffAuth('session', {}, current.token)
        setStaff(r.staff); setSessionToken(current.token); setHasActiveSubscription(hasValidSchoolAccess(r.staff))
      } catch {
        localStorage.removeItem(SESSION_KEY); setIsLoggedIn(false); setStaff(null)
      }
    }
    const iv = window.setInterval(() => { if (document.visibilityState === 'visible') void verify() }, 30000)
    const onVis = () => { if (document.visibilityState === 'visible') void verify() }
    document.addEventListener('visibilitychange', onVis)
    return () => { window.clearInterval(iv); document.removeEventListener('visibilitychange', onVis) }
  }, [isLoggedIn])

  const signIn = async (loginNumber: string, password: string) => {
    const result = await staffAuth('login', { login_number: loginNumber.trim(), password })
    if (!result?.token || !result?.staff) throw new Error('Seva haikuanzisha kikao salama.')
    if (result.staff.role !== 'secretary') throw new Error('Akaunti hii si ya Secretary.')
    localStorage.setItem(SESSION_KEY, JSON.stringify({ token: result.token, staff: result.staff }))
    setStaff(result.staff); setSessionToken(result.token); setIsLoggedIn(true)
    setHasActiveSubscription(hasValidSchoolAccess(result.staff))
  }

  const signInByPassword = async (password: string) => {
    const data = await staffAuth('login_by_password', { password })
    if (!data?.token || !data?.staff) throw new Error('Seva haikuanzisha kikao salama.')
    localStorage.setItem(SESSION_KEY, JSON.stringify({ token: data.token, staff: data.staff }))
    setStaff(data.staff); setSessionToken(data.token); setIsLoggedIn(true)
    setHasActiveSubscription(hasValidSchoolAccess(data.staff))
    return data
  }

  return { isLoggedIn, hasActiveSubscription, staff, token: sessionToken, loading, signIn, signInByPassword, signOut: endSession }
}
