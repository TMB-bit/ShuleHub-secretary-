import { useCallback, useEffect, useMemo, useState } from 'react'
import AppLayout from '../components/layout/AppLayout'
import { supabase } from '../lib/supabase'

type RequestRow = {
  id: string
  title: string
  exam_type: string
  exam_date: string | null
  due_at: string | null
  status: string
  created_at: string
  published_at: string | null
  class_id: string
  academic_year_id: string
  exam_id: string
}
type SubjectRow = { id: string; request_id: string; subject_id: string; max_marks: number; status: string }
type RosterRow = { request_subject_id: string; student_id: string; teacher_id: string; student_number_snapshot: string; student_name_snapshot: string }
type ResultRow = { result_request_subject_id: string; student_id: string; marks: number | null; grade: string | null }
type Lookup = { id: string; name: string; level?: string }

const labels: Record<string, string> = {
  open: 'Inaendelea', submitted: 'Imewasilishwa', under_review: 'Inakaguliwa',
  reviewed: 'Imekaguliwa', approved: 'Imeidhinishwa', published: 'Imechapishwa',
  in_progress: 'Inaendelea', pending: 'Inasubiri',
}

export default function ExaminationManagement() {
  const [requests, setRequests] = useState<RequestRow[]>([])
  const [subjects, setSubjects] = useState<SubjectRow[]>([])
  const [roster, setRoster] = useState<RosterRow[]>([])
  const [results, setResults] = useState<ResultRow[]>([])
  const [classes, setClasses] = useState<Lookup[]>([])
  const [years, setYears] = useState<Lookup[]>([])
  const [subjectLookup, setSubjectLookup] = useState<Lookup[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState('')
  const [expanded, setExpanded] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [requestResult, subjectResult, rosterResult, resultResult, classResult, yearResult, lookupResult] = await Promise.all([
        supabase.from('result_requests').select('id,title,exam_type,exam_date,due_at,status,created_at,published_at,class_id,academic_year_id,exam_id').order('created_at', { ascending: false }).limit(300),
        supabase.from('result_request_subjects').select('id,request_id,subject_id,max_marks,status').limit(3000),
        supabase.from('result_request_students').select('request_subject_id,student_id,teacher_id,student_number_snapshot,student_name_snapshot').limit(10000),
        supabase.from('exam_results').select('result_request_subject_id,student_id,marks,grade').limit(10000),
        supabase.from('classes').select('id,name,level'),
        supabase.from('academic_years').select('id,name'),
        supabase.from('subjects').select('id,name'),
      ])
      for (const result of [requestResult, subjectResult, rosterResult, resultResult, classResult, yearResult, lookupResult]) {
        if (result.error) throw result.error
      }
      setRequests((requestResult.data || []) as RequestRow[])
      setSubjects((subjectResult.data || []) as SubjectRow[])
      setRoster((rosterResult.data || []) as RosterRow[])
      setResults((resultResult.data || []) as ResultRow[])
      setClasses((classResult.data || []) as Lookup[])
      setYears((yearResult.data || []) as Lookup[])
      setSubjectLookup((lookupResult.data || []) as Lookup[])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Imeshindikana kupakia mchakato wa matokeo wa tawi hili.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void load() }, [load])

  const className = (id: string) => classes.find(item => item.id === id)?.name || 'Darasa'
  const yearName = (id: string) => years.find(item => item.id === id)?.name || 'Mwaka'
  const subjectName = (id: string) => subjectLookup.find(item => item.id === id)?.name || 'Somo'
  const totals = useMemo(() => ({
    all: requests.length,
    open: requests.filter(item => ['open', 'in_progress'].includes(item.status)).length,
    pendingReview: requests.filter(item => item.status === 'submitted').length,
    published: requests.filter(item => item.status === 'published').length,
  }), [requests])

  async function runAction(request: RequestRow, action: 'review_request' | 'approve_request' | 'publish_request' | 'return_request') {
    setBusy(request.id + ':' + action)
    setError('')
    setNotice('')
    try {
      const { data, error: invokeError } = await supabase.functions.invoke('result-workflow', {
        body: { action, request_id: request.id },
      })
      if (invokeError) throw invokeError
      if (data?.error) throw new Error(data.error)
      setNotice(action === 'review_request' ? 'Ombi limehamishwa kwenda hatua ya uhakiki.'
        : action === 'approve_request' ? 'Ombi limeidhinishwa.'
        : action === 'publish_request' ? 'Matokeo yamechapishwa.'
        : 'Ombi limerudishwa kwa marekebisho.')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Hatua haikufanikiwa.')
    } finally {
      setBusy('')
    }
  }

  return (
    <AppLayout>
      <main className="mx-auto max-w-7xl space-y-5 pb-8">
        <header className="rounded-2xl bg-slate-950 p-6 text-white">
          <p className="text-xs font-bold uppercase tracking-[.18em] text-cyan-200">ShuleHub · Result Workflow</p>
          <h1 className="mt-2 text-2xl font-black">Uhakiki na uchapishaji wa matokeo</h1>
          <p className="mt-1 text-sm text-slate-300">Orodha inaonyesha maombi ya shule na tawi lililounganishwa na akaunti yako pekee.</p>
        </header>
        {(error || notice) && <div role="status" className={`rounded-xl border px-4 py-3 text-sm ${error ? 'border-red-200 bg-red-50 text-red-700' : 'border-emerald-200 bg-emerald-50 text-emerald-800'}`}>{error || notice}</div>}

        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            ['Maombi yote', totals.all], ['Yanaendelea', totals.open],
            ['Yanasubiri uhakiki', totals.pendingReview], ['Yamechapishwa', totals.published],
          ].map(([label, value]) => <article key={String(label)} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><p className="text-xs font-semibold text-slate-500">{label}</p><strong className="mt-2 block text-3xl font-black text-slate-900">{loading ? '—' : value}</strong></article>)}
        </section>

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4"><div><h2 className="font-bold text-slate-900">Maombi ya mitihani</h2><p className="text-xs text-slate-500">Hali ya kuingiza, kuhakiki na kuchapisha matokeo</p></div><button onClick={()=>void load()} className="text-sm font-semibold text-blue-700">Sasisha</button></div>
          {loading ? <p className="p-6 text-sm text-slate-500">Inapakia maombi…</p> : requests.length === 0 ? <p className="p-8 text-center text-sm text-slate-500">Bado hakuna ombi la matokeo katika tawi hili.</p> :
            <div className="divide-y divide-slate-100">{requests.map(request => {
              const linked = subjects.filter(item => item.request_id === request.id)
              const subjectStats = linked.map(subject => {
                const assigned = roster.filter(item => item.request_subject_id === subject.id)
                const marks = results.filter(item => item.result_request_subject_id === subject.id && item.marks !== null)
                const teacherIds = new Set(assigned.map(item => item.teacher_id))
                return { subject, assigned, marks, teacherCount: teacherIds.size }
              })
              const totalAssigned = subjectStats.reduce((sum, item) => sum + item.assigned.length, 0)
              const entered = subjectStats.reduce((sum, item) => sum + new Set(item.marks.map(mark => mark.student_id)).size, 0)
              const percent = totalAssigned ? Math.round(entered / totalAssigned * 100) : 0
              const opened = expanded === request.id
              return <article key={request.id} className="p-5">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <button type="button" onClick={()=>setExpanded(opened?'':request.id)} className="min-w-0 flex-1 text-left">
                    <div className="flex flex-wrap items-center gap-2"><h3 className="font-bold text-slate-900">{request.title}</h3><span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-800">{labels[request.status] || request.status}</span></div>
                    <p className="mt-1 text-xs text-slate-500">{className(request.class_id)} · {yearName(request.academic_year_id)} · {request.exam_type} · Masomo {linked.length}</p>
                    <p className="mt-1 text-xs text-slate-500">{entered}/{totalAssigned} wanafunzi wamewekewa alama · {percent}%</p>
                    <div className="mt-2 h-2 max-w-xl overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-blue-600" style={{width:percent+'%'}}/></div>
                  </button>
                  <div className="flex flex-wrap gap-2">
                    {request.status === 'submitted' && <button disabled={!!busy} onClick={()=>void runAction(request,'review_request')} className="rounded-lg bg-amber-600 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">{busy===request.id+':review_request'?'Inasubiri…':'Anza uhakiki'}</button>}
                    {request.status === 'under_review' && <>
                      <button disabled={!!busy} onClick={()=>void runAction(request,'return_request')} className="rounded-lg border border-amber-300 px-3 py-2 text-xs font-bold text-amber-700 disabled:opacity-50">Rudisha</button>
                      <button disabled={!!busy} onClick={()=>void runAction(request,'approve_request')} className="rounded-lg bg-blue-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">Idhinisha</button>
                    </>}
                    {request.status === 'approved' && <button disabled={!!busy} onClick={()=>void runAction(request,'publish_request')} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">{busy===request.id+':publish_request'?'Inachapisha…':'Chapisha matokeo'}</button>}
                  </div>
                </div>
                {opened && <div className="mt-4 overflow-x-auto rounded-xl border border-slate-100">
                  <table className="w-full min-w-[580px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-4 py-3">Somo</th><th className="px-4 py-3">Waliopewa</th><th className="px-4 py-3">Walioingiza</th><th className="px-4 py-3">Hali</th></tr></thead><tbody>{subjectStats.map(item=><tr key={item.subject.id} className="border-t border-slate-100"><td className="px-4 py-3 font-semibold">{subjectName(item.subject.subject_id)}</td><td className="px-4 py-3">{item.assigned.length} ({item.teacherCount} walimu)</td><td className="px-4 py-3">{new Set(item.marks.map(mark=>mark.student_id)).size}/{item.assigned.length}</td><td className="px-4 py-3">{labels[item.subject.status]||item.subject.status}</td></tr>)}</tbody></table>
                </div>}
              </article>
            })}</div>
          }
        </section>
      </main>
    </AppLayout>
  )
}
