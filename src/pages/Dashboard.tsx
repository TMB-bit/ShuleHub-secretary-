import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import AppLayout from '../components/layout/AppLayout'
import { supabase } from '../lib/supabase'

type StaffContext = {
  school_id: string
  branch_id: string
  display_name: string
  school?: { name?: string; status?: string }
  branch?: { name?: string }
}

type Stats = { students: number; teachers: number; classes: number; exams: number; attendance: number; results: number }
const emptyStats: Stats = { students: 0, teachers: 0, classes: 0, exams: 0, attendance: 0, results: 0 }

const LEVELS: Record<string, {
  name: string
  gradient: string
  soft: string
  chip: string
  ring: string
  iconBg: string
  accentText: string
  border: string
}> = {
  primary: {
    name: 'Primary',
    gradient: 'from-sky-600 via-blue-600 to-indigo-600',
    soft: 'bg-sky-50',
    chip: 'bg-sky-100 text-sky-800',
    ring: 'hover:ring-sky-200',
    iconBg: 'bg-sky-100 text-sky-700',
    accentText: 'text-sky-700',
    border: 'border-sky-200',
  },
  secondary: {
    name: 'Secondary',
    gradient: 'from-emerald-600 via-teal-600 to-green-600',
    soft: 'bg-emerald-50',
    chip: 'bg-emerald-100 text-emerald-800',
    ring: 'hover:ring-emerald-200',
    iconBg: 'bg-emerald-100 text-emerald-700',
    accentText: 'text-emerald-700',
    border: 'border-emerald-200',
  },
  advanced: {
    name: 'Advanced',
    gradient: 'from-violet-600 via-purple-600 to-fuchsia-600',
    soft: 'bg-violet-50',
    chip: 'bg-violet-100 text-violet-800',
    ring: 'hover:ring-violet-200',
    iconBg: 'bg-violet-100 text-violet-700',
    accentText: 'text-violet-700',
    border: 'border-violet-200',
  },
  default: {
    name: 'Shule',
    gradient: 'from-slate-700 via-slate-600 to-slate-500',
    soft: 'bg-slate-50',
    chip: 'bg-slate-100 text-slate-800',
    ring: 'hover:ring-slate-200',
    iconBg: 'bg-slate-100 text-slate-700',
    accentText: 'text-slate-700',
    border: 'border-slate-200',
  },
}

function levelFor(branchName?: string) {
  const n = (branchName || '').toLowerCase()
  if (n.includes('primary')) return LEVELS.primary
  if (n.includes('secondary')) return LEVELS.secondary
  if (n.includes('advanced') || n.includes('advance')) return LEVELS.advanced
  return LEVELS.default
}

