import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react'
import AppLayout from '../components/layout/AppLayout'
import { supabase } from '../lib/supabase'

type Student = {
  id: string
  student_number: string
  first_name: string
  middle_name: string | null
  last_name: string
  gender: 'male' | 'female' | 'unspecified'
  date_of_birth: string | null
  guardian_name: string | null
  guardian_phone: string | null
  status: string
}
type ClassRow = { id: string; name: string; level: string; academic_year_id: string | null }
type YearRow = { id: string; name: string; is_current: boolean }
type Enrollment = { id: string; student_id: string; class_id: string; academic_year_id: string; status: string }

const emptyForm = {
  student_number: '',
  first_name: '',
  middle_name: '',
  last_name: '',
  gender: 'unspecified' as Student['gender'],
  date_of_birth: '',
  guardian_name: '',
  guardian_phone: '',
  class_id: '',
  academic_year_id: '',
}

const fullName = (student: Student) =>
  [student.first_name, student.middle_name, student.last_name].filter(Boolean).join(' ')

export default function StudentsManagement() {
  const [students, setStudents] = useState<Student[]>([])
  const [classes, setClasses] = useState<ClassRow[]>([])
  const [years, setYears] = useState<YearRow[]>([])
  const [enrollments, setEnrollments] = useState<Enrollment[]>([])
  const [form, setForm] = useState(emptyForm)
  const [search, setSearch] = useState('')
  const [classFilter, setClassFilter] = useState('all')
  const [showInactive, setShowInactive] = useState(false)
  const [editing, setEditing] = useState<Student | null>(null)
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [openForm, setOpenForm] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [studentResult, classResult, yearResult, enrollmentResult] = await Promise.all([
        supabase.from('students')
          .select('id,student_number,first_name,middle_name,last_name,gender,date_of_birth,guardian_name,guardian_phone,status')
          .order('first_name', { ascending: true }).limit(1000),
        supabase.from('classes').select('id,name,level,academic_year_id').order('name'),
        supabase.from('academic_years').select('id,name,is_current').order('name', { ascending: false }),
        supabase.from('student_enrollments').select('id,student_id,class_id,academic_year_id,status')
          .eq('status', 'active'),
      ])
      for (const result of [studentResult, classResult, yearResult, enrollmentResult]) {
        if (result.error) throw result.error
      }
      setStudents((studentResult.data || []) as Student[])
      setClasses((classResult.data || []) as ClassRow[])
      setYears((yearResult.data || []) as YearRow[])
      setEnrollments((enrollmentResult.data || []) as Enrollment[])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Imeshindikana kupakia wanafunzi wa tawi hili.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void load() }, [load])

  const activeYear = years.find(year => year.is_current) || years[0]
  const classById = useMemo(() => new Map(classes.map(item => [item.id, item])), [classes])
  const visibleStudents = useMemo(() => {
    const query = search.trim().toLowerCase()
    return students.filter(student => {
      if (!showInactive && student.status !== 'active') return false
      const enrollment = enrollments.find(item => item.student_id === student.id)
      if (classFilter !== 'all' && enrollment?.class_id !== classFilter) return false
      if (!query) return true
      return [student.student_number, student.first_name, student.middle_name, student.last_name, fullName(student)]
        .filter(Boolean).join(' ').toLowerCase().includes(query)
    })
  }, [students, enrollments, search, classFilter, showInactive])

  const resetForm = () => {
    setForm({ ...emptyForm, academic_year_id: activeYear?.id || '' })
    setEditing(null)
    setOpenForm(false)
    setError('')
  }

  const startEdit = (student: Student) => {
    setEditing(student)
    const enrollment = enrollments.find(item => item.student_id === student.id)
    setForm({
      student_number: student.student_number,
      first_name: student.first_name,
      middle_name: student.middle_name || '',
      last_name: student.last_name,
      gender: student.gender,
      date_of_birth: student.date_of_birth || '',
      guardian_name: student.guardian_name || '',
      guardian_phone: student.guardian_phone || '',
      class_id: enrollment?.class_id || '',
      academic_year_id: enrollment?.academic_year_id || activeYear?.id || '',
    })
    setOpenForm(true)
    setError('')
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setError('')
    setNotice('')
    if (!form.student_number.trim() || !form.first_name.trim() || !form.last_name.trim()) {
      setError('Namba ya mwanafunzi, jina la kwanza na jina la mwisho vinahitajika.')
      return
    }
    if (form.class_id && !form.academic_year_id) {
      setError('Chagua mwaka wa masomo kabla ya kumweka mwanafunzi kwenye darasa.')
      return
    }
    setBusy(true)
    try {
      const studentPayload = {
        student_number: form.student_number.trim(),
        first_name: form.first_name.trim(),
        middle_name: form.middle_name.trim() || null,
        last_name: form.last_name.trim(),
        gender: form.gender,
        date_of_birth: form.date_of_birth || null,
        guardian_name: form.guardian_name.trim() || null,
        guardian_phone: form.guardian_phone.trim() || null,
        status: editing?.status || 'active',
      }
      if (editing) {
        const { error: updateError } = await supabase.from('students')
          .update({ ...studentPayload, updated_at: new Date().toISOString() }).eq('id', editing.id)
        if (updateError) throw updateError
        const existing = enrollments.find(item => item.student_id === editing.id)
        if (form.class_id && form.academic_year_id) {
          if (existing) {
            const { error: enrollmentError } = await supabase.from('student_enrollments')
              .update({ student_id: editing.id, class_id: form.class_id, academic_year_id: form.academic_year_id })
              .eq('id', existing.id)
            if (enrollmentError) throw enrollmentError
          } else {
            const { error: enrollmentError } = await supabase.from('student_enrollments')
              .insert({ student_id: editing.id, class_id: form.class_id, academic_year_id: form.academic_year_id, status: 'active' })
            if (enrollmentError) throw enrollmentError
          }
        }
        setNotice('Taarifa za mwanafunzi zimehifadhiwa.')
      } else {
        const { data: created, error: createError } = await supabase.from('students')
          .insert(studentPayload).select('id').single()
        if (createError) throw createError
        if (form.class_id && form.academic_year_id) {
          const { error: enrollmentError } = await supabase.from('student_enrollments').insert({
            student_id: created.id,
            class_id: form.class_id,
            academic_year_id: form.academic_year_id,
            status: 'active',
          })
          if (enrollmentError) {
            await supabase.from('students').delete().eq('id', created.id)
            throw enrollmentError
          }
        }
        setNotice('Mwanafunzi amesajiliwa kwenye shule na tawi hili.')
      }
      resetForm()
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Imeshindikana kuhifadhi mwanafunzi.')
    } finally {
      setBusy(false)
    }
  }

  const toggleStatus = async (student: Student) => {
    const next = student.status === 'active' ? 'inactive' : 'active'
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const { error: updateError } = await supabase.from('students')
        .update({ status: next, updated_at: new Date().toISOString() }).eq('id', student.id)
      if (updateError) throw updateError
      setNotice(next === 'active' ? 'Mwanafunzi amewezeshwa tena.' : 'Mwanafunzi amewekwa kwenye kumbukumbu.')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Imeshindikana kubadilisha hali ya mwanafunzi.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <AppLayout>
      <main className="mx-auto max-w-7xl space-y-6 pb-8">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[.16em] text-blue-700">Usimamizi wa shule / Tawi</p>
            <h1 className="mt-2 text-3xl font-black tracking-tight text-slate-900">Wanafunzi</h1>
            <p className="mt-1 text-sm text-slate-500">Orodha ya wanafunzi wa shule na tawi lililounganishwa na akaunti yako.</p>
          </div>
          <button onClick={() => { setEditing(null); setForm({ ...emptyForm, academic_year_id: activeYear?.id || '' }); setOpenForm(true); setError('') }}
            className="rounded-xl bg-blue-700 px-5 py-3 text-sm font-bold text-white shadow-sm hover:bg-blue-800">
            + Sajili mwanafunzi
          </button>
        </header>

        {(error || notice) && <div role="status" className={`rounded-xl border px-4 py-3 text-sm ${error ? 'border-red-200 bg-red-50 text-red-700' : 'border-emerald-200 bg-emerald-50 text-emerald-800'}`}>{error || notice}</div>}

        {openForm && <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div><h2 className="font-bold text-slate-900">{editing ? 'Hariri taarifa za mwanafunzi' : 'Usajili wa mwanafunzi'}</h2><p className="text-xs text-slate-500">Taarifa zinahifadhiwa ndani ya shule na tawi linalotumika.</p></div>
            <button type="button" onClick={resetForm} className="text-sm font-semibold text-slate-500">Funga</button>
          </div>
          <form onSubmit={submit} className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <label className="text-sm font-semibold text-slate-700">Namba ya mwanafunzi
              <input required value={form.student_number} onChange={e=>setForm({...form,student_number:e.target.value})} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-3 font-normal" placeholder="Mfano: SH/2027/001"/>
            </label>
            <label className="text-sm font-semibold text-slate-700">Jina la kwanza
              <input required value={form.first_name} onChange={e=>setForm({...form,first_name:e.target.value})} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-3 font-normal"/>
            </label>
            <label className="text-sm font-semibold text-slate-700">Jina la kati
              <input value={form.middle_name} onChange={e=>setForm({...form,middle_name:e.target.value})} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-3 font-normal"/>
            </label>
            <label className="text-sm font-semibold text-slate-700">Jina la mwisho
              <input required value={form.last_name} onChange={e=>setForm({...form,last_name:e.target.value})} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-3 font-normal"/>
            </label>
            <label className="text-sm font-semibold text-slate-700">Jinsia
              <select value={form.gender} onChange={e=>setForm({...form,gender:e.target.value as Student['gender']})} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-3 font-normal">
                <option value="unspecified">Haijatajwa</option><option value="male">Mwanaume</option><option value="female">Mwanamke</option>
              </select>
            </label>
            <label className="text-sm font-semibold text-slate-700">Tarehe ya kuzaliwa
              <input type="date" value={form.date_of_birth} onChange={e=>setForm({...form,date_of_birth:e.target.value})} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-3 font-normal"/>
            </label>
            <label className="text-sm font-semibold text-slate-700">Jina la mlezi
              <input value={form.guardian_name} onChange={e=>setForm({...form,guardian_name:e.target.value})} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-3 font-normal"/>
            </label>
            <label className="text-sm font-semibold text-slate-700">Simu ya mlezi
              <input type="tel" value={form.guardian_phone} onChange={e=>setForm({...form,guardian_phone:e.target.value})} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-3 font-normal"/>
            </label>
            <label className="text-sm font-semibold text-slate-700">Darasa
              <select value={form.class_id} onChange={e=>setForm({...form,class_id:e.target.value})} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-3 font-normal">
                <option value="">Usimweke kwenye darasa kwa sasa</option>
                {classes.map(item=><option key={item.id} value={item.id}>{item.name} · {item.level}</option>)}
              </select>
            </label>
            <label className="text-sm font-semibold text-slate-700">Mwaka wa masomo
              <select value={form.academic_year_id} onChange={e=>setForm({...form,academic_year_id:e.target.value})} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-3 font-normal">
                <option value="">Chagua mwaka</option>
                {years.map(item=><option key={item.id} value={item.id}>{item.name}{item.is_current?' · Mwaka wa sasa':''}</option>)}
              </select>
            </label>
            <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-3">
              <button disabled={busy} className="rounded-xl bg-blue-700 px-5 py-3 text-sm font-bold text-white disabled:opacity-50">{busy?'Inahifadhi…':'Hifadhi mwanafunzi'}</button>
              <button type="button" onClick={resetForm} className="rounded-xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-600">Ghairi</button>
            </div>
          </form>
        </section>}

        <section className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_240px_auto]">
          <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Tafuta jina au namba ya mwanafunzi…" className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm"/>
          <select value={classFilter} onChange={e=>setClassFilter(e.target.value)} className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm">
            <option value="all">Madarasa yote</option>{classes.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
          <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600">
            <input type="checkbox" checked={showInactive} onChange={e=>setShowInactive(e.target.checked)}/> Onyesha wasiopo active
          </label>
        </section>

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4"><div><h2 className="font-bold text-slate-900">Orodha ya wanafunzi</h2><p className="text-xs text-slate-500">{loading?'Inapakia…':visibleStudents.length+' wanafunzi'}</p></div><button onClick={()=>void load()} className="text-sm font-semibold text-blue-700">Sasisha</button></div>
          {loading ? <p className="p-6 text-sm text-slate-500">Inapakia taarifa za wanafunzi…</p> : visibleStudents.length === 0 ? <p className="p-8 text-center text-sm text-slate-500">Hakuna wanafunzi waliofikiwa kwa chaguo hili.</p> :
            <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-5 py-3">Namba</th><th className="px-5 py-3">Jina</th><th className="px-5 py-3">Darasa</th><th className="px-5 py-3">Mlezi</th><th className="px-5 py-3">Hali</th><th className="px-5 py-3">Vitendo</th></tr></thead><tbody>{visibleStudents.map(student=>{
              const enrollment=enrollments.find(item=>item.student_id===student.id)
              const classRow=enrollment?classById.get(enrollment.class_id):null
              return <tr key={student.id} className="border-t border-slate-100"><td className="px-5 py-3 font-semibold text-slate-800">{student.student_number}</td><td className="px-5 py-3"><b>{fullName(student)}</b><small className="block text-slate-400">{student.gender==='male'?'Mwanaume':student.gender==='female'?'Mwanamke':'—'}</small></td><td className="px-5 py-3">{classRow?.name||'Haijapangiwa'}</td><td className="px-5 py-3">{student.guardian_name||'—'}<small className="block text-slate-400">{student.guardian_phone||''}</small></td><td className="px-5 py-3">{student.status==='active'?'Active':'Archived'}</td><td className="px-5 py-3"><div className="flex gap-2"><button onClick={()=>startEdit(student)} className="text-xs font-bold text-blue-700">Hariri</button><button disabled={busy} onClick={()=>void toggleStatus(student)} className="text-xs font-bold text-rose-600">{student.status==='active'?'Weka archive':'Washa'}</button></div></td></tr>
            })}</tbody></table></div>
          }
        </section>
      </main>
    </AppLayout>
  )
}
