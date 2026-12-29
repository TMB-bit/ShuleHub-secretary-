import { useCallback, useEffect, useMemo, useState } from 'react'
import AppLayout from '../components/layout/AppLayout'
import { supabase } from '../lib/supabase'

type Teacher = { id: string; first_name: string; last_name: string; employee_number: string | null; status: string }
type ClassRow = { id: string; name: string; level: string; academic_year_id: string | null }
type Subject = { id: string; name: string; level: string; is_offered: boolean }
type Assignment = { id: string; teacher_id: string; class_id: string; subject_id: string; created_at: string }

export default function TeacherAssignments() {
  const [teachers, setTeachers] = useState<Teacher[]>([])
  const [classes, setClasses] = useState<ClassRow[]>([])
  const [subjects, setSubjects] = useState<Subject[]>([])
  const [assignments, setAssignments] = useState<Assignment[]>([])
  const [teacherId, setTeacherId] = useState('')
  const [classId, setClassId] = useState('')
  const [subjectId, setSubjectId] = useState('')
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [teacherResult, classResult, subjectResult, assignmentResult] = await Promise.all([
        supabase.from('teachers').select('id,first_name,last_name,employee_number,status')
          .eq('status', 'active').order('first_name'),
        supabase.from('classes').select('id,name,level,academic_year_id').order('name'),
        supabase.from('subjects').select('id,name,level,is_offered').eq('is_offered', true).order('name'),
        supabase.from('teacher_subjects').select('id,teacher_id,class_id,subject_id,created_at').order('created_at', { ascending: false }).limit(5000),
      ])
      for (const result of [teacherResult, classResult, subjectResult, assignmentResult]) if (result.error) throw result.error
      setTeachers((teacherResult.data || []) as Teacher[])
      setClasses((classResult.data || []) as ClassRow[])
      setSubjects((subjectResult.data || []) as Subject[])
      setAssignments((assignmentResult.data || []) as Assignment[])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Imeshindikana kupakia mgawanyo wa walimu wa tawi hili.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void load() }, [load])

  const selectedClass = classes.find(item => item.id === classId)
  const offeredSubjects = useMemo(
    () => subjects.filter(item => !selectedClass || item.level === selectedClass.level),
    [subjects, selectedClass?.level],
  )
  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase()
    return assignments.filter(item => {
      if (!query) return true
      const teacher = teachers.find(value => value.id === item.teacher_id)
      const classRow = classes.find(value => value.id === item.class_id)
      const subject = subjects.find(value => value.id === item.subject_id)
      return [teacher?.first_name, teacher?.last_name, teacher?.employee_number, classRow?.name, subject?.name]
        .filter(Boolean).join(' ').toLowerCase().includes(query)
    })
  }, [assignments, teachers, classes, subjects, search])

  async function addAssignment(event: React.FormEvent) {
    event.preventDefault()
    if (!teacherId || !classId || !subjectId) {
      setError('Chagua mwalimu, darasa na somo.')
      return
    }
    const already = assignments.some(item => item.teacher_id === teacherId && item.class_id === classId && item.subject_id === subjectId)
    if (already) {
      setError('Mwalimu huyu tayari amepangiwa somo hili kwenye darasa hili.')
      return
    }
    setBusy('add')
    setError('')
    setNotice('')
    try {
      const { error: insertError } = await supabase.from('teacher_subjects').insert({
        teacher_id: teacherId,
        class_id: classId,
        subject_id: subjectId,
      })
      if (insertError) throw insertError
      setNotice('Mwalimu amepangiwa somo na darasa hili.')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Imeshindikana kuhifadhi mgawanyo.')
    } finally {
      setBusy('')
    }
  }

  async function removeAssignment(item: Assignment) {
    setBusy(item.id)
    setError('')
    setNotice('')
    try {
      const { error: deleteError } = await supabase.from('teacher_subjects').delete().eq('id', item.id)
      if (deleteError) throw deleteError
      setNotice('Mgawanyo umeondolewa.')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Imeshindikana kuondoa mgawanyo.')
    } finally {
      setBusy('')
    }
  }

  const teacherName = (id: string) => {
    const item = teachers.find(value => value.id === id)
    return item ? [item.first_name, item.last_name].filter(Boolean).join(' ') : 'Mwalimu'
  }

  return (
    <AppLayout>
      <main className="mx-auto max-w-6xl space-y-5 pb-8">
        <header className="rounded-2xl bg-slate-950 p-6 text-white">
          <p className="text-xs font-bold uppercase tracking-[.18em] text-cyan-200">ShuleHub · Academic Staff</p>
          <h1 className="mt-2 text-2xl font-black">Mgawanyo wa Walimu</h1>
          <p className="mt-1 text-sm text-slate-300">Panga walimu kwa masomo na madarasa ya shule/tawi linalotumika. Mgawanyo huu ndio unaotumika kugawa wanafunzi kwenye maombi ya matokeo.</p>
        </header>
        {(error || notice) && <div role="status" className={`rounded-xl border px-4 py-3 text-sm ${error ? 'border-red-200 bg-red-50 text-red-700' : 'border-emerald-200 bg-emerald-50 text-emerald-800'}`}>{error || notice}</div>}

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="mb-4 font-bold text-slate-900">Ongeza mgawanyo mpya</h2>
          <form onSubmit={addAssignment} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="text-sm font-semibold text-slate-700">Mwalimu
              <select required value={teacherId} onChange={e=>setTeacherId(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 font-normal">
                <option value="">Chagua mwalimu</option>{teachers.map(item=><option key={item.id} value={item.id}>{item.first_name} {item.last_name}{item.employee_number?' · '+item.employee_number:''}</option>)}
              </select>
            </label>
            <label className="text-sm font-semibold text-slate-700">Darasa
              <select required value={classId} onChange={e=>{setClassId(e.target.value);setSubjectId('')}} className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 font-normal">
                <option value="">Chagua darasa</option>{classes.map(item=><option key={item.id} value={item.id}>{item.name} · {item.level}</option>)}
              </select>
            </label>
            <label className="text-sm font-semibold text-slate-700">Somo
              <select required value={subjectId} onChange={e=>setSubjectId(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 font-normal">
                <option value="">Chagua somo</option>{offeredSubjects.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label>
            <div className="flex items-end"><button disabled={busy==='add'||loading} className="w-full rounded-xl bg-blue-700 px-4 py-3 text-sm font-bold text-white disabled:opacity-50">{busy==='add'?'Inahifadhi…':'Hifadhi mgawanyo'}</button></div>
          </form>
          {!teachers.length && !loading && <p className="mt-3 text-sm text-amber-700">Hakuna mwalimu hai aliyesajiliwa kwenye tawi hili.</p>}
        </section>

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div><h2 className="font-bold text-slate-900">Walimu waliopangiwa</h2><p className="text-xs text-slate-500">{filtered.length} assignments</p></div>
            <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Tafuta mwalimu, darasa au somo…" className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm sm:w-80"/>
          </div>
          {loading?<p className="p-6 text-sm text-slate-500">Inapakia mgawanyo…</p>:filtered.length===0?<p className="p-8 text-center text-sm text-slate-500">Hakuna mgawanyo wa walimu kwenye tawi hili.</p>:<div className="overflow-x-auto"><table className="w-full min-w-[650px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-5 py-3">Mwalimu</th><th className="px-5 py-3">Darasa</th><th className="px-5 py-3">Somo</th><th className="px-5 py-3">Vitendo</th></tr></thead><tbody>{filtered.map(item=><tr key={item.id} className="border-t border-slate-100"><td className="px-5 py-3 font-semibold">{teacherName(item.teacher_id)}</td><td className="px-5 py-3">{classes.find(value=>value.id===item.class_id)?.name||'Darasa'}</td><td className="px-5 py-3">{subjects.find(value=>value.id===item.subject_id)?.name||'Somo'}</td><td className="px-5 py-3"><button disabled={!!busy} onClick={()=>void removeAssignment(item)} className="text-xs font-bold text-rose-600 disabled:opacity-50">{busy===item.id?'Inaondoa…':'Ondoa'}</button></td></tr>)}</tbody></table></div>}
        </section>
      </main>
    </AppLayout>
  )
}
