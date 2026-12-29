import { useState, useEffect, useCallback } from 'react'

const SESSION_KEY = 'shulehub_secretary_session'
const API_URL = import.meta.env.VITE_SUPABASE_URL
const API_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

type Staff = {
  id: string
  school_id: string
  branch_id: string
  role: string
  login_number: number | string
  username?: string | null
  display_name: string
  school?: { name?: string; status?: string; trial_ends_at?: string; logo_path?: string }
  branch?: { name?: string }
}

type AuthResult = { staff: Staff; token?: string }

async function staffAuth(action: string, payload: Record<string, unknown> = {}, token?: string): Promise<AuthResult> {
  if (!API_URL || !API_KEY) throw new Error('Mipangilio ya Supabase haijakamilika.')
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    apikey: API_KEY,
    Authorization: `Bearer ${API_KEY}`,
  }
  if (token) headers['x-staff-token'] = token
  const response = await fetch(`${API_URL}/functions/v1/staff-auth`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ action, portal_role: 'secretary', ...payload }),
    cache: 'no-store',
  })
  const result = await response.json().catch(() => ({}))
  if (!response.ok || result?.error) throw new Error(result?.error || 'Imeshindikana kuthibitisha akaunti.')
  return result as AuthResult
}

function readSession(): { token: string; staff: Staff } | null {
  try {
    const value = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null')
    if (!value?.token || !value?.staff) return null
    return value
  } catch {
    return null
  }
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
    try {
      if (current?.token) await staffAuth('logout', {}, current.token)
    } catch {
      // Remove local access even when the network is unavailable.
    } finally {
      localStorage.removeItem(SESSION_KEY)
      setStaff(null)
      setSessionToken('')
      setIsLoggedIn(false)
      setHasActiveSubscription(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    const restore = async () => {
      const current = readSession()
      if (!current) {
        if (active) setLoading(false)
        return
      }
      try {
        const verified = await staffAuth('session', {}, current.token)
        if (!verified.staff || verified.staff.role !== 'secretary') throw new Error('Akaunti hii si ya Secretary.')
        const next = { token: current.token, staff: verified.staff }
        localStorage.setItem(SESSION_KEY, JSON.stringify(next))
        if (active) {
          setStaff(verified.staff)
          setSessionToken(current.token)
          setIsLoggedIn(true)
          setHasActiveSubscription(hasValidSchoolAccess(verified.staff))
        }
      } catch {
        localStorage.removeItem(SESSION_KEY)
        if (active) {
          setStaff(null)
          setSessionToken('')
          setIsLoggedIn(false)
          setHasActiveSubscription(false)
        }
      } finally {
        if (active) setLoading(false)
      }
    }
    void restore()
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!isLoggedIn) return
    const verify = async () => {
      const current = readSession()
      if (!current) {
        setIsLoggedIn(false)
        setStaff(null)
        setSessionToken('')
        setHasActiveSubscription(false)
        return
      }
      try {
        const result = await staffAuth('session', {}, current.token)
        setStaff(result.staff)
        setSessionToken(current.token)
        setHasActiveSubscription(hasValidSchoolAccess(result.staff))
      } catch {
        localStorage.removeItem(SESSION_KEY)
        setIsLoggedIn(false)
        setStaff(null)
        setSessionToken('')
        setHasActiveSubscription(false)
      }
    }
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') void verify()
    }, 30000)
    const onVisibility = () => { if (document.visibilityState === 'visible') void verify() }
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [isLoggedIn])

  const signIn = async (loginNumber: string, password: string) => {
    const result = await staffAuth('login', {
      login_number: loginNumber.trim(),
      password,
    })
    if (!result?.token || !result?.staff) throw new Error('Seva haikuanzisha kikao salama.')
    if (result.staff.role !== 'secretary') throw new Error('Akaunti hii si ya Secretary.')
    const next = { token: result.token, staff: result.staff }
    localStorage.setItem(SESSION_KEY, JSON.stringify(next))
    setStaff(result.staff)
    setSessionToken(result.token)
    setIsLoggedIn(true)
    setHasActiveSubscription(hasValidSchoolAccess(result.staff))
  }

  const signOut = async () => { await endSession() }
  return { isLoggedIn, hasActiveSubscription, staff, token: sessionToken, loading, signIn, signOut }
}
