import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react'
import AppLayout from '../components/layout/AppLayout'
import { supabase } from '../lib/supabase'

type ClassRow = { id: string; name: string; level: string }
type Subject = { id: string; name: string; level: string }
type Teacher = { id: string; first_name: string; last_name: string }
type Entry = {
  id: string
  class_id: string
  subject_id: string
  teacher_id: string | null
  day_of_week: number
  starts_at: string
  ends_at: string
  room: string | null
}
const days = [
  [1, 'Jumatatu'], [2, 'Jumanne'], [3, 'Jumatano'],
  [4, 'Alhamisi'], [5, 'Ijumaa'], [6, 'Jumamosi'],
] as const

const emptyForm = { class_id: '', subject_id: '', teacher_id: '', day_of_week: '1', starts_at: '08:00', ends_at: '09:00', room: '' }

export default function TimetableManagement() {
  const [classes, setClasses] = useState<ClassRow[]>([])
  const [subjects, setSubjects] = useState<Subject[]>([])
  const [teachers, setTeachers] = useState<Teacher[]>([])
  const [entries, setEntries] = useState<Entry[]>([])
  const [form, setForm] = useState(emptyForm)
  const [editing, setEditing] = useState('')
  const [classFilter, setClassFilter] = useState('all')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const selectedClass = classes.find(item => item.id === form.class_id)
  const offeredSubjects = useMemo(
    () => subjects.filter(item => !selectedClass || item.level === selectedClass.level),
    [subjects, selectedClass?.level],
  )
  const visibleEntries = useMemo(
    () => entries.filter(item => classFilter === 'all' || item.class_id === classFilter)
      .sort((a,b)=>a.day_of_week-b.day_of_week || a.starts_at.localeCompare(b.starts_at)),
    [entries,classFilter],
  )

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [classResult, subjectResult, teacherResult, entryResult] = await Promise.all([
        supabase.from('classes').select('id,name,level').order('name'),
        supabase.from('subjects').select('id,name,level').eq('is_offered', true).order('name'),
        supabase.from('teachers').select('id,first_name,last_name').eq('status','active').order('first_name'),
        supabase.from('timetable_entries').select('id,class_id,subject_id,teacher_id,day_of_week,starts_at,ends_at,room').limit(5000),
      ])
      for (const result of [classResult,subjectResult,teacherResult,entryResult]) if(result.error) throw result.error
      setClasses((classResult.data||[]) as ClassRow[])
      setSubjects((subjectResult.data||[]) as Subject[])
      setTeachers((teacherResult.data||[]) as Teacher[])
      setEntries((entryResult.data||[]) as Entry[])
    } catch(err) {
      setError(err instanceof Error?err.message:'Imeshindikana kupakia ratiba za tawi hili.')
    } finally { setLoading(false) }
  },[])

  useEffect(()=>{void load()},[load])

  const reset = () => { setForm(emptyForm); setEditing(''); setError('') }

  const edit = (item: Entry) => {
    setEditing(item.id)
    setForm({
      class_id:item.class_id,subject_id:item.subject_id,teacher_id:item.teacher_id||'',
      day_of_week:String(item.day_of_week),starts_at:String(item.starts_at).slice(0,5),
      ends_at:String(item.ends_at).slice(0,5),room:item.room||'',
    })
    setError('')
  }

  const save = async(event:FormEvent) => {
    event.preventDefault()
    setError('');setNotice('')
    if(!form.class_id||!form.subject_id){setError('Chagua darasa na somo.');return}
    if(form.ends_at<=form.starts_at){setError('Muda wa kumaliza lazima uwe baada ya muda wa kuanza.');return}
    setBusy(true)
    try {
      const payload={
        class_id:form.class_id,subject_id:form.subject_id,teacher_id:form.teacher_id||null,
        day_of_week:Number(form.day_of_week),starts_at:form.starts_at,ends_at:form.ends_at,room:form.room.trim()||null,
      }
      const result=editing
        ? await supabase.from('timetable_entries').update(payload).eq('id',editing)
        : await supabase.from('timetable_entries').insert(payload)
      if(result.error) throw result.error
      setNotice(editing?'Kipindi cha ratiba kimesasishwa.':'Kipindi cha ratiba kimeongezwa.')
      reset()
      await load()
    } catch(err) {
      setError(err instanceof Error?err.message:'Imeshindikana kuhifadhi kipindi cha ratiba.')
    } finally {setBusy(false)}
  }

  const remove = async(item:Entry) => {
    setBusy(true);setError('');setNotice('')
    try {
      const {error:deleteError}=await supabase.from('timetable_entries').delete().eq('id',item.id)
      if(deleteError) throw deleteError
      setNotice('Kipindi kimeondolewa kwenye ratiba.')
      await load()
    } catch(err) {setError(err instanceof Error?err.message:'Imeshindikana kufuta kipindi.')}
    finally {setBusy(false)}
  }

  const className=(id:string)=>classes.find(item=>item.id===id)?.name||'Darasa'
  const subjectName=(id:string)=>subjects.find(item=>item.id===id)?.name||'Somo'
  const teacherName=(id:string|null)=>{
    const item=teachers.find(value=>value.id===id)
    return item?[item.first_name,item.last_name].filter(Boolean).join(' '):'Haijapangiwa'
  }

  return (
    <AppLayout>
      <main className="mx-auto max-w-7xl space-y-5 pb-8">
        <header className="rounded-2xl bg-slate-950 p-6 text-white">
          <p className="text-xs font-bold uppercase tracking-[.18em] text-cyan-200">ShuleHub · Timetable</p>
          <h1 className="mt-2 text-2xl font-black">Ratiba za Masomo</h1>
          <p className="mt-1 text-sm text-slate-300">Ratiba huwekwa ndani ya shule na tawi lililounganishwa na akaunti hii.</p>
        </header>
        {(error||notice)&&<div role="status" className={`rounded-xl border px-4 py-3 text-sm ${error?'border-red-200 bg-red-50 text-red-700':'border-emerald-200 bg-emerald-50 text-emerald-800'}`}>{error||notice}</div>}

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="mb-4 font-bold text-slate-900">{editing?'Hariri kipindi':'Ongeza kipindi cha ratiba'}</h2>
          <form onSubmit={save} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="text-sm font-semibold text-slate-700">Darasa
              <select required value={form.class_id} onChange={e=>setForm({...form,class_id:e.target.value,subject_id:''})} className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 font-normal"><option value="">Chagua darasa</option>{classes.map(item=><option key={item.id} value={item.id}>{item.name} · {item.level}</option>)}</select>
            </label>
            <label className="text-sm font-semibold text-slate-700">Somo
              <select required value={form.subject_id} onChange={e=>setForm({...form,subject_id:e.target.value})} className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 font-normal"><option value="">Chagua somo</option>{offeredSubjects.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select>
            </label>
            <label className="text-sm font-semibold text-slate-700">Mwalimu (hiari)
              <select value={form.teacher_id} onChange={e=>setForm({...form,teacher_id:e.target.value})} className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 font-normal"><option value="">Haijapangiwa</option>{teachers.map(item=><option key={item.id} value={item.id}>{item.first_name} {item.last_name}</option>)}</select>
            </label>
            <label className="text-sm font-semibold text-slate-700">Siku
              <select value={form.day_of_week} onChange={e=>setForm({...form,day_of_week:e.target.value})} className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 font-normal">{days.map(([value,label])=><option key={value} value={value}>{label}</option>)}</select>
            </label>
            <label className="text-sm font-semibold text-slate-700">Muda wa kuanza
              <input required type="time" value={form.starts_at} onChange={e=>setForm({...form,starts_at:e.target.value})} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-3 font-normal"/>
            </label>
            <label className="text-sm font-semibold text-slate-700">Muda wa kumaliza
              <input required type="time" value={form.ends_at} onChange={e=>setForm({...form,ends_at:e.target.value})} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-3 font-normal"/>
            </label>
            <label className="text-sm font-semibold text-slate-700">Chumba
              <input value={form.room} onChange={e=>setForm({...form,room:e.target.value})} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-3 font-normal" placeholder="Mf. B2"/>
            </label>
            <div className="flex items-end gap-2">
              <button disabled={busy} className="flex-1 rounded-xl bg-blue-700 px-4 py-3 text-sm font-bold text-white disabled:opacity-50">{busy?'Inahifadhi…':editing?'Sasisha':'Hifadhi'}</button>
              {editing&&<button type="button" onClick={reset} className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-600">Ghairi</button>}
            </div>
          </form>
          {form.teacher_id&&form.class_id&&form.subject_id&&<p className="mt-3 text-xs text-slate-500">Mwalimu lazima awe amepangiwa somo hili kwenye darasa hili. Mfumo utathibitisha kabla ya kuhifadhi.</p>}
        </section>

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div><h2 className="font-bold text-slate-900">Ratiba iliyopo</h2><p className="text-xs text-slate-500">{visibleEntries.length} vipindi</p></div>
            <select value={classFilter} onChange={e=>setClassFilter(e.target.value)} className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm"><option value="all">Madarasa yote</option>{classes.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select>
          </div>
          {loading?<p className="p-6 text-sm text-slate-500">Inapakia ratiba…</p>:visibleEntries.length===0?<p className="p-8 text-center text-sm text-slate-500">Bado hakuna kipindi cha ratiba katika tawi hili.</p>:<div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-5 py-3">Siku</th><th className="px-5 py-3">Muda</th><th className="px-5 py-3">Darasa</th><th className="px-5 py-3">Somo</th><th className="px-5 py-3">Mwalimu</th><th className="px-5 py-3">Chumba</th><th className="px-5 py-3">Vitendo</th></tr></thead><tbody>{visibleEntries.map(item=><tr key={item.id} className="border-t border-slate-100"><td className="px-5 py-3">{days.find(day=>day[0]===item.day_of_week)?.[1]||item.day_of_week}</td><td className="px-5 py-3 font-semibold">{String(item.starts_at).slice(0,5)}–{String(item.ends_at).slice(0,5)}</td><td className="px-5 py-3">{className(item.class_id)}</td><td className="px-5 py-3">{subjectName(item.subject_id)}</td><td className="px-5 py-3">{teacherName(item.teacher_id)}</td><td className="px-5 py-3">{item.room||'—'}</td><td className="px-5 py-3"><div className="flex gap-3"><button onClick={()=>edit(item)} className="text-xs font-bold text-blue-700">Hariri</button><button disabled={busy} onClick={()=>void remove(item)} className="text-xs font-bold text-rose-600">Futa</button></div></td></tr>)}</tbody></table></div>}
        </section>
      </main>
    </AppLayout>
  )
}
