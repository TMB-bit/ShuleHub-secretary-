import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react'
import AppLayout from '../components/layout/AppLayout'
import { supabase } from '../lib/supabase'

type Row = { id: string; name: string; level: string; academic_year_id?: string | null }
type Year = { id: string; name: string; is_current: boolean }
type Exam = { id: string; name: string; level: string; starts_on: string | null }
type Subject = { id: string; name: string; level: string; is_offered: boolean }
type RequestRow = {
  id: string
  title: string
  exam_type: string
  exam_date: string | null
  due_at: string | null
  status: string
  created_at: string
  class_id: string
  academic_year_id: string
}
type RequestSubject = { id: string; request_id: string; subject_id: string; max_marks: number; status: string }

const statusLabel: Record<string, string> = {
  open: 'Linaendelea', submitted: 'Limewasilishwa', under_review: 'Linakaguliwa',
  approved: 'Limeidhinishwa', published: 'Limechapishwa', closed: 'Limefungwa',
}

export default function ResultsRequests() {
  const [classes, setClasses] = useState<Row[]>([])
  const [years, setYears] = useState<Year[]>([])
  const [exams, setExams] = useState<Exam[]>([])
  const [subjects, setSubjects] = useState<Subject[]>([])
  const [requests, setRequests] = useState<RequestRow[]>([])
  const [requestSubjects, setRequestSubjects] = useState<RequestSubject[]>([])
  const [classId, setClassId] = useState('')
  const [yearId, setYearId] = useState('')
  const [examId, setExamId] = useState('')
  const [title, setTitle] = useState('')
  const [examType, setExamType] = useState('terminal')
  const [examDate, setExamDate] = useState('')
  const [dueAt, setDueAt] = useState('')
  const [maxMarks, setMaxMarks] = useState('100')
  const [gradingScale, setGradingScale] = useState([
    { grade: 'A', min: '75', max: '100' },
    { grade: 'B', min: '65', max: '74.99' },
    { grade: 'C', min: '45', max: '64.99' },
    { grade: 'D', min: '30', max: '44.99' },
    { grade: 'F', min: '0', max: '29.99' },
  ])
  const [selectedSubjects, setSelectedSubjects] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const selectedClass = classes.find(item => item.id === classId)
  const availableSubjects = useMemo(
    () => subjects.filter(item => item.is_offered && item.level === selectedClass?.level),
    [subjects, selectedClass?.level],
  )
  const availableExams = useMemo(
    () => exams.filter(item => item.level === selectedClass?.level),
    [exams, selectedClass?.level],
  )

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [classResult, yearResult, examResult, subjectResult, requestResult, linkResult] = await Promise.all([
        supabase.from('classes').select('id,name,level,academic_year_id').order('name'),
        supabase.from('academic_years').select('id,name,is_current').order('name', { ascending: false }),
        supabase.from('exams').select('id,name,level,starts_on').order('starts_on', { ascending: false }),
        supabase.from('subjects').select('id,name,level,is_offered').eq('is_offered', true).order('name'),
        supabase.from('result_requests').select('id,title,exam_type,exam_date,due_at,status,created_at,class_id,academic_year_id').order('created_at', { ascending: false }).limit(300),
        supabase.from('result_request_subjects').select('id,request_id,subject_id,max_marks,status').limit(3000),
      ])
      for (const result of [classResult, yearResult, examResult, subjectResult, requestResult, linkResult]) {
        if (result.error) throw result.error
      }
      setClasses((classResult.data || []) as Row[])
      setYears((yearResult.data || []) as Year[])
      setExams((examResult.data || []) as Exam[])
      setSubjects((subjectResult.data || []) as Subject[])
      setRequests((requestResult.data || []) as RequestRow[])
      setRequestSubjects((linkResult.data || []) as RequestSubject[])
      const currentYear = (yearResult.data || []).find((item: Year) => item.is_current) || (yearResult.data || [])[0]
      if (currentYear) setYearId(value => value || currentYear.id)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Imeshindikana kupakia taarifa za matokeo za tawi hili.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void load() }, [load])

  useEffect(() => {
    setSelectedSubjects(current => current.filter(id => availableSubjects.some(subject => subject.id === id)))
    if (!availableExams.some(exam => exam.id === examId)) setExamId('')
  }, [classId, availableSubjects, availableExams, examId])

  const setGrade = (index: number, key: 'min' | 'max', value: string) =>
    setGradingScale(current => current.map((band, i) => i === index ? { ...band, [key]: value } : band))

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError('')
    setNotice('')
    const maximum = Number(maxMarks)
    const bands = gradingScale.map(item => ({ grade: item.grade, min: Number(item.min), max: Number(item.max) }))
    if (!classId || !yearId || !examId || title.trim().length < 2) {
      setError('Chagua darasa, mwaka, mtihani na jina la ombi.')
      return
    }
    if (!selectedSubjects.length) {
      setError('Chagua angalau somo moja.')
      return
    }
    if (!Number.isFinite(maximum) || maximum <= 0 || maximum > 100) {
      setError('Alama za juu lazima ziwe kati ya 1 na 100. Schema ya sasa inatumia kiwango hiki.')
      return
    }
    if (bands.some(item => !Number.isFinite(item.min) || !Number.isFinite(item.max) || item.min < 0 || item.max > 100 || item.min > item.max)
      || bands[0].max !== 100 || bands[bands.length - 1].min !== 0) {
      setError('Kagua viwango vya madaraja. Viwango viwe kati ya 0 na 100.')
      return
    }
    setBusy(true)
    try {
      const { data, error: invokeError } = await supabase.functions.invoke('result-workflow', {
        body: {
          action: 'create_request',
          payload: {
            class_id: classId,
            academic_year_id: yearId,
            exam_id: examId,
            title: title.trim(),
            exam_type: examType,
            exam_date: examDate || null,
            due_at: dueAt ? new Date(dueAt).toISOString() : null,
            max_marks: maximum,
            grading_scale: bands,
            instructions: 'Ingiza alama kwa wanafunzi waliopangiwa somo hili. Mfumo unathibitisha orodha kwa shule na tawi.',
            subjects: selectedSubjects.map(subjectId => ({ subject_id: subjectId, max_marks: maximum })),
          },
        },
      })
      if (invokeError) throw invokeError
      if (data?.error) throw new Error(data.error)
      if (!data?.request_id) throw new Error('Supabase haijarudisha uthibitisho wa ombi la matokeo.')
      setNotice('Ombi limetengenezwa na kugawiwa walimu wa somo kulingana na teacher assignments za shule hii.')
      setTitle('')
      setSelectedSubjects([])
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Imeshindikana kutengeneza ombi la matokeo.')
    } finally {
      setBusy(false)
    }
  }

  const className = (id: string) => classes.find(item => item.id === id)?.name || 'Darasa'
  const yearName = (id: string) => years.find(item => item.id === id)?.name || 'Mwaka'
  const subjectName = (id: string) => subjects.find(item => item.id === id)?.name || 'Somo'

  return (
    <AppLayout>
      <main className="mx-auto max-w-6xl space-y-5 pb-8">
        <header className="rounded-2xl bg-gradient-to-r from-indigo-950 to-blue-900 p-6 text-white">
          <p className="text-xs font-bold uppercase tracking-[.18em] text-blue-200">ShuleHub · Result Workflow</p>
          <h1 className="mt-2 text-2xl font-black">Maombi ya Matokeo</h1>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-blue-100">Tengeneza ombi kwa darasa, mwaka na mtihani. Mfumo utagawa wanafunzi kwa walimu waliopangiwa somo ndani ya shule na tawi hili.</p>
        </header>
        {(error || notice) && <div role="status" className={`rounded-xl border px-4 py-3 text-sm ${error ? 'border-red-200 bg-red-50 text-red-700' : 'border-emerald-200 bg-emerald-50 text-emerald-800'}`}>{error || notice}</div>}

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4"><h2 className="font-bold text-slate-900">Tengeneza ombi jipya</h2><p className="mt-1 text-xs text-slate-500">Mwalimu lazima awe amepangiwa somo na darasa husika kabla ya ombi kutengenezwa.</p></div>
          <form onSubmit={submit} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="text-sm font-semibold text-slate-700">Darasa
                <select required value={classId} onChange={e=>setClassId(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 font-normal">
                  <option value="">Chagua darasa</option>{classes.map(item=><option key={item.id} value={item.id}>{item.name} · {item.level}</option>)}
                </select>
              </label>
              <label className="text-sm font-semibold text-slate-700">Mwaka wa masomo
                <select required value={yearId} onChange={e=>setYearId(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 font-normal">
                  <option value="">Chagua mwaka</option>{years.map(item=><option key={item.id} value={item.id}>{item.name}{item.is_current?' · Sasa':''}</option>)}
                </select>
              </label>
              <label className="text-sm font-semibold text-slate-700">Mtihani
                <select required value={examId} onChange={e=>setExamId(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 font-normal">
                  <option value="">Chagua mtihani</option>{availableExams.map(item=><option key={item.id} value={item.id}>{item.name}{item.starts_on?' · '+item.starts_on:''}</option>)}
                </select>
              </label>
              <label className="text-sm font-semibold text-slate-700">Jina la ombi
                <input required minLength={2} maxLength={180} value={title} onChange={e=>setTitle(e.target.value)} placeholder="Mfano: Terminal Examination" className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-3 font-normal"/>
              </label>
              <label className="text-sm font-semibold text-slate-700">Aina ya mtihani
                <select value={examType} onChange={e=>setExamType(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 font-normal">
                  <option value="midterm">Midterm</option><option value="terminal">Terminal</option><option value="midannual">Midannual</option><option value="annual">Annual</option><option value="mock">Mock</option><option value="joint">Joint</option>
                </select>
              </label>
              <label className="text-sm font-semibold text-slate-700">Alama za juu (1–100)
                <input type="number" min="1" max="100" required value={maxMarks} onChange={e=>setMaxMarks(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-3 font-normal"/>
              </label>
              <label className="text-sm font-semibold text-slate-700">Tarehe ya mtihani
                <input type="date" value={examDate} onChange={e=>setExamDate(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-3 font-normal"/>
              </label>
              <label className="text-sm font-semibold text-slate-700">Mwisho wa kuingiza alama
                <input type="datetime-local" value={dueAt} onChange={e=>setDueAt(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-3 font-normal"/>
              </label>
            </div>

            <div className="rounded-xl border border-slate-200 p-4">
              <div className="mb-3"><h3 className="font-bold text-slate-800">Chagua masomo</h3><p className="text-xs text-slate-500">Masomo yanayoonekana yamewezeshwa kwa ngazi ya darasa hili.</p></div>
              {!classId ? <p className="text-sm text-slate-500">Chagua darasa kwanza.</p> : availableSubjects.length === 0 ? <p className="text-sm text-amber-700">Hakuna somo lililowezeshwa kwa ngazi hii. Hakikisha umesanidi masomo kwenye ShuleHub.</p> :
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">{availableSubjects.map(item=><label key={item.id} className="flex items-center gap-2 rounded-lg border border-slate-200 p-3 text-sm"><input type="checkbox" checked={selectedSubjects.includes(item.id)} onChange={e=>setSelectedSubjects(current=>e.target.checked?[...current,item.id]:current.filter(id=>id!==item.id))}/>{item.name}</label>)}</div>
              }
            </div>
            <div className="rounded-xl border border-slate-200 p-4">
              <h3 className="mb-3 font-bold text-slate-800">Viwango vya madaraja</h3>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">{gradingScale.map((item,index)=><div key={item.grade} className="rounded-lg bg-slate-50 p-3"><p className="font-black text-slate-800">{item.grade}</p><label className="mt-2 block text-xs text-slate-500">Kuanzia<input type="number" min="0" max="100" value={item.min} onChange={e=>setGrade(index,'min',e.target.value)} className="mt-1 w-full rounded border px-2 py-2 text-sm"/></label><label className="mt-2 block text-xs text-slate-500">Mpaka<input type="number" min="0" max="100" value={item.max} onChange={e=>setGrade(index,'max',e.target.value)} className="mt-1 w-full rounded border px-2 py-2 text-sm"/></label></div>)}</div>
            </div>
            <button disabled={busy || loading} className="rounded-xl bg-blue-700 px-5 py-3 text-sm font-bold text-white disabled:opacity-50">{busy?'Inaunda ombi…':'Tengeneza ombi na gawa walimu'}</button>
          </form>
        </section>

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 px-5 py-4"><h2 className="font-bold text-slate-900">Maombi yaliyotengenezwa</h2><p className="mt-1 text-xs text-slate-500">{requests.length} maombi ndani ya tawi hili</p></div>
          {loading?<p className="p-6 text-sm text-slate-500">Inapakia maombi…</p>:requests.length===0?<p className="p-8 text-center text-sm text-slate-500">Bado hakuna ombi la matokeo.</p>:<div className="divide-y divide-slate-100">{requests.map(request=>{
            const links=requestSubjects.filter(item=>item.request_id===request.id)
            return <article key={request.id} className="p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-bold text-slate-900">{request.title}</h3><p className="mt-1 text-xs text-slate-500">{className(request.class_id)} · {yearName(request.academic_year_id)} · {request.exam_type}</p><p className="mt-1 text-xs text-slate-500">{request.exam_date||'Tarehe haijawekwa'} · Mwisho: {request.due_at?new Date(request.due_at).toLocaleString('sw-TZ'):'—'}</p></div><span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-800">{statusLabel[request.status]||request.status}</span></div><div className="mt-3 flex flex-wrap gap-2">{links.map(link=><span key={link.id} className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs text-slate-700">{subjectName(link.subject_id)} · {link.status}</span>)}</div></article>
          })}</div>}
        </section>
      </main>
    </AppLayout>
  )
}
