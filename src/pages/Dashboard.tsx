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

type Stats = {
  students: number
  teachers: number
  classes: number
  exams: number
  attendance: number
  results: number
}

const emptyStats: Stats = { students: 0, teachers: 0, classes: 0, exams: 0, attendance: 0, results: 0 }

export default function Dashboard({ hasActiveSubscription, staff }: { hasActiveSubscription: boolean; staff?: StaffContext | null }) {
  const [stats, setStats] = useState<Stats>(emptyStats)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    if (!hasActiveSubscription || !staff?.school_id || !staff?.branch_id) {
      setLoading(false)
      return () => { active = false }
    }

    const countRows = async (table: string) => {
      const result = await supabase.from(table).select('id', { count: 'exact', head: true })
      if (result.error) throw result.error
      return result.count || 0
    }

    const load = async () => {
      setLoading(true)
      setError('')
      try {
        const [students, teachers, classes, exams, attendance, results] = await Promise.all([
          countRows('students'),
          countRows('teachers'),
          countRows('classes'),
          countRows('exams'),
          countRows('attendance'),
          countRows('exam_results'),
        ])
        if (active) setStats({ students, teachers, classes, exams, attendance, results })
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Imeshindikana kupakia takwimu za shule.')
      } finally {
        if (active) setLoading(false)
      }
    }

    void load()
    return () => { active = false }
  }, [hasActiveSubscription, staff?.school_id, staff?.branch_id])

  const schoolName = staff?.school?.name || 'Shule yako'
  const branchName = staff?.branch?.name || 'Tawi ulilopangiwa'
  const cards: { label: string; value: number; href: string; icon: string }[] = [
    { label: 'Wanafunzi', value: stats.students, href: '/dashboard/students', icon: '♙' },
    { label: 'Walimu', value: stats.teachers, href: '/dashboard/profiles', icon: '♧' },
    { label: 'Madarasa', value: stats.classes, href: '/dashboard/teacher-assignments', icon: '▦' },
    { label: 'Mitihani', value: stats.exams, href: '/dashboard/examinations', icon: '▤' },
    { label: 'Mahudhurio', value: stats.attendance, href: '/dashboard/students', icon: '◷' },
    { label: 'Matokeo', value: stats.results, href: '/dashboard/results-requests', icon: '✓' },
  ]

  if (!hasActiveSubscription) {
    return (
      <AppLayout>
        <main className="mx-auto grid min-h-[70vh] max-w-5xl place-items-center py-8">
          <section className="w-full max-w-2xl rounded-3xl border border-red-200 bg-white p-7 text-center shadow-xl sm:p-10">
            <div className="mb-3 text-5xl" aria-hidden="true">🔒</div>
            <p className="text-xs font-extrabold tracking-[.16em] text-red-600">SHULEHUB SECRETARY PORTAL</p>
            <h1 className="mt-3 text-3xl font-black tracking-tight text-slate-900 sm:text-4xl">HUDUMA ZA SHULE ZIMESIMAMISHWA</h1>
            <p className="mx-auto mt-4 max-w-xl text-sm leading-7 text-slate-600">Muda wa majaribio umeisha au shule haijawezeshwa. Wasiliana na mmiliki wa shule.</p>
          </section>
        </main>
      </AppLayout>
    )
  }

  return (
    <AppLayout>
      <div className="mx-auto max-w-7xl space-y-7 pb-8">
        <section className="relative isolate overflow-hidden rounded-3xl bg-slate-950 px-6 py-7 text-white shadow-xl shadow-slate-900/10 sm:px-8 sm:py-9">
          <div className="absolute inset-0 -z-10 bg-[radial-gradient(circle_at_85%_15%,rgba(59,130,246,0.34),transparent_34%),radial-gradient(circle_at_10%_100%,rgba(20,184,166,0.18),transparent_45%)]" />
          <p className="text-xs font-bold uppercase tracking-[.18em] text-cyan-200">ShuleHub · Secretary Workspace</p>
          <h1 className="mt-3 text-3xl font-black tracking-tight sm:text-4xl">{schoolName}</h1>
          <p className="mt-2 text-sm text-slate-300">Tawi: {branchName} · Karibu {staff?.display_name || 'Secretary'}.</p>
          <div className="mt-5 flex flex-wrap gap-2 text-xs text-slate-300">
            <span className="rounded-full border border-white/15 bg-white/5 px-3 py-2">School ID: {staff?.school_id}</span>
            <span className="rounded-full border border-white/15 bg-white/5 px-3 py-2">Branch ID: {staff?.branch_id}</span>
          </div>
        </section>

        {error && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">{error}</div>}

        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {cards.map(card => (
            <Link key={card.label} to={card.href} className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-1 hover:shadow-md">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-500">{card.label}</span>
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-lg text-blue-700">{card.icon}</span>
              </div>
              <strong className="mt-4 block text-3xl font-black text-slate-900">{loading ? '—' : card.value.toLocaleString('sw-TZ')}</strong>
              <span className="mt-4 block border-t border-slate-100 pt-3 text-xs font-semibold text-slate-400">Angalia taarifa za tawi hili →</span>
            </Link>
          ))}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-base font-bold text-slate-900">Mipaka ya akaunti</h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">Takwimu zinachujwa upande wa server kwa shule na tawi lililounganishwa na akaunti hii. Kubadilisha school ID kwenye browser hakuongezi ruhusa ya kufikia shule nyingine.</p>
        </section>
      </div>
    </AppLayout>
  )
}
