import { useCallback, useEffect, useState } from 'react'
import AppLayout from '../components/layout/AppLayout'
import { supabase } from '../lib/supabase'

type AcademicYear = { id: string; name: string; starts_on?: string | null; ends_on?: string | null; is_current: boolean }
type ClassRow = { id: string; name: string; level: string; academic_year_id: string | null }
type StudentRow = { id: string; student_number: string; name: string; gender: string }
type PromotionBootstrap = {
  level: string
  branch_name: string
  current_year: AcademicYear
  next_year: AcademicYear | null
  classes: ClassRow[]
}
type PromotionResult = {
  current_year: string
  next_year: string
  source_class: string
  repeat_class: string | null
  promote_class: string | null
  processed_count: number
  repeated_count: number
  promoted_count: number
  graduated_count: number
}

async function callPromotionApi<T = any>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('student-registration', { body })
  if (error) {
    let message = error.message || 'Huduma ya kuvusha wanafunzi haipatikani.'
    const context = (error as any).context
    if (context && typeof context.json === 'function') {
      try {
        const responseBody = await context.json()
        if (responseBody?.error) message = responseBody.error
      } catch { /* keep the original error */ }
    }
    throw new Error(message)
  }
  if (data?.error) throw new Error(String(data.error))
  return data as T
}

