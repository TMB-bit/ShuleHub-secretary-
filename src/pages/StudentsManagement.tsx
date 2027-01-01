import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import AppLayout from '../components/layout/AppLayout'
import { supabase } from '../lib/supabase'
import { useAuth } from '../hooks/useAuth'

type Student = {
  id: string; student_number: string; first_name: string; middle_name: string | null; last_name: string
  gender: 'male' | 'female' | 'unspecified'; date_of_birth: string | null
  guardian_name: string | null; guardian_phone: string | null; status: string
}
type ClassRow = { id: string; name: string; level: string; academic_year_id: string | null }
type YearRow = { id: string; name: string; is_current: boolean }
type Enrollment = { id: string; student_id: string; class_id: string; academic_year_id: string; status: string; combination_id?: string | null }
type Subject = { id: string; name: string; level: string; code: string }
type Combination = { id: string; name: string; code: string; class_id: string }
type StudentSubjectAssignment = { id: string; enrollment_id: string; subject_id: string; is_compulsory: boolean; status: string }

const emptyForm = {
  student_number: '', first_name: '', middle_name: '', last_name: '',
  gender: 'unspecified' as Student['gender'], date_of_birth: '', guardian_name: '',
  guardian_phone: '', class_id: '', academic_year_id: '',
}

const fullName = (s: Student) => [s.first_name, s.middle_name, s.last_name].filter(Boolean).join(' ')
const initials = (s: Student) => `${s.first_name?.[0] || ''}${s.last_name?.[0] || ''}`.toUpperCase()