export default function Dashboard({ hasActiveSubscription, staff }: { hasActiveSubscription: boolean; staff?: StaffContext | null }) {
  const [stats, setStats] = useState<Stats>(emptyStats)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const L = levelFor(staff?.branch?.name)

  useEffect(() => {
    let active = true
    if (!hasActiveSubscription || !staff?.school_id || !staff?.branch_id) { setLoading(false); return () => { active = false } }

    const countRows = async (table: string) => {
      const { count, error: e } = await supabase.from(table).select('id', { count: 'exact', head: true })
        .eq('school_id', staff.school_id).eq('branch_id', staff.branch_id)
      if (e) throw e
      return count || 0
    }

    ;(async () => {
      setLoading(true); setError('')
      try {
        const [students, teachers, classes, exams, attendance, results] = await Promise.all([
          countRows('students'), countRows('teachers'), countRows('classes'),
          countRows('exams'), countRows('attendance'), countRows('exam_results'),
        ])
        if (active) setStats({ students, teachers, classes, exams, attendance, results })
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Imeshindikana kupakia takwimu.')
      } finally { if (active) setLoading(false) }
    })()
    return () => { active = false }
  }, [hasActiveSubscription, staff?.school_id, staff?.branch_id])

  const schoolName = staff?.school?.name || 'Shule yako'
  const branchName = staff?.branch?.name || 'Tawi'

  const cards = [
    { label: 'Wanafunzi', value: stats.students, href: '/dashboard/students', icon: '👥' },
    { label: 'Walimu', value: stats.teachers, href: '/dashboard/teacher-assignments', icon: '🧑‍🏫' },
    { label: 'Madarasa', value: stats.classes, href: '/dashboard/teacher-assignments', icon: '🏫' },
    { label: 'Mitihani', value: stats.exams, href: '/dashboard/examinations', icon: '📝' },
    { label: 'Mahudhurio', value: stats.attendance, href: '/dashboard/students', icon: '📅' },
    { label: 'Matokeo', value: stats.results, href: '/dashboard/results-requests', icon: '📊' },
  ]

  if (!hasActiveSubscription) {
    return (
      <AppLayout>
        <main className="mx-auto grid min-h-[70vh] max-w-5xl place-items-center py-8">
          <section className="w-full max-w-2xl rounded-3xl border border-red-200 bg-white p-7 text-center shadow-xl sm:p-10">
            <div className="mb-3 text-5xl">🔒</div>
            <p className="text-xs font-extrabold tracking-[.16em] text-red-600">SHULEHUB SECRETARY PORTAL</p>
            <h1 className="mt-3 text-3xl font-black text-slate-900">HUDUMA ZIMESIMAMISHWA</h1>
            <p className="mt-4 text-sm text-slate-600">Muda wa majaribio umeisha au shule haijawezeshwa.</p>
          </section>
        </main>
      </AppLayout>
    )
  }

  return (
    <AppLayout>
      <div className="mx-auto max-w-7xl space-y-6 pb-10">
        <section className={`relative overflow-hidden rounded-3xl bg-gradient-to-br ${L.gradient} p-6 text-white shadow-2xl sm:p-9`}>
          <div className="absolute -right-20 -top-20 h-64 w-64 rounded-full bg-white/10 blur-3xl" />
          <div className="absolute -bottom-24 -left-16 h-72 w-72 rounded-full bg-black/20 blur-3xl" />
          <div className="relative">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold uppercase tracking-widest">
              <span className="h-1.5 w-1.5 rounded-full bg-white" /> ShuleHub · Secretary
            </span>
            <h1 className="mt-4 text-3xl font-black tracking-tight sm:text-4xl">{schoolName}</h1>
            <p className="mt-2 text-sm text-white/90">Karibu, {staff?.display_name || 'Secretary'}.</p>
            <div className="mt-4 inline-flex items-center gap-2 rounded-full bg-white/20 px-3 py-1.5 text-xs font-semibold">
              <span className="h-1.5 w-1.5 rounded-full bg-white" /> {branchName} ({L.name})
            </div>
          </div>
        </section>

        {error && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

        <section className="grid grid-cols-2 gap-4 lg:grid-cols-3">
          {cards.map(c => (
            <Link key={c.label} to={c.href}
              className={`group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-1 hover:shadow-lg ring-0 hover:ring-4 ${L.ring}`}>
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-500">{c.label}</span>
                <span className={`flex h-11 w-11 items-center justify-center rounded-xl text-xl ${L.iconBg}`}>{c.icon}</span>
              </div>
              <strong className="mt-4 block text-4xl font-black text-slate-900">{loading ? '—' : c.value.toLocaleString('sw-TZ')}</strong>
              <span className={`mt-4 block border-t border-slate-100 pt-3 text-xs font-semibold ${L.accentText}`}>Angalia →</span>
            </Link>
          ))}
        </section>

        <section className={`rounded-2xl border ${L.border} ${L.soft} p-5`}>
          <h2 className={`text-base font-bold ${L.accentText}`}>Mipaka ya akaunti</h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">Takwimu zinachujwa kwa shule na tawi lililounganishwa na akaunti hii.</p>
        </section>
      </div>
    </AppLayout>
  )
}