export default function StudentPromotion() {
  const [bootstrap, setBootstrap] = useState<PromotionBootstrap | null>(null)
  const [classId, setClassId] = useState('')
  const [students, setStudents] = useState<StudentRow[]>([])
  const [repeatIds, setRepeatIds] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [loadingStudents, setLoadingStudents] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<PromotionResult | null>(null)

  const loadBootstrap = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await callPromotionApi<PromotionBootstrap>({ action: 'promotion-bootstrap' })
      setBootstrap(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Imeshindikana kupakia miaka na madarasa.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void loadBootstrap() }, [loadBootstrap])

  const chooseClass = async (nextClassId: string) => {
    setClassId(nextClassId)
    setStudents([])
    setRepeatIds([])
    setResult(null)
    setError('')
    if (!nextClassId) return
    setLoadingStudents(true)
    try {
      const data = await callPromotionApi<{ students: StudentRow[] }>({
        action: 'promotion-students',
        class_id: nextClassId,
      })
      setStudents(data.students || [])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Imeshindikana kupakia wanafunzi wa darasa.')
    } finally {
      setLoadingStudents(false)
    }
  }

  const toggleRepeat = (studentId: string, checked: boolean) => {
    setRepeatIds(current => checked
      ? (current.includes(studentId) ? current : [...current, studentId])
      : current.filter(id => id !== studentId))
  }

  const processPromotion = async () => {
    if (!classId || !students.length || !bootstrap?.next_year) return
    setBusy(true)
    setError('')
    try {
      const data = await callPromotionApi<PromotionResult>({
        action: 'promote-class',
        class_id: classId,
        repeat_student_ids: repeatIds,
      })
      setResult(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Imeshindikana kuvusha wanafunzi.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <AppLayout>
      <main className="mx-auto max-w-5xl space-y-5 pb-10">
        <header className="rounded-3xl bg-gradient-to-br from-slate-950 via-slate-900 to-blue-950 p-6 text-white shadow-lg">
          <p className="text-xs font-bold uppercase tracking-[.18em] text-cyan-200">ShuleHub · Usimamizi wa wanafunzi</p>
          <h1 className="mt-2 text-2xl font-black sm:text-3xl">Vusha wanafunzi</h1>
          <p className="mt-2 text-sm text-slate-300">Chagua darasa; mfumo utatumia mwaka wa sasa na mwaka unaofuata uliowekwa kwenye shule.</p>
          {bootstrap && <div className="mt-4 grid gap-2 sm:grid-cols-2">
            <div className="rounded-xl border border-white/15 bg-white/10 px-4 py-3">
              <span className="block text-[10px] font-bold uppercase tracking-wider text-cyan-200">Mwaka wa sasa</span>
              <b>{bootstrap.current_year.name}</b>
            </div>
            <div className="rounded-xl border border-white/15 bg-white/10 px-4 py-3">
              <span className="block text-[10px] font-bold uppercase tracking-wider text-cyan-200">Mwaka unaohamia</span>
              <b>{bootstrap.next_year?.name || 'Bado haujawekwa'}</b>
            </div>
          </div>}
        </header>

        {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</div>}

        {loading ? <section className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500">Inapakia miaka ya masomo...</section> : !bootstrap ? null : (
          <>
            {!bootstrap.next_year && <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
              Hakuna mwaka unaofuata uliosanidiwa. Ongeza mwaka unaofuata kwenye Mipangilio ya shule ndipo uvushe wanafunzi.
            </section>}

            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <label className="block text-sm font-bold text-slate-700">Chagua darasa la mwaka {bootstrap.current_year.name}
                <select value={classId} onChange={e => void chooseClass(e.target.value)} disabled={!bootstrap.classes.length} className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 font-normal">
                  <option value="">Chagua darasa</option>
                  {bootstrap.classes.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
                </select>
              </label>
              {!bootstrap.classes.length && <p className="mt-3 text-sm text-slate-500">Hakuna madarasa yaliyowekwa kwa mwaka wa sasa.</p>}
            </section>

            {classId && <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="border-b border-slate-100 p-5">
                <h2 className="font-black text-slate-900">Wanafunzi wa darasa hili</h2>
                <p className="mt-1 text-sm text-slate-500">Weka tiki kwa mwanafunzi atakayorudia darasa hili. Asiyewekewa tiki atapandishwa darasa moja, au atahitimu akiwa darasa la mwisho.</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" disabled={!students.length || !!result} onClick={() => setRepeatIds(students.map(item => item.id))} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 disabled:opacity-40">Weka tiki kwa wote</button>
                  <button type="button" disabled={!students.length || !!result} onClick={() => setRepeatIds([])} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 disabled:opacity-40">Ondoa tiki zote</button>
                </div>
              </div>

              {loadingStudents ? <p className="p-6 text-sm text-slate-500">Inapakia wanafunzi...</p> : students.length === 0 ? (
                <p className="p-6 text-sm text-slate-500">Hakuna wanafunzi hai waliosajiliwa kwenye darasa hili kwa mwaka huu.</p>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 px-5 py-3 text-xs">
                    <span className="font-semibold text-slate-600">{students.length} wanafunzi</span>
                    <span className="text-amber-800">{repeatIds.length} watarudia · {students.length - repeatIds.length} watapanda / watahitimu</span>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {students.map((student, index) => {
                      const checked = repeatIds.includes(student.id)
                      return <label key={student.id} className="flex cursor-pointer items-center gap-3 px-5 py-3.5 hover:bg-slate-50">
                        <input type="checkbox" checked={checked} disabled={!!result} onChange={e => toggleRepeat(student.id, e.target.checked)} className="h-5 w-5 rounded border-slate-300 text-blue-700"/>
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-semibold text-slate-900">{student.name}</span>
                          <span className="block text-xs text-slate-500">{student.student_number} · {student.gender === 'male' ? 'Mwanaume' : student.gender === 'female' ? 'Mwanamke' : '—'}</span>
                        </span>
                        <span className={'rounded-full px-2.5 py-1 text-[10px] font-bold ' + (checked ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800')}>
                          {checked ? 'Atarudia' : 'Atapanda / atahitimu'}
                        </span>
                      </label>
                    })}
                  </div>
                  {!result && <div className="flex flex-col gap-3 border-t border-slate-100 p-5 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-xs text-slate-500">Mwanafunzi wa darasa la mwisho asiyewekewa tiki atahesabiwa kuwa amehitimu.</p>
                    <button type="button" disabled={busy || loadingStudents || !bootstrap.next_year} onClick={() => void processPromotion()} className="rounded-xl bg-blue-700 px-5 py-3 text-sm font-bold text-white disabled:opacity-50">
                      {busy ? 'Inavusha...' : 'Thibitisha kuvusha wanafunzi'}
                    </button>
                  </div>}
                </>
              )}
            </section>}

            {result && <section role="status" className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5">
              <h2 className="font-black text-emerald-900">Uhamishaji umekamilika</h2>
              <p className="mt-1 text-sm text-emerald-800">{result.source_class} · {result.current_year} kwenda {result.next_year}</p>
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl bg-white/80 p-3"><b className="block text-2xl text-slate-900">{result.processed_count}</b><span className="text-xs text-slate-500">Walioshughulikiwa</span></div>
                <div className="rounded-xl bg-white/80 p-3"><b className="block text-2xl text-amber-700">{result.repeated_count}</b><span className="text-xs text-slate-500">Wanarudia</span></div>
                <div className="rounded-xl bg-white/80 p-3"><b className="block text-2xl text-emerald-700">{result.promoted_count}</b><span className="text-xs text-slate-500">Wamepanda</span></div>
                <div className="rounded-xl bg-white/80 p-3"><b className="block text-2xl text-blue-700">{result.graduated_count}</b><span className="text-xs text-slate-500">Wamehitimu</span></div>
              </div>
              <button type="button" onClick={() => { setClassId(''); setStudents([]); setRepeatIds([]); setResult(null) }} className="mt-4 rounded-xl border border-emerald-300 bg-white px-4 py-2.5 text-sm font-bold text-emerald-800">Vusha darasa lingine</button>
            </section>}
          </>
        )}
      </main>
    </AppLayout>
  )
}