export default function StudentsManagement() {
  const { staff } = useAuth()
  const navigate = useNavigate()
  const [students, setStudents] = useState<Student[]>([])
  const [classes, setClasses] = useState<ClassRow[]>([])
  const [years, setYears] = useState<YearRow[]>([])
  const [enrollments, setEnrollments] = useState<Enrollment[]>([])
  const [subjects, setSubjects] = useState<Subject[]>([])
  const [combinations, setCombinations] = useState<Combination[]>([])
  const [studentSubjectAssignments, setStudentSubjectAssignments] = useState<StudentSubjectAssignment[]>([])
  const [form, setForm] = useState(emptyForm)
  const [search, setSearch] = useState('')
  const [classFilter, setClassFilter] = useState('all')
  const [subjectFilter, setSubjectFilter] = useState('all')
  const [genderFilter, setGenderFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('active')
  const [sortBy, setSortBy] = useState<'name' | 'number' | 'class'>('name')
  const [editing, setEditing] = useState<Student | null>(null)
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [openForm, setOpenForm] = useState(false)

  const load = useCallback(async () => {
    setLoading(true); setError('')
    try {
      const [studentResult, classResult, yearResult, enrollmentResult, subjectResult, comboResult, studentSubjectResult] = await Promise.all([
        supabase.from('students').select('id,student_number,first_name,middle_name,last_name,gender,date_of_birth,guardian_name,guardian_phone,status').eq('branch_id', staff?.branch_id || ''),
        supabase.from('classes').select('id,name,level,academic_year_id').eq('branch_id', staff?.branch_id || '').order('name'),
        supabase.from('academic_years').select('id,name,is_current').order('name', { ascending: false }),
        supabase.from('student_enrollments').select('id,student_id,class_id,academic_year_id,status,combination_id').eq('branch_id', staff?.branch_id || ''),
        supabase.from('subjects').select('id,name,level,code').eq('branch_id', staff?.branch_id || '').order('name'),
        supabase.from('class_combinations').select('id,name,code,class_id').eq('branch_id', staff?.branch_id || ''),
        supabase.from('student_subjects').select('id,enrollment_id,subject_id,is_compulsory,status').eq('branch_id', staff?.branch_id || '').eq('status', 'active'),
      ])
      for (const r of [studentResult, classResult, yearResult, enrollmentResult, subjectResult, comboResult, studentSubjectResult]) {
        if (r.error) throw r.error
      }
      setStudents((studentResult.data || []) as Student[])
      setClasses((classResult.data || []) as ClassRow[])
      setYears((yearResult.data || []) as YearRow[])
      setEnrollments((enrollmentResult.data || []) as Enrollment[])
      setSubjects((subjectResult.data || []) as Subject[])
      setCombinations((comboResult.data || []) as Combination[])
      setStudentSubjectAssignments((studentSubjectResult.data || []) as StudentSubjectAssignment[])
    } catch (err) {
      setError(err && typeof err === 'object' && 'message' in err ? String((err as { message?: unknown }).message || 'Imeshindikana kupakia wanafunzi.') : 'Imeshindikana kupakia wanafunzi.')
    } finally { setLoading(false) }
  }, [staff?.branch_id])

  useEffect(() => { void load() }, [load])

  const classById = useMemo(() => new Map(classes.map(c => [c.id, c])), [classes])
  const comboById = useMemo(() => new Map(combinations.map(c => [c.id, c])), [combinations])
  const subjectById = useMemo(() => new Map(subjects.map(subject => [subject.id, subject])), [subjects])
  const activeYear = useMemo(() => years.find(y => y.is_current), [years])

  const levelOf = useMemo(() => {
    const n = (staff?.branch?.name || '').toLowerCase()
    if (n.includes('primary')) return 'primary'
    if (n.includes('secondary')) return 'secondary'
    if (n.includes('advance')) return 'advanced'
    return ''
  }, [staff?.branch?.name])

  const levelLabel = (name?: string) => {
    const n = (name || '').toLowerCase()
    if (n.includes('primary')) return 'Darasa'
    if (n.includes('secondary') || n.includes('advance')) return 'Kidato'
    return 'Darasa'
  }

  const countByClass = useMemo(() => {
    const m = new Map<string, number>()
    for (const e of enrollments) {
      if (e.status === 'active') m.set(e.class_id, (m.get(e.class_id) || 0) + 1)
    }
    return m
  }, [enrollments])

  const visibleStudents = useMemo(() => {
    let list = students.filter(s => {
      if (statusFilter === 'active' && s.status !== 'active') return false
      if (statusFilter === 'inactive' && s.status === 'active') return false
      if (genderFilter !== 'all' && s.gender !== genderFilter) return false
      if (search) {
        const q = search.toLowerCase()
        if (!fullName(s).toLowerCase().includes(q) && !s.student_number.toLowerCase().includes(q)) return false
      }
      const enrollment = enrollments.find(e => e.student_id === s.id)
      if (classFilter !== 'all' && enrollment?.class_id !== classFilter) return false
      if (subjectFilter !== 'all') {
        if (!enrollment || !studentSubjectAssignments.some(
          assignment => assignment.enrollment_id === enrollment.id && assignment.subject_id === subjectFilter && assignment.status === 'active'
        )) return false
      }
      return true
    })
    list = [...list].sort((a, b) => {
      if (sortBy === 'number') return a.student_number.localeCompare(b.student_number)
      if (sortBy === 'class') {
        const ea = enrollments.find(e => e.student_id === a.id); const eb = enrollments.find(e => e.student_id === b.id)
        return (classById.get(ea?.class_id || '')?.name || '').localeCompare(classById.get(eb?.class_id || '')?.name || '')
      }
      return fullName(a).localeCompare(fullName(b))
    })
    return list
  }, [students, enrollments, studentSubjectAssignments, search, classFilter, subjectFilter, genderFilter, statusFilter, sortBy, classById])

  const subjectsForLevel = useMemo(() => subjects.filter(s => !levelOf || s.level === levelOf), [subjects, levelOf])

  const exportCSV = () => {
    const headers = ['Namba', 'Jina', 'Jinsia', 'Darasa/Kidato', 'Mlezi', 'Simu', 'Hali']
    const rows = visibleStudents.map(s => {
      const e = enrollments.find(x => x.student_id === s.id)
      const cls = e ? classById.get(e.class_id) : null
      return [s.student_number, fullName(s), s.gender, cls?.name || '', s.guardian_name || '', s.guardian_phone || '', s.status]
    })
    const csv = [headers, ...rows].map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a'); a.href = url; a.download = `wanafunzi-${new Date().toISOString().slice(0,10)}.csv`; a.click()
    URL.revokeObjectURL(url)
  }

  const resetForm = () => { setForm(emptyForm); setEditing(null); setOpenForm(false) }

  const startEdit = (student: Student) => {
    const e = enrollments.find(x => x.student_id === student.id)
    setForm({
      student_number: student.student_number, first_name: student.first_name,
      middle_name: student.middle_name || '', last_name: student.last_name,
      gender: student.gender, date_of_birth: student.date_of_birth || '',
      guardian_name: student.guardian_name || '', guardian_phone: student.guardian_phone || '',
      class_id: e?.class_id || '', academic_year_id: e?.academic_year_id || '',
    })
    setEditing(student); setOpenForm(true); setError('')
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setError(''); setNotice('')
    try {
      const studentPayload = {
        student_number: form.student_number.trim(), first_name: form.first_name.trim(),
        middle_name: form.middle_name.trim() || null, last_name: form.last_name.trim(),
        gender: form.gender, date_of_birth: form.date_of_birth || null,
        guardian_name: form.guardian_name.trim() || null, guardian_phone: form.guardian_phone.trim() || null,
        branch_id: staff?.branch_id,
      }
      if (form.class_id && !form.academic_year_id) throw new Error('Chagua mwaka wa masomo.')
      if (editing) {
        const { error: ue } = await supabase.from('students').update(studentPayload).eq('id', editing.id)
        if (ue) throw ue
        if (form.class_id && form.academic_year_id) {
          const enrollment = enrollments.find(x => x.student_id === editing.id)
          if (enrollment) {
            const { error: ee } = await supabase.from('student_enrollments')
              .update({ class_id: form.class_id, academic_year_id: form.academic_year_id }).eq('id', enrollment.id)
            if (ee) throw ee
          } else {
            const { error: ee } = await supabase.from('student_enrollments')
              .insert({ student_id: editing.id, class_id: form.class_id, academic_year_id: form.academic_year_id, status: 'active', branch_id: staff?.branch_id })
            if (ee) throw ee
          }
        }
        setNotice('Taarifa zimehifadhiwa.')
      } else {
        const { data: created, error: ce } = await supabase.from('students').insert(studentPayload).select('id').single()
        if (ce || !created) throw ce || new Error('Imeshindikana kusajili.')
        if (form.class_id && form.academic_year_id) {
          const { error: ee } = await supabase.from('student_enrollments').insert({
            student_id: created.id, class_id: form.class_id, academic_year_id: form.academic_year_id, status: 'active', branch_id: staff?.branch_id,
          })
          if (ee) { await supabase.from('students').delete().eq('id', created.id); throw ee }
        }
        setNotice('Mwanafunzi amesajiliwa.')
      }
      resetForm(); await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Imeshindikana kuhifadhi.')
    } finally { setBusy(false) }
  }

  const toggleStatus = async (student: Student) => {
    const next = student.status === 'active' ? 'inactive' : 'active'
    setBusy(true); setError('')
    try {
      const { error: ue } = await supabase.from('students').update({ status: next }).eq('id', student.id)
      if (ue) throw ue
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Imeshindikana kubadilisha hali.')
    } finally { setBusy(false) }
  }

  return (
    <AppLayout>
      <main className="mx-auto max-w-7xl space-y-6 pb-8">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[.16em] text-blue-700">Usimamizi wa shule / Tawi</p>
            <h1 className="mt-2 text-3xl font-black tracking-tight text-slate-900">Wanafunzi</h1>
            <p className="mt-1 text-sm text-slate-500">Orodha ya wanafunzi wa shule na tawi lako.</p>
          </div>
          <div className="flex gap-2">
            <button onClick={exportCSV} className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-slate-700 hover:bg-slate-50">⬇ CSV</button>
            <button onClick={() => navigate('/dashboard/student-registration')}
              className="rounded-xl bg-blue-700 px-5 py-3 text-sm font-bold text-white shadow-sm hover:bg-blue-800">+ Sajili</button>
          </div>
        </header>

        {(error || notice) && <div role="status" className={`rounded-xl border px-4 py-3 text-sm ${error ? 'border-red-200 bg-red-50 text-red-700' : 'border-emerald-200 bg-emerald-50 text-emerald-800'}`}>{error || notice}</div>}

        {openForm && <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="font-bold text-slate-900">{editing ? 'Hariri taarifa' : 'Usajili wa mwanafunzi'}</h2>
            <button type="button" onClick={resetForm} className="text-sm font-semibold text-slate-500">Funga</button>
          </div>
          <form onSubmit={submit} className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <label className="text-sm font-semibold text-slate-700">Namba ya mwanafunzi
              <input required value={form.student_number} onChange={e=>setForm({...form,student_number:e.target.value})} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-3 font-normal" placeholder="SH/2027/001"/>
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
            <label className="text-sm font-semibold text-slate-700">Mlezi
              <input value={form.guardian_name} onChange={e=>setForm({...form,guardian_name:e.target.value})} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-3 font-normal"/>
            </label>
            <label className="text-sm font-semibold text-slate-700">Simu ya mlezi
              <input type="tel" value={form.guardian_phone} onChange={e=>setForm({...form,guardian_phone:e.target.value})} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-3 font-normal"/>
            </label>
            <label className="text-sm font-semibold text-slate-700">{levelLabel(staff?.branch?.name)}
              <select value={form.class_id} onChange={e=>setForm({...form,class_id:e.target.value})} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-3 font-normal">
                <option value="">Chagua</option>
                {classes.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label>
            <label className="text-sm font-semibold text-slate-700">Mwaka wa masomo
              <select value={form.academic_year_id} onChange={e=>setForm({...form,academic_year_id:e.target.value})} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-3 font-normal">
                <option value="">Chagua mwaka</option>
                {years.map(item=><option key={item.id} value={item.id}>{item.name}{item.is_current?' · Mwaka wa sasa':''}</option>)}
              </select>
            </label>
            <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-3">
              <button disabled={busy} className="rounded-xl bg-blue-700 px-5 py-3 text-sm font-bold text-white disabled:opacity-50">{busy?'Inahifadhi…':'Hifadhi'}</button>
              <button type="button" onClick={resetForm} className="rounded-xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-600">Ghairi</button>
            </div>
          </form>
        </section>}

        <section className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto_auto_auto_auto_auto]">
          <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Tafuta jina au namba…" className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm"/>
          <select value={classFilter} onChange={e=>setClassFilter(e.target.value)} className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm">
            <option value="all">{levelLabel(staff?.branch?.name)} yote</option>
            {classes.map(item=><option key={item.id} value={item.id}>{item.name} ({countByClass.get(item.id) || 0})</option>)}
          </select>
          <select value={subjectFilter} onChange={e=>setSubjectFilter(e.target.value)} className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm">
            <option value="all">Somo lolote</option>
            {subjectsForLevel.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <select value={genderFilter} onChange={e=>setGenderFilter(e.target.value)} className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm">
            <option value="all">Jinsia zote</option>
            <option value="male">Mwanaume</option>
            <option value="female">Mwanamke</option>
          </select>
          <select value={statusFilter} onChange={e=>setStatusFilter(e.target.value)} className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm">
            <option value="active">Active</option>
            <option value="inactive">Archived</option>
            <option value="all">Wote</option>
          </select>
          <select value={sortBy} onChange={e=>setSortBy(e.target.value as any)} className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm">
            <option value="name">Panga: Jina</option>
            <option value="number">Panga: Namba</option>
            <option value="class">Panga: Darasa</option>
          </select>
        </section>

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div><h2 className="font-bold text-slate-900">Orodha ya wanafunzi</h2><p className="text-xs text-slate-500">{loading?'Inapakia…':visibleStudents.length+' wanafunzi'}</p></div>
            <button onClick={()=>void load()} className="text-sm font-semibold text-blue-700">Sasisha</button>
          </div>
          {loading ? <p className="p-6 text-sm text-slate-500">Inapakia…</p> : visibleStudents.length === 0 ? <p className="p-8 text-center text-sm text-slate-500">Hakuna wanafunzi.</p> :
            <div className="overflow-x-auto"><table className="w-full min-w-[900px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr><th className="px-5 py-3">Namba</th><th className="px-5 py-3">Jina</th><th className="px-5 py-3">{levelLabel(staff?.branch?.name)}</th><th className="px-5 py-3">Masomo/Combination</th><th className="px-5 py-3">Mlezi</th><th className="px-5 py-3">Hali</th><th className="px-5 py-3">Vitendo</th></tr>
              </thead>
              <tbody>{visibleStudents.map(student=>{
                const e = enrollments.find(item=>item.student_id===student.id)
                const cls = e ? classById.get(e.class_id) : null
                const combo = e?.combination_id ? comboById.get(e.combination_id) : null
                const lvl = cls?.level || ''
                const assignedSubjects = e ? studentSubjectAssignments.filter(item => item.enrollment_id === e.id && item.status === 'active').map(item => subjectById.get(item.subject_id)).filter(Boolean) : []
                const genderColor = student.gender === 'male' ? 'bg-blue-100 text-blue-700' : student.gender === 'female' ? 'bg-pink-100 text-pink-700' : 'bg-slate-100 text-slate-600'
                return <tr key={student.id} className="border-t border-slate-100">
                  <td className="px-5 py-3 font-semibold text-slate-800">{student.student_number}</td>
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-3">
                      <div className={`flex h-10 w-10 items-center justify-center rounded-full text-xs font-bold ${genderColor}`}>{initials(student)}</div>
                      <div><b>{fullName(student)}</b><small className="block text-slate-400">{student.gender==='male'?'Mwanaume':student.gender==='female'?'Mwanamke':'—'}</small></div>
                    </div>
                  </td>
                  <td className="px-5 py-3">{cls?.name||'—'}<small className="block text-slate-400">{cls?.level||''}</small></td>
                  <td className="px-5 py-3">
                    <div className="flex flex-wrap gap-1">
                      {lvl === 'advanced' && combo && <span className="rounded-lg bg-violet-100 px-2 py-1 text-[10px] font-bold text-violet-800">{combo.code}</span>}
                      {assignedSubjects.map(s=><span key={s!.id} className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">{s!.code || s!.name}</span>)}
                      {!assignedSubjects.length && !combo && <span className="text-xs text-slate-400">Hakuna masomo</span>}
                    </div>
                  </td>
                  <td className="px-5 py-3">{student.guardian_name||'—'}<small className="block text-slate-400">{student.guardian_phone||''}</small></td>
                  <td className="px-5 py-3">{student.status==='active'?'Active':'Archived'}</td>
                  <td className="px-5 py-3"><div className="flex gap-2"><button onClick={()=>startEdit(student)} className="text-xs font-bold text-blue-700">Hariri</button><button disabled={busy} onClick={()=>void toggleStatus(student)} className="text-xs font-bold text-rose-600">{student.status==='active'?'Archive':'Washa'}</button></div></td>
                </tr>
              })}</tbody>
            </table></div>
          }
        </section>
      </main>
    </AppLayout>
  )
}
