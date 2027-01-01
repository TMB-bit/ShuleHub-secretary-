import { useState } from 'react'
import { useAuth } from '../hooks/useAuth'

export default function Login() {
  const [password, setPassword] = useState('')
  const [loginNumber, setLoginNumber] = useState('')
  const [needLogin, setNeedLogin] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const { signIn, signInByPassword } = useAuth()

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null); setLoading(true)
    try {
      if (needLogin) await signIn(loginNumber, password)
      else await signInByPassword(password)
      window.location.href = '/dashboard'
    } catch (err: any) {
      if (err?.status === 409 || err?.data?.need_login_number) setNeedLogin(true)
      else setError(err.message || 'Imeshindikana kuingia')
    } finally { setLoading(false) }
  }

  return (
    <main className="min-h-screen relative overflow-hidden bg-[#071426] text-white flex items-center justify-center p-5">
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute -left-40 -top-40 h-[34rem] w-[34rem] rounded-full bg-blue-600/20 blur-[120px]" />
        <div className="absolute -bottom-56 right-[-8rem] h-[38rem] w-[38rem] rounded-full bg-cyan-500/10 blur-[130px]" />
      </div>

      <div className="relative w-full max-w-sm">
        <div className="flex flex-col items-center mb-8">
          <img src="/shulehub-logo.png" alt="ShuleHub" className="h-36 w-auto object-contain" />
          <p className="mt-1 text-sm text-slate-400">Secretary Portal</p>
        </div>

        <form onSubmit={submit} className="rounded-2xl border border-white/10 bg-white/[0.04] backdrop-blur p-6 space-y-4 shadow-2xl shadow-black/30">
          {needLogin && (
            <div>
              <label className="block text-sm mb-1 text-slate-300">Namba ya mtumishi</label>
              <input value={loginNumber} onChange={e => setLoginNumber(e.target.value.replace(/[^0-9]/g, ''))}
                inputMode="numeric" required placeholder="100011"
                className="w-full rounded-xl bg-slate-900/80 border border-white/10 px-4 py-3 outline-none focus:border-cyan-400 focus:ring-4 focus:ring-cyan-400/10" />
            </div>
          )}
          <div>
            <label className="block text-sm mb-1 text-slate-300">Password</label>
            <input type="password" value={password} onChange={e => setPassword(e.target.value)}
              required autoFocus placeholder="••••••••"
              className="w-full rounded-xl bg-slate-900/80 border border-white/10 px-4 py-3 outline-none focus:border-cyan-400 focus:ring-4 focus:ring-cyan-400/10" />
          </div>
          {error && <p className="text-sm text-rose-400">{error}</p>}
          <button type="submit" disabled={loading || !password}
            className="w-full rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 hover:from-blue-500 hover:to-cyan-400 disabled:opacity-60 py-3 font-semibold text-white shadow-lg shadow-blue-900/40">
            {loading ? 'Inaingia...' : 'Ingia'}
          </button>
        </form>
        <p className="mt-6 text-center text-xs text-slate-500">Ingia kwa password yako ya secretary</p>
      </div>
    </main>
  )
}
