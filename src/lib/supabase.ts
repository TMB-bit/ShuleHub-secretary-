import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY || import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
const SESSION_KEY = 'shulehub_secretary_session'

function readStaffToken() {
  try {
    const saved = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null')
    return typeof saved?.token === 'string' ? saved.token : ''
  } catch {
    return ''
  }
}

const tenantFetch: typeof fetch = async (input, init) => {
  const request = input instanceof Request ? input : new Request(input, init)
  const target = new URL(request.url)
  const projectOrigin = supabaseUrl ? new URL(supabaseUrl).origin : ''
  const token = typeof window !== 'undefined' ? readStaffToken() : ''

  if (target.origin === projectOrigin && target.pathname.startsWith('/rest/v1/')) {
    if (!token) {
      return new Response(JSON.stringify({
        message: 'Kikao cha Secretary hakipo. Ingia tena kabla ya kufikia taarifa za shule.',
        code: 'SHULEHUB_STAFF_SESSION_REQUIRED',
      }), { status: 401, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })
    }
    const headers = new Headers({
      apikey: supabaseKey,
      'x-staff-token': token,
      'x-rest-path': target.pathname + target.search,
      'Cache-Control': 'no-store',
    })
    for (const name of ['accept', 'content-type', 'prefer', 'range']) {
      const value = request.headers.get(name)
      if (value) headers.set(name, value)
    }
    const body = ['GET', 'HEAD'].includes(request.method) ? undefined : await request.arrayBuffer()
    return fetch(`${supabaseUrl}/functions/v1/staff-data`, {
      method: request.method,
      headers,
      ...(body ? { body } : {}),
      signal: request.signal,
      cache: 'no-store',
    })
  }

  if (token && target.origin === projectOrigin && target.pathname.startsWith('/functions/v1/')) {
    const headers = new Headers(request.headers)
    headers.set('x-staff-token', token)
    return fetch(new Request(request, { headers }))
  }
  return fetch(request)
}

if (!supabaseUrl || !supabaseKey) {
  throw new Error('ShuleHub Secretary: VITE_SUPABASE_URL na VITE_SUPABASE_PUBLISHABLE_KEY hazipo.')
}

export const supabase = createClient(supabaseUrl, supabaseKey, {
  global: { fetch: tenantFetch },
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
})


/** Resolve the active school's logo from its public storage object path. */
export function schoolLogoUrl(path?: string | null): string {
  if (!path) return '/shulehub-logo.png'
  const value = String(path).trim()
  if (/^https?:\/\//i.test(value)) return value
  const objectPath = value.replace(/^\/+/, '').replace(/^school-logos\//i, '')
  return supabase.storage.from('school-logos').getPublicUrl(objectPath).data.publicUrl
}
