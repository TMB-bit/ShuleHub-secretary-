import { ChangeEvent, useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import * as XLSX from 'xlsx'
import AppLayout from '../components/layout/AppLayout'
import { supabase } from '../lib/supabase'

type Level = 'primary' | 'secondary' | 'advanced'
type ClassRow = { id: string; name: string; level: Level; academic_year_id: string | null }
type Subject = { id: string; name: string; code: string | null; level: Level; is_compulsory: boolean; is_offered: boolean; subject_kind: string }
type YearRow = { id: string; name: string; is_current: boolean }
type Combination = { id: string; class_id: string; academic_year_id: string; name: string; code: string }
type CombinationSubject = { combination_id: string; subject_id: string; class_id: string; academic_year_id: string }
type Bootstrap = {
  level: Level; branch_name: string; classes: ClassRow[]; subjects: Subject[]
  years: YearRow[]; combinations: Combination[]; combination_subjects: CombinationSubject[]
  allowed_subject_ids?: string[] | null
}
type PreviewRow = { rowNumber: number; name: string; gender: string; className: string; subjects: string; valid: boolean }
type ImportRecord = { name: string; gender: string; class_id: string; subject_ids: string[]; combination_id: string | null }
type LearnerSubject = { id: string; name: string; code: string | null; assignment_id: string; is_compulsory: boolean }
type Learner = { id: string; student_number: string; name: string; gender: string; class_id: string; class_name: string; subjects: LearnerSubject[] }
type HistoryRow = { id: string; action: 'added' | 'removed'; source: string; created_at: string; subject: { name: string; code: string | null } | null; actor: string }

const levelNames: Record<Level, string> = { primary: 'Primary', secondary: 'Secondary', advanced: 'Advanced' }
const clean = (v: unknown) => String(v ?? '').trim().replace(/\s+/g, ' ')
const norm = (v: unknown) => clean(v).normalize('NFKC').toLocaleLowerCase('en')
const ticked = (v: unknown) => ['✓', '✔', '☑', 'x', 'yes', 'y', '1', 'true', 'ndiyo', 'ndio'].includes(clean(v).toLowerCase())
const genderValue = (value: unknown) => {
  const v = norm(value)
  if (['m', 'male', 'mwanaume', 'mvulana', 'boy'].includes(v)) return 'male'
  if (['f', 'female', 'mwanamke', 'msichana', 'girl'].includes(v)) return 'female'
  if (['other', 'nyingine'].includes(v)) return 'other'
  return ''
}
const fullNameFromExcel = (row: Record<string, unknown>) => clean(row['Jina'] ?? row['Name'] ?? row['Full Name'] ?? row['Student Name'])
const headerValue = (row: Record<string, unknown>, names: string[]) => {
  const target = names.map(norm)
  const key = Object.keys(row).find((x) => target.includes(norm(x)))
  return key ? row[key] : ''
}
const errorText = (error: any) => {
  const message = error?.message || error?.details || error?.hint
  return typeof message === 'string' ? message : 'Ombi halijakamilika. Jaribu tena.'
}

export default function StudentRegistration() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [data, setData] = useState<Bootstrap | null>(null)
  const [loading, setLoading] = useState(true)
  const [pageError, setPageError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [tab, setTab] = useState(searchParams.get('tab') === 'manage' ? 'manage' : 'base')
  const [preview, setPreview] = useState<PreviewRow[]>([])
  const [records, setRecords] = useState<ImportRecord[]>([])
  const [validationErrors, setValidationErrors] = useState<string[]>([])
  const [selectedFile, setSelectedFile] = useState('')
  const [optionalSubjectId, setOptionalSubjectId] = useState('')
  const [optionalNames, setOptionalNames] = useState<string[]>([])
  const [optionalResult, setOptionalResult] = useState<{ added: number; failed: number; outcomes: { name: string; status: string; message: string }[] } | null>(null)
  const [search, setSearch] = useState('')
  const [learners, setLearners] = useState<Learner[]>([])
  const [selectedLearner, setSelectedLearner] = useState<Learner | null>(null)
  const [manageSubjectId, setManageSubjectId] = useState('')
  const [history, setHistory] = useState<HistoryRow[]>([])
  const [showHistory, setShowHistory] = useState(false)

  const invoke = useCallback(async (body: Record<string, unknown>) => {
    const { data: result, error } = await supabase.functions.invoke('student-registration', { body })
    if (error) {
      let message = error.message || 'Imeshindikana kuwasiliana na huduma ya usajili.'
      try {
        const response = (error as any).context
        if (response && typeof response.json === 'function') {
          const payload = await response.json()
          if (payload?.error) message = payload.error
        }
      } catch { /* use the original error */ }
      throw new Error(message)
    }
    if (result?.error) throw new Error(result.error)
    return result
  }, [])

  const loadBootstrap = useCallback(async () => {
    setLoading(true)
    setPageError('')
    try {
      const result = await invoke({ action: 'bootstrap' }) as Bootstrap
      setData(result)
      const firstOptional = result.subjects.find((s) => !s.is_compulsory)?.id || ''
      setOptionalSubjectId((current) => current || firstOptional)
    } catch (error) {
      setPageError(errorText(error))
    } finally {
      setLoading(false)
    }
  }, [invoke])

  useEffect(() => { void loadBootstrap() }, [loadBootstrap])

  useEffect(() => {
    const requested = searchParams.get('tab')
    if (requested === 'manage' || requested === 'base' || requested === 'matrix' || requested === 'optional') setTab(requested)
  }, [searchParams])

  const classes = data?.classes ?? []
  const subjects = data?.subjects ?? []
  const compulsory = subjects.filter((s) => s.is_compulsory)
  const activeYear = data?.years.find((year) => year.is_current)
  const activeOptionalSubjects = useMemo(() => {
    const inAdvancedCombination = new Set((data?.combination_subjects ?? []).map((item) => item.subject_id))
    return subjects.filter((subject) => !subject.is_compulsory && !(data?.level === 'advanced' && inAdvancedCombination.has(subject.id)) && (data?.allowed_subject_ids == null || data.allowed_subject_ids.includes(subject.id)))
  }, [data, subjects])

  const switchTab = (next: string) => {
    setTab(next)
    setPreview([])
    setRecords([])
    setValidationErrors([])
    setSelectedFile('')
    setNotice('')
    setPageError('')
    setSearchParams(next === 'base' ? {} : { tab: next })
  }

  const downloadTemplate = (kind: 'base' | 'optional' | 'matrix') => {
    if (!data) return
    let rows: Record<string, unknown>[]
    let filename: string
    if (kind === 'optional') {
      rows = [{ Jina: 'Asha Juma' }, { Jina: 'Baraka John' }]
      filename = 'template-masomo-ya-hiari.xlsx'
    } else if (kind === 'matrix') {
      const headers = ['Jina', 'Jinsia', 'Darasa', ...subjects.map((s) => s.code || s.name)]
      const sample: Record<string, unknown> = { Jina: 'Asha Juma', Jinsia: 'M', Darasa: classes[0]?.name || '' }
      subjects.forEach((s) => { sample[s.code || s.name] = '' })
      rows = [sample]
      filename = 'template-usajili-wa-tiki.xlsx'
      const sheet = XLSX.utils.json_to_sheet(rows, { header: headers })
      const book = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(book, sheet, 'Wanafunzi')
      XLSX.writeFile(book, filename)
      return
    } else {
      rows = [
        { Jina: 'Asha Juma', Jinsia: 'M', Darasa: classes[0]?.name || '', Masomo: data.level === 'advanced' ? (data.combinations[0]?.code || '') : '' },
        { Jina: 'Baraka John', Jinsia: 'F', Darasa: classes[0]?.name || '', Masomo: '' },
      ]
      filename = 'template-usajili-wa-msingi.xlsx'
    }
    const book = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(rows), 'Wanafunzi')
    XLSX.writeFile(book, filename)
  }

  const readFirstSheet = async (file: File) => {
    const bytes = await file.arrayBuffer()
    const workbook = XLSX.read(bytes, { type: 'array' })
    const first = workbook.SheetNames[0]
    if (!first) throw new Error('Excel haina sheet yenye taarifa.')
    return XLSX.utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets[first], { defval: '', raw: false })
  }

  const mapStudentRows = (rows: Record<string, unknown>[], kind: 'base' | 'matrix') => {
    const errors: string[] = []
    const parsed: ImportRecord[] = []
    const previews: PreviewRow[] = []
    const seen = new Set<string>()
    const classMap = new Map(classes.map((c) => [norm(c.name), c]))
    const subjectMap = new Map<string, Subject>()
    subjects.forEach((subject) => {
      subjectMap.set(norm(subject.name), subject)
      if (subject.code) subjectMap.set(norm(subject.code), subject)
    })
    const subjectHeaderKeys = new Set(subjects.map((s) => norm(s.code || s.name)))

    rows.forEach((row, index) => {
      const rowNumber = index + 2
      const name = fullNameFromExcel(row)
      const gender = genderValue(headerValue(row, ['Jinsia', 'Gender', 'Sex']))
      const className = clean(headerValue(row, ['Darasa', 'Class', 'Kidato', 'Form', 'Standard']))
      const classRow = classMap.get(norm(className))
      const rowErrors: string[] = []
      if (!name || name.length < 2) rowErrors.push('Jina halijajazwa.')
      if (!gender) rowErrors.push('Jinsia lazima iwe M au F (au Male/Female).')
      if (!classRow) rowErrors.push('Darasa halitambuliki: ' + (className || 'halijajazwa') + '.')
      if (classRow && classRow.level !== data?.level) rowErrors.push('Darasa halilingani na ngazi ya Secretary.')
      const duplicateKey = norm(name) + '|' + (classRow?.id || norm(className))
      if (name && seen.has(duplicateKey)) rowErrors.push('Jina hili limejirudia kwenye darasa hili ndani ya Excel.')
      if (name) seen.add(duplicateKey)

      const requestedSubjects: string[] = []
      const combinationTokens: string[] = []
      if (kind === 'base') {
        const rawSubjects = clean(headerValue(row, ['Masomo', 'Subjects', 'Combination']))
        if (rawSubjects) {
          rawSubjects.split(/[;,|]/).map(clean).filter(Boolean).forEach((token) => {
            const combination = data?.combinations.find((c) => norm(c.code) === norm(token) || norm(c.name) === norm(token))
            if (combination) combinationTokens.push(combination.id)
            else {
              const subject = subjectMap.get(norm(token))
              if (!subject) rowErrors.push('Somo/Combination halitambuliki: ' + token + '.')
              else if (classRow && subject.level !== classRow.level) rowErrors.push('Somo ' + token + ' si la ngazi hii.')
              else requestedSubjects.push(subject.id)
            }
          })
        }
      } else {
        Object.keys(row).forEach((header) => {
          const subject = subjectMap.get(norm(header))
          if (subject && ticked(row[header])) requestedSubjects.push(subject.id)
          else if (!subject && ticked(row[header]) && !['jina', 'name', 'jinsia', 'gender', 'sex', 'darasa', 'class', 'kidato', 'form', 'standard'].includes(norm(header))) {
            rowErrors.push('Safu ya somo halitambuliki: ' + header + '.')
          }
        })
      }

      let combinationId: string | null = combinationTokens[0] || null
      if (combinationTokens.length > 1) rowErrors.push('Chagua Combination moja tu kwa mwanafunzi.')
      if (classRow && data?.level === 'advanced') {
        const yearId = classRow.academic_year_id || activeYear?.id
        const combos = data.combinations.filter((c) => c.class_id === classRow.id && c.academic_year_id === yearId)
        const combinationIds = new Set(combos.map((c) => c.id))
        if (combinationId && !combinationIds.has(combinationId)) rowErrors.push('Combination haijawekwa kwa darasa na mwaka huu.')
        if (!combinationId) {
          const selected = new Set(requestedSubjects)
          const inferred = combos.filter((combo) => {
            const ids = data.combination_subjects.filter((cs) => cs.combination_id === combo.id).map((cs) => cs.subject_id)
            return ids.length > 0 && ids.every((id) => selected.has(id))
          })
          if (inferred.length === 1) combinationId = inferred[0].id
          else if (combos.length === 1) combinationId = combos[0].id
          else rowErrors.push('Chagua Combination kwa kuandika code/jina lake kwenye Masomo au tia tiki masomo yake yote.')
        }
      } else if (combinationId && classRow && data?.level !== 'advanced') {
        rowErrors.push('Combination inatumika kwa Advanced pekee.')
      }

      if (combinationId && classRow) {
        const comboSubjects = data?.combination_subjects.filter((cs) => cs.combination_id === combinationId).map((cs) => cs.subject_id) ?? []
        comboSubjects.forEach((id) => requestedSubjects.push(id))
      }
      const subjectIds = [...new Set(requestedSubjects)]
      const previewSubjectNames = subjectIds.map((id) => subjects.find((s) => s.id === id)?.code || subjects.find((s) => s.id === id)?.name || id)
      const valid = rowErrors.length === 0
      rowErrors.forEach((message) => errors.push('Mstari ' + rowNumber + ': ' + message))
      previews.push({
        rowNumber, name, gender: gender === 'male' ? 'Mwanaume' : gender === 'female' ? 'Mwanamke' : '—',
        className, subjects: previewSubjectNames.join(', ') || (data?.level === 'advanced' ? (data.combinations.find((c) => c.id === combinationId)?.code || 'Combination') : 'Masomo ya lazima yataongezwa'),
        valid,
      })
      if (valid && classRow) parsed.push({ name, gender, class_id: classRow.id, subject_ids: subjectIds, combination_id: combinationId })
    })
    return { errors, parsed, previews }
  }

  const handleBaseFile = async (event: ChangeEvent<HTMLInputElement>, kind: 'base' | 'matrix') => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setBusy(true)
    setPageError('')
    setNotice('')
    setOptionalResult(null)
    try {
      const rows = await readFirstSheet(file)
      if (!rows.length) throw new Error('Excel haina wanafunzi.')
      const result = mapStudentRows(rows, kind)
      setPreview(result.previews)
      setRecords(result.parsed)
      setValidationErrors(result.errors)
      setSelectedFile(file.name)
      if (!result.errors.length) setNotice('Uhakiki umekamilika. Hakuna kosa lililopatikana.')
    } catch (error) {
      setPageError(errorText(error))
      setPreview([])
      setRecords([])
      setValidationErrors([])
    } finally {
      setBusy(false)
    }
  }

  const importBase = async () => {
    if (!records.length || validationErrors.length) return
    setBusy(true)
    setPageError('')
    setNotice('')
    try {
      const result = await invoke({ action: tab === 'matrix' ? 'matrix-import' : 'base-import', records })
      setNotice('Usajili umekamilika: wanafunzi ' + result.created + ' wamehifadhiwa pamoja na masomo yao.')
      setPreview([])
      setRecords([])
      setValidationErrors([])
      setSelectedFile('')
      await loadBootstrap()
    } catch (error) {
      setPageError(errorText(error))
    } finally {
      setBusy(false)
    }
  }

  const handleOptionalFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setBusy(true)
    setPageError('')
    setNotice('')
    setOptionalResult(null)
    try {
      const rows = await readFirstSheet(file)
      const names = rows.map((row) => fullNameFromExcel(row)).filter(Boolean)
      const missing = rows.length - names.length
      if (!names.length) throw new Error('Hakuna majina yaliyopatikana. Excel iwe na safu ya Jina pekee.')
      if (missing) throw new Error('Kuna mistari ' + missing + ' isiyo na jina. Rekebisha Excel kisha pakia tena.')
      if (!optionalSubjectId) throw new Error('Chagua somo la hiari kwanza.')
      setOptionalNames(names)
      setSelectedFile(file.name)
    } catch (error) {
      setPageError(errorText(error))
      setOptionalNames([])
    } finally {
      setBusy(false)
    }
  }

  const importOptional = async () => {
    if (!optionalNames.length || !optionalSubjectId) return
    setBusy(true)
    setPageError('')
    setNotice('')
    try {
      const result = await invoke({ action: 'optional-import', subject_id: optionalSubjectId, names: optionalNames })
      setOptionalResult(result)
      setNotice('Upakiaji umekamilika: walioongezewa somo ' + result.added + '; wenye makosa ' + result.failed + '.')
      setOptionalNames([])
      setSelectedFile('')
    } catch (error) {
      setPageError(errorText(error))
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    let active = true
    const timer = window.setTimeout(async () => {
      if (tab !== 'manage' || search.trim().length < 2) {
        if (active) setLearners([])
        return
      }
      try {
        const result = await invoke({ action: 'search-students', query: search })
        if (active) setLearners(result.students ?? [])
      } catch (error) {
        if (active) setPageError(errorText(error))
      }
    }, 300)
    return () => { active = false; window.clearTimeout(timer) }
  }, [search, tab, invoke])

  const selectLearner = (learner: Learner) => {
    setSelectedLearner(learner)
    setManageSubjectId('')
    setShowHistory(false)
    setHistory([])
    setPageError('')
  }

  const refreshLearner = async (learnerId: string) => {
    const result = await invoke({ action: 'search-students', query: selectedLearner?.name || '' })
    const fresh = (result.students ?? []).find((item: Learner) => item.id === learnerId)
    if (fresh) {
      setSelectedLearner(fresh)
      setLearners(result.students ?? [])
    }
  }

  const changeSubject = async (operation: 'add' | 'remove', subjectId: string) => {
    if (!selectedLearner || !subjectId) return
    setBusy(true)
    setPageError('')
    setNotice('')
    try {
      await invoke({ action: 'manage-subject', student_id: selectedLearner.id, subject_id: subjectId, operation })
      setNotice(operation === 'add' ? 'Somo limeongezwa.' : 'Somo limeondolewa.')
      await refreshLearner(selectedLearner.id)
      if (showHistory) await loadHistory(selectedLearner.id)
    } catch (error) {
      setPageError(errorText(error))
    } finally {
      setBusy(false)
    }
  }

  const loadHistory = async (studentId: string) => {
    try {
      const result = await invoke({ action: 'history', student_id: studentId })
      setHistory(result.history ?? [])
      setShowHistory(true)
    } catch (error) {
      setPageError(errorText(error))
    }
  }

  const formatDate = (date: string) => new Date(date).toLocaleString('sw-TZ', { dateStyle: 'medium', timeStyle: 'short' })
  const sourceName: Record<string, string> = { base_excel: 'Excel ya msingi', matrix_excel: 'Excel ya tiki', optional_excel: 'Excel ya masomo ya hiari', manual: 'Usimamizi wa moja kwa moja' }

  return (
    <AppLayout>
      <main className="mx-auto max-w-7xl space-y-5 px-4 py-6 pb-12">
        <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[.16em] text-blue-700">Wanafunzi / Usajili</p>
            <h1 className="mt-2 text-2xl font-black tracking-tight text-slate-900 sm:text-3xl">Sajili wanafunzi</h1>
            <p className="mt-1 text-sm text-slate-500">Ngazi: {data ? levelNames[data.level] : 'Inapakia…'} · Taarifa za msingi: jina, jinsia, darasa na masomo.</p>
          </div>
          <button onClick={() => void loadBootstrap()} className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50">↻ Sasisha taarifa</button>
        </header>

        {(pageError || notice) && <div role="status" className={'rounded-xl border px-4 py-3 text-sm ' + (pageError ? 'border-red-200 bg-red-50 text-red-700' : 'border-emerald-200 bg-emerald-50 text-emerald-800')}>{pageError || notice}</div>}

        {!loading && data && (classes.length === 0 || data.years.length === 0 || subjects.length === 0 || (data.level === 'advanced' && data.combinations.length === 0)) && (
          <section className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <b>Usajili haujaandaliwa kikamilifu.</b>
            <p className="mt-1">Msimamizi wa shule anahitaji kuweka {classes.length === 0 ? 'madarasa, ' : ''}{data.years.length === 0 ? 'mwaka wa masomo, ' : ''}{subjects.length === 0 ? 'masomo na masomo ya lazima, ' : ''}{data.level === 'advanced' && data.combinations.length === 0 ? 'Combinations, ' : ''}kwenye mipangilio kabla ya kupakia wanafunzi.</p>
          </section>
        )}

        <nav className="flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-white p-2">
          {[
            ['base', '1. Excel ya msingi'],
            ['optional', '2. Masomo ya hiari (Excel)'],
            ['matrix', '3. Excel ya tiki'],
            ['manage', 'Simamia masomo'],
          ].map(([key, label]) => (
            <button key={key} onClick={() => switchTab(key)} className={'rounded-xl px-3 py-2.5 text-sm font-bold transition ' + (tab === key ? 'bg-blue-700 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100')}>{label}</button>
          ))}
        </nav>

        {loading ? <div className="rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-500">Inapakia madarasa na masomo ya tawi lako…</div> : data && (
          <>
            {tab === 'base' && <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div><h2 className="text-lg font-bold text-slate-900">Usajili wa msingi</h2><p className="mt-1 text-sm text-slate-500">Excel iwe na Jina, Jinsia, Darasa na Masomo (hiari). Masomo ya lazima yataongezwa yenyewe.</p></div>
                <button onClick={() => downloadTemplate('base')} disabled={!classes.length} className="rounded-xl border border-blue-200 px-4 py-2.5 text-sm font-bold text-blue-700 disabled:opacity-40">Pakua Excel Template</button>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl bg-slate-50 p-3"><span className="text-xs text-slate-500">Ngazi</span><p className="font-bold">{levelNames[data.level]}</p></div>
                <div className="rounded-xl bg-slate-50 p-3"><span className="text-xs text-slate-500">Madarasa</span><p className="font-bold">{classes.length}</p></div>
                <div className="rounded-xl bg-slate-50 p-3"><span className="text-xs text-slate-500">Masomo ya lazima</span><p className="font-bold">{compulsory.length}</p></div>
              </div>
              {compulsory.length > 0 && <div className="text-xs text-slate-600"><b>Masomo ya lazima:</b> {compulsory.map((s) => s.name).join(', ')}</div>}
              {data.level === 'advanced' && <p className="rounded-xl bg-violet-50 p-3 text-sm text-violet-800">Kwa Advanced, andika code au jina la Combination kwenye safu ya Masomo. Mfumo utaongeza masomo yote ya Combination hiyo.</p>}
              <label className="block rounded-xl border-2 border-dashed border-slate-300 p-6 text-center hover:border-blue-400">
                <input type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={(e) => void handleBaseFile(e, 'base')} />
                <span className="block font-bold text-slate-800">Chagua Excel ya wanafunzi</span><span className="mt-1 block text-sm text-slate-500">.xlsx, .xls au .csv</span>
              </label>
            </section>}

            {tab === 'optional' && <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div><h2 className="text-lg font-bold text-slate-900">Kupakia masomo ya hiari</h2><p className="mt-1 text-sm text-slate-500">Tumia baada ya Excel ya msingi kukamilika. Excel hii ina safu moja tu: Jina.</p></div>
                <button onClick={() => downloadTemplate('optional')} className="rounded-xl border border-blue-200 px-4 py-2.5 text-sm font-bold text-blue-700">Pakua Excel Template</button>
              </div>
              <label className="block text-sm font-semibold text-slate-700">Chagua somo la hiari
                <select value={optionalSubjectId} onChange={(e) => setOptionalSubjectId(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 font-normal">
                  <option value="">Chagua somo</option>{activeOptionalSubjects.map((s) => <option key={s.id} value={s.id}>{s.name}{s.code ? ' (' + s.code + ')' : ''}</option>)}
                </select>
              </label>
              {activeOptionalSubjects.length === 0 && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">Hakuna somo la hiari lililowekwa kwenye ngazi hii. Angalia mipangilio ya masomo.</p>}
              <label className="block rounded-xl border-2 border-dashed border-slate-300 p-6 text-center hover:border-blue-400">
                <input type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={(e) => void handleOptionalFile(e)} />
                <span className="block font-bold text-slate-800">Pakia Excel yenye majina ya wanafunzi</span><span className="mt-1 block text-sm text-slate-500">Mfumo utalinganisha majina ndani ya tawi lako pekee.</span>
              </label>
              {optionalNames.length > 0 && <div className="rounded-xl bg-slate-50 p-4"><p className="font-bold">{optionalNames.length} majina yamepatikana · {selectedFile}</p><p className="mt-1 text-xs text-slate-500">Mfumo utahifadhi waliolingana na kuripoti majina yasiyopatikana au yenye utata.</p><button disabled={busy || !optionalSubjectId} onClick={() => void importOptional()} className="mt-3 rounded-xl bg-blue-700 px-5 py-3 text-sm font-bold text-white disabled:opacity-50">{busy ? 'Inapakia…' : 'Ongeza somo kwa majina haya'}</button></div>}
              {optionalResult && <div className="space-y-2 rounded-xl border border-slate-200 p-4"><p className="font-bold">Matokeo: {optionalResult.added} wameongezewa · {optionalResult.failed} hawajakamilika</p><div className="max-h-72 overflow-auto divide-y divide-slate-100">{optionalResult.outcomes.map((item, i) => <p key={i} className="py-2 text-sm"><b>{item.name}</b> — <span className={item.status === 'added' ? 'text-emerald-700' : 'text-red-700'}>{item.message}</span></p>)}</div></div>}
            </section>}

            {tab === 'matrix' && <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div><h2 className="text-lg font-bold text-slate-900">Usajili kwa mfumo wa tiki</h2><p className="mt-1 text-sm text-slate-500">Kila somo lina safu yake. Weka ✓ kwa masomo anayosomea mwanafunzi. Masomo ya lazima yataongezwa yenyewe.</p></div>
                <button onClick={() => downloadTemplate('matrix')} disabled={!classes.length || !subjects.length} className="rounded-xl border border-blue-200 px-4 py-2.5 text-sm font-bold text-blue-700 disabled:opacity-40">Pakua Excel yenye masomo</button>
              </div>
              <div className="rounded-xl bg-slate-50 p-3 text-sm text-slate-600">Safu za mwanzo: <b>Jina, Jinsia, Darasa</b>. Kisha kila somo lina safu yake. Tumia ✓, ✔, X au 1 kuweka tiki. {data.level === 'advanced' ? 'Kwa Advanced, tia tiki masomo yote ya Combination moja.' : ''}</div>
              <label className="block rounded-xl border-2 border-dashed border-slate-300 p-6 text-center hover:border-blue-400">
                <input type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={(e) => void handleBaseFile(e, 'matrix')} />
                <span className="block font-bold text-slate-800">Chagua Excel yenye tiki</span><span className="mt-1 block text-sm text-slate-500">.xlsx, .xls au .csv</span>
              </label>
            </section>}

            {tab === 'manage' && <section className="grid gap-4 lg:grid-cols-[.9fr_1.1fr]">
              <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <h2 className="font-bold text-slate-900">Tafuta mwanafunzi</h2>
                <input value={search} onChange={(e) => { setSearch(e.target.value); setSelectedLearner(null) }} placeholder="Andika jina la mwanafunzi…" className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm" />
                <div className="max-h-[500px] divide-y divide-slate-100 overflow-auto">
                  {learners.map((learner) => <button key={learner.id} onClick={() => selectLearner(learner)} className={'block w-full rounded-lg p-3 text-left hover:bg-slate-50 ' + (selectedLearner?.id === learner.id ? 'bg-blue-50 ring-1 ring-blue-200' : '')}>
                    <b className="block text-sm text-slate-900">{learner.name}</b><span className="text-xs text-slate-500">{learner.class_name} · {learner.student_number}</span>
                  </button>)}
                  {search.trim().length >= 2 && learners.length === 0 && <p className="p-3 text-sm text-slate-500">Hakuna mwanafunzi aliyepatikana.</p>}
                </div>
              </div>
              <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                {!selectedLearner ? <div className="py-12 text-center text-sm text-slate-500">Tafuta kisha chagua mwanafunzi ili kuona masomo yake.</div> : <>
                  <div><h2 className="text-lg font-bold text-slate-900">{selectedLearner.name}</h2><p className="text-sm text-slate-500">{selectedLearner.class_name} · {selectedLearner.student_number}</p></div>
                  <div><h3 className="mb-2 text-sm font-bold text-slate-700">Masomo anayosomea</h3><div className="flex flex-wrap gap-2">
                    {selectedLearner.subjects.map((subject) => <span key={subject.assignment_id} className={'inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold ' + (subject.is_compulsory ? 'bg-slate-100 text-slate-700' : 'bg-blue-50 text-blue-800')}>
                      {subject.name}{subject.is_compulsory ? <span title="Somo la lazima">🔒</span> : <button disabled={busy} onClick={() => void changeSubject('remove', subject.id)} className="font-black text-red-600" title="Ondoa somo la hiari">×</button>}
                    </span>)}
                    {selectedLearner.subjects.length === 0 && <p className="text-sm text-slate-500">Hakuna somo lililounganishwa.</p>}
                  </div></div>
                  <div className="rounded-xl bg-slate-50 p-4">
                    <h3 className="mb-2 text-sm font-bold text-slate-800">Ongeza somo la hiari</h3>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <select value={manageSubjectId} onChange={(e) => setManageSubjectId(e.target.value)} className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm">
                        <option value="">Chagua somo</option>
                        {activeOptionalSubjects.filter((s) => !selectedLearner.subjects.some((assigned) => assigned.id === s.id)).map((s) => <option key={s.id} value={s.id}>{s.name}{s.code ? ' (' + s.code + ')' : ''}</option>)}
                      </select>
                      <button disabled={busy || !manageSubjectId} onClick={() => void changeSubject('add', manageSubjectId)} className="rounded-xl bg-blue-700 px-4 py-3 text-sm font-bold text-white disabled:opacity-50">Ongeza</button>
                    </div>
                    <p className="mt-2 text-xs text-slate-500">Masomo ya lazima na masomo ya Combination hayawezi kufutwa kama masomo ya hiari.</p>
                  </div>
                  <div><button onClick={() => showHistory ? setShowHistory(false) : void loadHistory(selectedLearner.id)} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-700">{showHistory ? 'Ficha historia' : 'Tazama historia ya masomo'}</button></div>
                  {showHistory && <div className="space-y-2 rounded-xl border border-slate-200 p-4"><h3 className="font-bold text-slate-800">Historia ya masomo</h3>{history.length === 0 ? <p className="text-sm text-slate-500">Hakuna historia bado.</p> : history.map((item) => <div key={item.id} className="border-t border-slate-100 py-2 text-sm"><p><b>{item.subject?.name || 'Somo'}</b> — <span className={item.action === 'added' ? 'text-emerald-700' : 'text-red-700'}>{item.action === 'added' ? 'limeongezwa' : 'limeondolewa'}</span></p><p className="text-xs text-slate-500">{formatDate(item.created_at)} · {item.actor} · {sourceName[item.source] || item.source}</p></div>)}</div>}
                </>}
              </div>
            </section>}

            {(tab === 'base' || tab === 'matrix') && preview.length > 0 && <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"><div><h2 className="font-bold text-slate-900">Uhakiki wa Excel</h2><p className="text-sm text-slate-500">{selectedFile} · Mistari {preview.length} · Wenye makosa {validationErrors.length}</p></div><button onClick={() => { setPreview([]); setRecords([]); setValidationErrors([]); setSelectedFile('') }} className="text-sm font-semibold text-slate-500">Ondoa faili</button></div>
              {validationErrors.length > 0 && <div className="max-h-44 overflow-auto rounded-xl bg-red-50 p-3 text-sm text-red-800"><b>Rekebisha haya kabla ya kuhifadhi:</b>{validationErrors.map((message, i) => <p key={i} className="mt-1">{message}</p>)}</div>}
              <div className="overflow-x-auto"><table className="w-full min-w-[620px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="p-3">Mstari</th><th className="p-3">Jina</th><th className="p-3">Jinsia</th><th className="p-3">Darasa</th><th className="p-3">Masomo yanayoonekana</th><th className="p-3">Hali</th></tr></thead><tbody>{preview.slice(0, 100).map((row) => <tr key={row.rowNumber} className="border-t border-slate-100"><td className="p-3">{row.rowNumber}</td><td className="p-3 font-semibold">{row.name || '—'}</td><td className="p-3">{row.gender}</td><td className="p-3">{row.className || '—'}</td><td className="p-3">{row.subjects || '—'}</td><td className="p-3"><span className={row.valid ? 'text-emerald-700' : 'text-red-700'}>{row.valid ? 'Sawa' : 'Kosa'}</span></td></tr>)}</tbody></table></div>
              {preview.length > 100 && <p className="text-xs text-slate-500">Inaonyesha mistari 100 ya mwanzo pekee.</p>}
              <button disabled={busy || !records.length || validationErrors.length > 0 || (classes.length === 0 || data.years.length === 0 || subjects.length === 0)} onClick={() => void importBase()} className="rounded-xl bg-blue-700 px-5 py-3 text-sm font-bold text-white disabled:opacity-50">{busy ? 'Inahifadhi…' : 'Thibitisha na sajili wanafunzi ' + records.length}</button>
              <p className="text-xs text-slate-500">Usajili wote utahifadhiwa kwa pamoja. Kosa la mwanafunzi mmoja litazuia batch nzima kuhifadhiwa nusu.</p>
            </section>}
          </>
        )}
      </main>
    </AppLayout>
  )
}
