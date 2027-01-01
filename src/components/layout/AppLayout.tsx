import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'

type Item = { name: string; path?: string; icon?: string; children?: { name: string; path: string }[] }

const MENU: Item[] = [
  { name: 'Nyumbani', path: '/dashboard', icon: '🏠' },
  { name: 'Matukio', path: '/dashboard/events', icon: '📅' },
  { name: 'Mawasiliano', path: '/dashboard/staff-communication', icon: '💬' },
  {
    name: 'Wanafunzi', icon: '🎓',
    children: [
      { name: 'Wanafunzi wote', path: '/dashboard/students' },
      { name: 'Sajili wanafunzi', path: '/dashboard/student-registration' },
      { name: 'Masomo ya hiari', path: '/dashboard/student-registration?action=subjects' },
      { name: 'Vusha wanafunzi', path: '/dashboard/students?action=transfer' },
    ],
  },
  {
    name: 'Walimu', icon: '🧑‍🏫',
    children: [
      { name: 'Walimu wote', path: '/dashboard/teacher-assignments' },
      { name: 'Ongeza walimu', path: '/dashboard/teacher-assignments?action=add' },
      { name: 'Panga walimu kwa vidato', path: '/dashboard/teacher-assignments?action=assign' },
    ],
  },
  { name: 'Tengeneza report', path: '/dashboard/teacher-performance', icon: '📝' },
  {
    name: 'Masomo', icon: '📚',
    children: [
      { name: 'Ongeza masomo', path: '/dashboard/settings?action=subjects' },
      { name: 'Ratiba za masomo', path: '/dashboard/timetable' },
    ],
  },
  {
    name: 'Matokeo', icon: '📊',
    children: [
      { name: 'Tuma taarifa ya kupakia', path: '/dashboard/results-requests' },
      { name: 'Maendeleo ya upakiaji', path: '/dashboard/examinations' },
      { name: 'Tuma matokeo kwenye website', path: '/dashboard/results-requests?action=publish' },
    ],
  },
  { name: 'Mipangilio', path: '/dashboard/settings', icon: '⚙️' },
]

function getTitle(path: string, search = ''): string {
  if (path === '/dashboard') return 'Nyumbani'
  for (const m of MENU) {
    if (m.path && (path === m.path || path.startsWith(m.path + '/'))) return m.name
    const c = m.children?.find(item => {
      const [childPath, childQuery] = item.path.split('?')
      return childPath === path && (childQuery ? search.includes(childQuery) : !search)
    })
    if (c) return c.name
  }
  return 'Dashboard'
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { staff, signOut } = useAuth()
  const loc = useLocation()
  const nav = useNavigate()
  const [open, setOpen] = useState(false)
  const [expanded, setExpanded] = useState<string | null>(null)

  const isActive = (path: string) => {
    const [targetPath, targetQuery] = path.split('?')
    return loc.pathname === targetPath && (targetQuery ? loc.search.includes(targetQuery) : !loc.search)
  }

  const handleSignOut = async () => { await signOut(); nav('/login') }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="flex items-center justify-between px-4 py-3">
          <button onClick={() => setOpen(true)} className="lg:hidden text-2xl">☰</button>
          <h1 className="text-base font-bold text-slate-900 lg:text-lg">{getTitle(loc.pathname, loc.search)}</h1>
          <button onClick={handleSignOut} className="text-xs text-slate-500 hover:text-red-600">Toka</button>
        </div>
      </header>

      {open && <div onClick={() => setOpen(false)} className="fixed inset-0 z-40 bg-black/40 lg:hidden transition-opacity" />}

      <aside className={`fixed inset-y-0 left-0 z-50 w-72 transform bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 text-white shadow-2xl transition-transform duration-300 ease-in-out lg:translate-x-0 ${open ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="flex items-center justify-between border-b border-white/10 p-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-400 to-blue-600 text-white shadow-lg">
              <span className="text-lg font-black">S</span>
            </div>
            <div>
              <p className="text-sm font-bold">{staff?.display_name || 'Secretary'}</p>
              <p className="text-[11px] text-slate-400">{staff?.school?.name} · {staff?.branch?.name}</p>
            </div>
          </div>
          <button onClick={() => setOpen(false)} className="text-xl lg:hidden">✕</button>
        </div>

        <nav className="h-[calc(100vh-73px)] overflow-y-auto p-3 space-y-1">
          {MENU.map((item) => {
            if (item.children) {
              const isOpen = expanded === item.name
              const active = item.children.some(c => isActive(c.path))
              return (
                <div key={item.name}>
                  <button onClick={() => setExpanded(isOpen ? null : item.name)}
                    className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-200 ${active ? 'bg-gradient-to-r from-cyan-500/20 to-blue-500/10 text-cyan-200 border border-cyan-400/20' : 'text-slate-300 hover:bg-white/10 hover:text-white'}`}>
                    <span className="flex items-center gap-3"><span className="text-base">{item.icon}</span>{item.name}</span>
                    <span className={`text-xs transition-transform duration-200 ${isOpen ? 'rotate-90' : ''}`}>▸</span>
                  </button>
                  <div className={`overflow-hidden transition-all duration-300 ${isOpen ? 'max-h-96 opacity-100' : 'max-h-0 opacity-0'}`}>
                    <div className="ml-8 mt-1 space-y-1 border-l border-white/10 pl-3">
                      {item.children.map(c => (
                        <Link key={c.path} to={c.path} onClick={() => setOpen(false)}
                          className={`block rounded-lg px-3 py-2 text-xs font-medium transition-all duration-150 ${isActive(c.path) ? 'bg-cyan-500/20 text-cyan-200' : 'text-slate-400 hover:bg-white/10 hover:text-white'}`}>
                          {c.name}
                        </Link>
                      ))}
                    </div>
                  </div>
                </div>
              )
            }
            return (
              <Link key={item.path} to={item.path} onClick={() => setOpen(false)}
                className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-200 ${isActive(item.path) ? 'bg-gradient-to-r from-cyan-500/20 to-blue-500/10 text-cyan-200 border border-cyan-400/20' : 'text-slate-300 hover:bg-white/10 hover:text-white'}`}>
                <span className="text-base">{item.icon}</span><span>{item.name}</span>
              </Link>
            )
          })}
        </nav>
      </aside>

      <main className="lg:ml-72">{children}</main>
    </div>
  )
}
