import { ChangeEvent, FormEvent, useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import * as XLSX from 'xlsx'
import AppLayout from '../components/layout/AppLayout'
import { supabase } from '../lib/supabase'
import { useAuth } from '../hooks/useAuth'

type Level = 'primary' | 'secondary' | 'advanced'
type ClassRow = { id: string; name: string; level: Level; academic_year_id: string | null }
type YearRow = { id: string; name: string; is_current: boolean; starts_on?: string | null; ends_on?: string | null }
type Subject = { id: string; name: string; code: string | null; level: Level; is_compulsory: boolean; is_offered: boolean; subject_kind?: string }
type Combination = { id: string; class_id: string; academic_year_id: string; name: string; code: string }
type CombinationSubject = { combination_id: string; subject_id: string; class_id: string; academic_year_id: string }
type Bootstrap = {
  level: Level
  branch_name: string
  classes: ClassRow[]
  subjects: Subject[]
  years: YearRow[]
  combinations: Combination[]
  combination_subjects: CombinationSubject[]
}
type ImportPayload = { name: string; gender: 'male' | 'female'; class_id: string; subject_ids: string[]; combination_id?: string | null }
type PreviewRow = { row: number; name: string; gender: string; className: string; subjects: string; errors: string[]; payload?: ImportPayload }
type OptionalName = { row: number; name: string; error?: string }
type StudentSubject = { id: string; name: string; code: string | null; assignment_id: string; is_compulsory: boolean }
type ManagedStudent = {
  id: string; student_number: string; name: string; gender: string; class_id: string
  combination_id: string | null; class_name: string; subjects: StudentSubject[]
}
type HistoryRow = {
  id: string; action: 'added' | 'removed'; source: string; created_at: string
  actor: string; subject: { name: string; code: string | null } | null
}
type Tab = 'base' | 'manual' | 'optionalExcel' | 'matrix' | 'manage'

const levelNames: Record<Level, string> = { primary: 'Primary', secondary: 'Secondary', advanced: 'Advanced' }
const cleanCell = (value: unknown) => String(value ?? '').trim().replace(/\s+/g, ' ')
const normalize = (value: unknown) => cleanCell(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '')
const fullGender = (value: unknown): 'male' | 'female' | '' => {
  const v = normalize(value)
  if (['male', 'm', 'mwanaume', 'mvulana', 'boy'].includes(v)) return 'male'
  if (['female', 'f', 'mwanamke', 'msichana', 'girl'].includes(v)) return 'female'
  return ''
}
const isTicked = (value: unknown) => ['✓', '✔', '☑', '✅', 'x', '1', 'yes', 'y', 'true', 'ndio', 'ndiyo', 'tick'].includes(cleanCell(value).toLowerCase())
const splitNameCell = (value: unknown) => cleanCell(value).split(/[;,|\n]+/).map(v => v.trim()).filter(Boolean)

async function callStudentApi<T = any>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('student-registration', { body })
  if (error) {
    let message = error.message || 'Huduma ya usajili haikupatikana.'
    const context = (error as any).context
    if (context && typeof context.json === 'function') {
      try {
        const responseBody = await context.json()
        if (responseBody?.error) message = responseBody.error
      } catch { /* retain the original function error */ }
    }
    throw new Error(message)
  }
  if (data?.error) throw new Error(String(data.error))
  return data as T
}

function findHeader(headers: string[], options: string[]) {
  const normalized = headers.map(normalize)
  for (const option of options) {
    const idx = normalized.findIndex(h => h === normalize(option) || h.includes(normalize(option)))
    if (idx >= 0) return idx
  }
  return -1
}

function downloadWorkbook(kind: 'base' | 'optional' | 'matrix', subjects: Subject[], level: Level) {
  let headers: string[]
  let guide: unknown[][]
  if (kind === 'base') {
    headers = ['Jina', 'Jinsia', 'Darasa', 'Masomo']
    guide = [
      ['TEMPLATE YA USAJILI WA MSINGI'],
      ['Jaza jina kamili, jinsia (Mwanaume/Mwanamke), na darasa kama lilivyo kwenye mfumo.'],
      ['Masomo ni hiari kwa Primary/Secondary; mfumo utaongeza masomo yote yaliyowekwa kuwa ya lazima.'],
      ['Kwa Advanced, weka CODE ya Combination kwenye safu ya Masomo, mfano PCM au PCB.'],
      ['Usibadilishe majina ya vichwa vya safu. Pakia faili moja kwa kiwango/tawi lako tu.'],
      ['Kiwango cha tawi: ' + levelNames[level]],
    ]
  } else if (kind === 'optional') {
    headers = ['Jina']
    guide = [
      ['TEMPLATE YA KUONGEZA SOMO LA HIARI'],
      ['Weka jina kamili la mwanafunzi kama lilivyosajiliwa tayari kwenye mfumo.'],
      ['Chagua somo la hiari kwenye ukurasa kabla ya kupakia faili hii.'],
      ['Majina yanayofanana kwa wanafunzi zaidi ya mmoja yatahitaji kufanyiwa marekebisho.'],
    ]
  } else {
    headers = ['Jina', 'Jinsia', 'Darasa'].concat(subjects.map(s => (s.code ? s.code + ' - ' : '') + s.name))
    guide = [
      ['TEMPLATE YA USAJILI KWA TIKI'],
      ['Weka ✓ au x kwenye somo analosoma mwanafunzi; acha seli tupu kwa somo asilosomea.'],
      ['Mfumo utaongeza masomo ya lazima moja kwa moja.'],
      ['Kwa Advanced, weka tiki kwenye masomo ya combination yote ili mfumo utambue combination sahihi.'],
      ['Kiwango cha tawi: ' + levelNames[level]],
    ]
  }
  const workbook = XLSX.utils.book_new()
  const sheet = XLSX.utils.aoa_to_sheet([headers])
  XLSX.utils.book_append_sheet(workbook, sheet, 'Wanafunzi')
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(guide), 'Maelekezo')
  const fileName = kind === 'base' ? 'template-usajili-msingi.xlsx' : kind === 'optional' ? 'template-masomo-ya-hiari.xlsx' : 'template-usajili-kwa-tiki.xlsx'
  XLSX.writeFile(workbook, fileName)
}

export default function StudentRegistration() {
  const { staff } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const [tab, setTab] = useState<Tab>(searchParams.get('action') === 'subjects' ? 'manage' : 'base')
  const [bootstrap, setBootstrap] = useState<Bootstrap | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<PreviewRow[]>([])
  const [importMode, setImportMode] = useState<'base-import' | 'matrix-import'>('base-import')
  const [optionalFile, setOptionalFile] = useState<File | null>(null)
  const [optionalRows, setOptionalRows] = useState<OptionalName[]>([])
  const [optionalSubjectId, setOptionalSubjectId] = useState('')
  const [optionalOutcomes, setOptionalOutcomes] = useState<any[]>([])
  const [manualQuery, setManualQuery] = useState('')
  const [manualStudents, setManualStudents] = useState<ManagedStudent[]>([])
  const [selectedStudent, setSelectedStudent] = useState<ManagedStudent | null>(null)
  const [history, setHistory] = useState<HistoryRow[]>([])
  const [manualSubjectId, setManualSubjectId] = useState('')
  const [manualName, setManualName] = useState('')
  const [manualGender, setManualGender] = useState<'male' | 'female'>('male')
  const [manualClassId, setManualClassId] = useState('')
  const [manualCombinationId, setManualCombinationId] = useState('')
  const [manualSubjectIds, setManualSubjectIds] = useState<string[]>([])

  const loadBootstrap = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await callStudentApi<Bootstrap>({ action: 'bootstrap' })
      setBootstrap(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Imeshindikana kupakia taarifa za usajili.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void loadBootstrap() }, [loadBootstrap])
  useEffect(() => {
    const action = searchParams.get('action')
    setTab(action === 'subjects' ? 'manage' : action === 'optional' ? 'optionalExcel' : action === 'matrix' ? 'matrix' : 'base')
  }, [searchParams])

  const activeYear = useMemo(() => bootstrap?.years.find(y => y.is_current) || null, [bootstrap])
  const availableSubjects = useMemo(() => (bootstrap?.subjects || []).filter(s => s.is_offered), [bootstrap])
  const currentClasses = useMemo(
    () => (bootstrap?.classes || []).filter(c => !activeYear || !c.academic_year_id || c.academic_year_id === activeYear.id),
    [bootstrap, activeYear],
  )
  const selectedManualClass = useMemo(
    () => currentClasses.find(c => c.id === manualClassId) || null,
    [currentClasses, manualClassId],
  )
  const manualCombinations = useMemo(
    () => (bootstrap?.combinations || []).filter(c => c.class_id === manualClassId && (!activeYear || c.academic_year_id === activeYear.id)),
    [bootstrap, manualClassId, activeYear],
  )
  const manualSelectableSubjects = useMemo(
    () => availableSubjects.filter(s => !!selectedManualClass && s.level === selectedManualClass.level && !s.is_compulsory),
    [availableSubjects, selectedManualClass],
  )
  const optionalSubjects = useMemo(() => availableSubjects.filter(s => !s.is_compulsory), [availableSubjects])
  const selectedClass = useMemo(
    () => bootstrap?.classes.find(c => c.id === selectedStudent?.class_id) || null,
    [bootstrap, selectedStudent],
  )
  const alreadyAssignedIds = useMemo(
    () => new Set((selectedStudent?.subjects || []).map(s => s.id)),
    [selectedStudent],
  )
  const manualOptionalSubjects = useMemo(
    () => optionalSubjects.filter(s => (!selectedClass || s.level === selectedClass.level) && !alreadyAssignedIds.has(s.id)),
    [optionalSubjects, selectedClass, alreadyAssignedIds],
  )
  const validPreview = useMemo(() => preview.filter(r => !r.errors.length && r.payload), [preview])
  const invalidPreviewCount = preview.length - validPreview.length

  function chooseTab(next: Tab) {
    setTab(next)
    setError('')
    setNotice('')
    if (next === 'manage') setSearchParams({ action: 'subjects' })
    else if (next === 'optionalExcel') setSearchParams({ action: 'optional' })
    else if (next === 'matrix') setSearchParams({ action: 'matrix' })
    else setSearchParams({})
  }


  async function saveManualStudent(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    setNotice('')
    try {
      if (!manualName.trim() || manualName.trim().length < 2) throw new Error('Andika jina kamili la mwanafunzi.')
      if (!manualClassId) throw new Error('Chagua darasa la mwanafunzi.')
      if (selectedManualClass?.level === 'advanced' && !manualCombinationId) {
        throw new Error('Chagua Combination ya mwanafunzi wa Advanced.')
      }
      const result = await callStudentApi<any>({
        action: 'manual-register',
        record: {
          name: manualName.trim(),
          gender: manualGender,
          class_id: manualClassId,
          subject_ids: manualSubjectIds,
          combination_id: manualCombinationId || null,
        },
      })
      const created = result?.students?.[0]
      const displayName = created?.name || manualName.trim()
      const numberText = created?.student_number ? ' kwa namba ' + created.student_number : ''
      setNotice('Mwanafunzi ' + displayName + ' amesajiliwa' + numberText + '.')
      setManualName('')
      setManualGender('male')
      setManualClassId('')
      setManualCombinationId('')
      setManualSubjectIds([])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Imeshindikana kusajili mwanafunzi.')
    } finally {
      setBusy(false)
    }
  }

  function resolveClass(name: string) {
    if (!bootstrap) return null
    const matches = bootstrap.classes.filter(c => normalize(c.name) === normalize(name))
    if (matches.length <= 1) return matches[0] || null
    const preferred = matches.filter(c => !activeYear || !c.academic_year_id || c.academic_year_id === activeYear.id)
    return preferred.length === 1 ? preferred[0] : null
  }

  function findSubject(token: string) {
    if (!bootstrap) return null
    const key = normalize(token)
    return bootstrap.subjects.find(s => normalize(s.code) === key || normalize(s.name) === key) || null
  }

  function findCombination(classId: string, value: string, selectedIds: string[]) {
    if (!bootstrap) return null
    const combinations = bootstrap.combinations.filter(c => c.class_id === classId)
    const key = normalize(value)
    const direct = combinations.find(c => normalize(c.code) === key || normalize(c.name) === key)
    if (direct) return direct
    const selected = new Set(selectedIds)
    const matches = combinations.filter(c => {
      const ids = bootstrap.combination_subjects.filter(x => x.combination_id === c.id && x.class_id === classId).map(x => x.subject_id)
      return ids.length > 0 && ids.every(id => selected.has(id))
    })
    return matches.length === 1 ? matches[0] : null
  }

  async function readGrid(selectedFile: File) {
    const workbook = XLSX.read(await selectedFile.arrayBuffer(), { type: 'array' })
    const sheetName = workbook.SheetNames[0]
    if (!sheetName) throw new Error('Excel haina ukurasa wenye taarifa.')
    return XLSX.utils.sheet_to_json(sheetName ? workbook.Sheets[sheetName] : {}, { header: 1, defval: '', raw: false }) as unknown[][]
  }

  async function prepareBasePreview(selectedFile: File, kind: 'base-import' | 'matrix-import') {
    if (!bootstrap) throw new Error('Taarifa za tawi hazijapakiwa.')
    const grid = await readGrid(selectedFile)
    if (grid.length < 2) throw new Error('Excel haina mistari ya wanafunzi.')
    const headers = (grid[0] || []).map(cleanCell)
    const nameIdx = findHeader(headers, ['jina', 'jina kamili', 'jina la mwanafunzi'])
    const genderIdx = findHeader(headers, ['jinsia', 'gender'])
    const classIdx = findHeader(headers, ['darasa', 'kidato', 'class'])
    const subjectsIdx = findHeader(headers, ['masomo', 'subjects', 'combination'])
    if (nameIdx < 0 || genderIdx < 0 || classIdx < 0) {
      throw new Error('Excel lazima iwe na safu za Jina, Jinsia na Darasa.')
    }
    const subjectColumns = kind === 'matrix-import'
      ? headers.map((header, index) => ({ index, subject: bootstrap.subjects.find(s => {
          const key = normalize(header)
          return key === normalize(s.code) || key === normalize(s.name) || (!!s.code && key.startsWith(normalize(s.code)))
        }) })).filter(item => item.subject)
      : []

    const rows: PreviewRow[] = []
    const seen = new Set<string>()
    for (let i = 1; i < grid.length; i++) {
      const row = grid[i] || []
      if (row.every(cell => !cleanCell(cell))) continue
      const name = cleanCell(row[nameIdx])
      const gender = fullGender(row[genderIdx])
      const className = cleanCell(row[classIdx])
      const errors: string[] = []
      const cls = resolveClass(className)
      if (!name) errors.push('Jina halijawekwa.')
      if (!gender) errors.push('Jinsia iwe Mwanaume au Mwanamke.')
      if (!className) errors.push('Darasa halijawekwa.')
      else if (!cls) errors.push('Darasa halijatambuliwa au lina utata. Tumia jina la darasa kama lilivyo kwenye mfumo.')
      const subjectIds: string[] = []
      let combinationId: string | null = null
      let subjectLabel = ''

      if (cls && kind === 'base-import') {
        const subjectCell = subjectsIdx >= 0 ? cleanCell(row[subjectsIdx]) : ''
        subjectLabel = subjectCell || (bootstrap.level === 'advanced' ? 'Combination haijawekwa' : 'Masomo ya lazima')
        if (cls.level === 'advanced') {
          if (!subjectCell) errors.push('Kwa Advanced, weka Combination code kwenye safu ya Masomo.')
          else {
            const comboTokens = splitNameCell(subjectCell)
            const selected = comboTokens.map(findSubject).filter(Boolean) as Subject[]
            const directCombo = findCombination(cls.id, subjectCell, selected.map(s => s.id))
            const combo = directCombo || findCombination(cls.id, '', selected.map(s => s.id))
            if (!combo) errors.push('Combination haijatambuliwa kwa darasa hili. Weka code sahihi ya Combination.')
            else combinationId = combo.id
            for (const s of selected) subjectIds.push(s.id)
          }
        } else if (subjectCell) {
          const tokens = splitNameCell(subjectCell)
          for (const token of tokens) {
            const subject = findSubject(token)
            if (!subject) errors.push('Somo "' + token + '" halijatambuliwa.')
            else if (subject.level !== cls.level || !subject.is_offered) errors.push('Somo "' + token + '" halitolewi kwenye ngazi hii.')
            else subjectIds.push(subject.id)
          }
        }
      }

      if (cls && kind === 'matrix-import') {
        const chosen = subjectColumns.filter(item => isTicked(row[item.index])).map(item => item.subject as Subject)
        subjectLabel = chosen.length ? chosen.map(s => s.code || s.name).join(', ') : 'Masomo ya lazima'
        for (const subject of chosen) {
          if (subject.level !== cls.level || !subject.is_offered) errors.push('Somo "' + subject.name + '" halitolewi kwenye ngazi ya darasa hili.')
          else subjectIds.push(subject.id)
        }
        if (cls.level === 'advanced') {
          const combo = findCombination(cls.id, '', subjectIds)
          if (!combo) errors.push('Tiki za masomo hazilingani na Combination yoyote ya darasa hili.')
          else combinationId = combo.id
        }
      }

      if (cls && cls.level === 'advanced' && !combinationId && !errors.some(e => e.includes('Combination'))) {
        errors.push('Mwanafunzi wa Advanced lazima awe na Combination.')
      }
      const duplicateKey = cls ? normalize(name) + ':' + cls.id : ''
      if (duplicateKey && seen.has(duplicateKey)) errors.push('Jina hili limejirudia kwenye darasa hili ndani ya Excel.')
      if (duplicateKey) seen.add(duplicateKey)

      const payload: ImportPayload | undefined = cls && gender && name && !errors.length
        ? { name, gender, class_id: cls.id, subject_ids: [...new Set(subjectIds)], combination_id: combinationId }
        : undefined
      rows.push({ row: i + 1, name, gender: gender || cleanCell(row[genderIdx]), className, subjects: subjectLabel, errors, payload })
    }
    if (!rows.length) throw new Error('Hakuna mistari ya wanafunzi kwenye Excel.')
    if (rows.length > 500) throw new Error('Pakia wanafunzi wasiozidi 500 kwa mara moja.')
    setPreview(rows)
    setImportMode(kind)
    setNotice('Uhakiki umekamilika: ' + validPreviewCount(rows) + ' sahihi, ' + rows.filter(r => r.errors.length).length + ' zenye makosa.')
  }

  function validPreviewCount(rows: PreviewRow[]) {
    return rows.filter(r => !r.errors.length && r.payload).length
  }

  async function handleBaseFile(event: ChangeEvent<HTMLInputElement>, kind: 'base-import' | 'matrix-import') {
    const selected = event.target.files?.[0] || null
    setFile(selected)
    setPreview([])
    setError('')
    setNotice('')
    if (selected) {
      setBusy(true)
      try {
        await prepareBasePreview(selected, kind)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Imeshindikana kusoma Excel.')
      } finally {
        setBusy(false)
      }
    }
    event.target.value = ''
  }

  async function saveBaseImport() {
    const rows = validPreview
    if (!rows.length) { setError('Hakuna mwanafunzi sahihi wa kuhifadhi.'); return }
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const result = await callStudentApi<any>({
        action: importMode,
        records: rows.map(r => r.payload),
      })
      setNotice('Usajili umekamilika. Wanafunzi ' + result.created + ' wamesajiliwa na masomo yao yamepangwa.')
      setPreview([])
      setFile(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Usajili haujakamilika.')
    } finally {
      setBusy(false)
    }
  }

  async function handleOptionalFile(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0] || null
    setOptionalFile(selected)
    setOptionalRows([])
    setOptionalOutcomes([])
    setError('')
    setNotice('')
    if (selected) {
      setBusy(true)
      try {
        const grid = await readGrid(selected)
        if (grid.length < 2) throw new Error('Excel haina majina ya wanafunzi.')
        const headers = (grid[0] || []).map(cleanCell)
        const nameIdx = findHeader(headers, ['jina', 'jina kamili', 'jina la mwanafunzi'])
        if (nameIdx < 0) throw new Error('Excel hii lazima iwe na safu moja yenye kichwa Jina.')
        const names: OptionalName[] = []
        const seen = new Set<string>()
        for (let i = 1; i < grid.length; i++) {
          const name = cleanCell((grid[i] || [])[nameIdx])
          if (!name) continue
          const key = normalize(name)
          names.push({ row: i + 1, name, error: seen.has(key) ? 'Jina limejirudia kwenye Excel.' : undefined })
          seen.add(key)
        }
        if (!names.length) throw new Error('Hakuna majina yaliyopatikana kwenye Excel.')
        if (names.length > 500) throw new Error('Pakia majina yasiyozidi 500 kwa mara moja.')
        setOptionalRows(names)
        setNotice('Majina ' + names.length + ' yamesomwa. Mfumo utathibitisha kila mwanafunzi kabla ya kuongeza somo.')
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Imeshindikana kusoma Excel.')
      } finally {
        setBusy(false)
      }
    }
    event.target.value = ''
  }

  async function saveOptionalImport() {
    if (!optionalSubjectId) { setError('Chagua somo la hiari kwanza.'); return }
    const names = optionalRows.filter(r => !r.error).map(r => r.name)
    if (!names.length) { setError('Hakuna majina sahihi ya kuingiza.'); return }
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const result = await callStudentApi<any>({ action: 'optional-import', subject_id: optionalSubjectId, names })
      setOptionalOutcomes(result.outcomes || [])
      setNotice('Somo ' + result.subject + ': limeongezwa kwa wanafunzi ' + result.added + '. Zilizoshindwa: ' + result.failed + '.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Imeshindikana kuongeza somo.')
    } finally {
      setBusy(false)
    }
  }

  async function searchForStudent(event: FormEvent) {
    event.preventDefault()
    if (manualQuery.trim().length < 2) { setError('Andika angalau herufi mbili kutafuta mwanafunzi.'); return }
    setBusy(true)
    setError('')
    setNotice('')
    setSelectedStudent(null)
    setHistory([])
    try {
      const result = await callStudentApi<{ students: ManagedStudent[] }>({ action: 'search-students', query: manualQuery.trim() })
      setManualStudents(result.students || [])
      if (!(result.students || []).length) setNotice('Hakuna mwanafunzi aliyepatikana kwa jina hilo kwenye tawi lako.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Imeshindikana kutafuta mwanafunzi.')
    } finally {
      setBusy(false)
    }
  }

  async function selectStudent(student: ManagedStudent) {
    setSelectedStudent(student)
    setManualSubjectId('')
    setError('')
    try {
      const result = await callStudentApi<{ history: HistoryRow[] }>({ action: 'history', student_id: student.id })
      setHistory(result.history || [])
    } catch (err) {
      setHistory([])
      setError(err instanceof Error ? err.message : 'Imeshindikana kupakia historia.')
    }
  }

  async function refreshSelected(student: ManagedStudent) {
    const [searchResult, historyResult] = await Promise.all([
      callStudentApi<{ students: ManagedStudent[] }>({ action: 'search-students', query: student.name }),
      callStudentApi<{ history: HistoryRow[] }>({ action: 'history', student_id: student.id }),
    ])
    const fresh = (searchResult.students || []).find(s => s.id === student.id) || student
    setSelectedStudent(fresh)
    setManualStudents(current => current.map(s => s.id === fresh.id ? fresh : s))
    setHistory(historyResult.history || [])
  }

  async function changeManualSubject(operation: 'add' | 'remove', subjectId: string) {
    if (!selectedStudent) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await callStudentApi({ action: 'manage-subject', student_id: selectedStudent.id, subject_id: subjectId, operation })
      await refreshSelected(selectedStudent)
      setNotice(operation === 'add' ? 'Somo la hiari limeongezwa.' : 'Somo la hiari limeondolewa.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Imeshindikana kubadilisha somo.')
    } finally {
      setBusy(false)
    }
  }

  const sourceLabel = (source: string) => ({
    base_excel: 'Excel ya msingi',
    matrix_excel: 'Excel ya tiki',
    optional_excel: 'Excel ya masomo ya hiari',
    manual: 'Mabadiliko ya mkono',
  }[source] || source)
  const dateLabel = (value: string) => new Date(value).toLocaleString('sw-TZ', { dateStyle: 'medium', timeStyle: 'short' })

  return (
    <AppLayout>
      <main className="mx-auto max-w-7xl space-y-6 pb-10">
        <header className="rounded-3xl bg-gradient-to-br from-slate-950 via-slate-900 to-blue-950 p-6 text-white shadow-lg">
          <p className="text-xs font-bold uppercase tracking-[.18em] text-cyan-200">ShuleHub · Usajili wa wanafunzi</p>
          <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h1 className="text-2xl font-black sm:text-3xl">Sajili wanafunzi</h1>
              <p className="mt-1 text-sm text-slate-300">Usajili wa Excel, upangaji wa masomo ya lazima na usimamizi wa masomo ya hiari.</p>
            </div>
            {bootstrap && <div className="rounded-xl border border-white/15 bg-white/10 px-4 py-2 text-sm">
              <span className="block text-[10px] font-bold uppercase tracking-wider text-cyan-200">Tawi / Ngazi</span>
              <b>{bootstrap.branch_name || staff?.branch?.name || 'Tawi lako'}</b> · {levelNames[bootstrap.level]}
            </div>}
          </div>
        </header>

        {(error || notice) && <div role="status" className={'rounded-xl border px-4 py-3 text-sm ' + (error ? 'border-rose-200 bg-rose-50 text-rose-800' : 'border-emerald-200 bg-emerald-50 text-emerald-800')}>{error || notice}</div>}

        {loading ? <section className="rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-500">Inapakia taarifa za tawi...</section> : !bootstrap ? (
          <section className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">
            Mfumo haujapata ngazi ya tawi. Hakikisha tawi limewekewa Primary, Secondary au Advanced kwenye mipangilio ya shule.
            <button onClick={() => void loadBootstrap()} className="ml-3 font-bold underline">Jaribu tena</button>
          </section>
        ) : (
          <>
            <nav className="grid grid-cols-2 gap-2 rounded-2xl border border-slate-200 bg-white p-2 sm:grid-cols-3 lg:grid-cols-5">
              {([
                ['base', '1. Excel ya msingi'],
                ['manual', '2. Sajili kwa mkono'],
                ['optionalExcel', '2. Masomo ya hiari'],
                ['matrix', '3. Excel ya tiki'],
                ['manage', '4. Simamia masomo'],
              ] as [Tab, string][]).map(([key, label]) => (
                <button key={key} onClick={() => chooseTab(key)} className={'rounded-xl px-3 py-3 text-xs font-bold transition sm:text-sm ' + (tab === key ? 'bg-blue-700 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100')}>
                  {label}
                </button>
              ))}
            </nav>

            {tab === 'manual' && <section className="space-y-5">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div>
                  <h2 className="text-lg font-black text-slate-900">Sajili mwanafunzi kwa mkono</h2>
                  <p className="mt-1 text-sm text-slate-500">Andika jina, chagua jinsia na darasa. Masomo ya lazima yataongezwa yenyewe.</p>
                </div>
                <form onSubmit={saveManualStudent} className="mt-5 grid gap-4 sm:grid-cols-2">
                  <label className="text-sm font-bold text-slate-700 sm:col-span-2">Jina kamili la mwanafunzi
                    <input required minLength={2} maxLength={160} value={manualName} onChange={e => setManualName(e.target.value)} placeholder="Mfano: Amina Juma" className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 font-normal"/>
                  </label>
                  <label className="text-sm font-bold text-slate-700">Jinsia
                    <select value={manualGender} onChange={e => setManualGender(e.target.value as 'male' | 'female')} className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 font-normal">
                      <option value="male">Mwanaume</option>
                      <option value="female">Mwanamke</option>
                    </select>
                  </label>
                  <label className="text-sm font-bold text-slate-700">Darasa
                    <select required value={manualClassId} onChange={e => { setManualClassId(e.target.value); setManualCombinationId(''); setManualSubjectIds([]) }} className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 font-normal">
                      <option value="">Chagua darasa</option>
                      {currentClasses.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
                    </select>
                  </label>
                  {selectedManualClass?.level === 'advanced' && <label className="text-sm font-bold text-slate-700 sm:col-span-2">Combination
                    <select required value={manualCombinationId} onChange={e => setManualCombinationId(e.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 font-normal">
                      <option value="">Chagua Combination</option>
                      {manualCombinations.map(item => <option key={item.id} value={item.id}>{item.code} · {item.name}</option>)}
                    </select>
                  </label>}
                  {selectedManualClass && manualSelectableSubjects.length > 0 && <fieldset className="sm:col-span-2">
                    <legend className="mb-2 text-sm font-bold text-slate-700">Masomo ya hiari (si lazima)</legend>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {manualSelectableSubjects.map(subject => <label key={subject.id} className="flex items-center gap-3 rounded-xl border border-slate-100 px-3 py-2.5 text-sm text-slate-700">
                        <input type="checkbox" checked={manualSubjectIds.includes(subject.id)} onChange={e => setManualSubjectIds(current => e.target.checked ? [...current, subject.id] : current.filter(id => id !== subject.id))}/>
                        <span>{subject.code ? subject.code + ' · ' : ''}{subject.name}</span>
                      </label>)}
                    </div>
                  </fieldset>}
                  {selectedManualClass && manualSelectableSubjects.length === 0 && <p className="sm:col-span-2 rounded-xl bg-slate-50 p-3 text-xs text-slate-500">Hakuna somo la hiari lililowekwa kwa darasa hili. Masomo ya lazima yataongezwa kiotomatiki.</p>}
                  <div className="flex items-center gap-2 sm:col-span-2">
                    <button disabled={busy || !manualClassId || !manualName.trim()} className="rounded-xl bg-blue-700 px-5 py-3 text-sm font-bold text-white disabled:opacity-50">{busy ? 'Inasajili...' : 'Sajili mwanafunzi'}</button>
                    <button type="button" onClick={() => { setManualName(''); setManualClassId(''); setManualCombinationId(''); setManualSubjectIds([]) }} className="rounded-xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-600">Futa</button>
                  </div>
                </form>
              </div>
            </section>}

            {tab === 'base' && <section className="space-y-5">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <h2 className="text-lg font-black text-slate-900">Usajili wa msingi kupitia Excel</h2>
                    <p className="mt-1 max-w-3xl text-sm text-slate-500">Excel iwe na Jina, Jinsia, Darasa na Masomo (kama yapo). Mfumo utaongeza masomo yaliyowekwa kuwa ya lazima kiotomatiki.</p>
                  </div>
                  <button onClick={() => downloadWorkbook('base', availableSubjects, bootstrap.level)} className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm font-bold text-blue-800">Pakua template</button>
                </div>
                <div className="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-600">
                  <b className="text-slate-800">Ngazi: {levelNames[bootstrap.level]}.</b>
                  {bootstrap.level === 'advanced'
                    ? ' Kwenye safu ya Masomo weka Combination code kama PCM au PCB. Combination lazima iwe imewekwa kwenye mfumo.'
                    : ' Safu ya Masomo inaweza kuwa tupu; masomo ya lazima yataongezwa yenyewe. Masomo ya hiari unaweza kuyaandika kwa code au jina, yakitenganishwa kwa koma.'}
                </div>
                <label className="mt-5 block">
                  <span className="mb-2 block text-sm font-bold text-slate-700">Chagua Excel ya msingi (.xlsx, .xls au .csv)</span>
                  <input type="file" accept=".xlsx,.xls,.csv" onChange={e => void handleBaseFile(e, 'base-import')} className="block w-full rounded-xl border border-slate-200 bg-white p-3 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-blue-50 file:px-3 file:py-2 file:font-bold file:text-blue-700"/>
                </label>
              </div>
              {preview.length > 0 && <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="flex flex-col gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:justify-between">
                  <div><h3 className="font-black text-slate-900">Uhakiki kabla ya kuhifadhi</h3><p className="text-xs text-slate-500">{preview.length} mistari · {validPreview.length} sahihi · {invalidPreviewCount} yenye makosa</p></div>
                  <button disabled={busy || validPreview.length === 0} onClick={() => void saveBaseImport()} className="rounded-xl bg-emerald-700 px-5 py-3 text-sm font-bold text-white disabled:opacity-50">{busy ? 'Inahifadhi...' : 'Hifadhi wanafunzi sahihi (' + validPreview.length + ')'}</button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[760px] text-left text-sm">
                    <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-4 py-3">Mstari</th><th className="px-4 py-3">Jina</th><th className="px-4 py-3">Jinsia</th><th className="px-4 py-3">Darasa</th><th className="px-4 py-3">Masomo / Combination</th><th className="px-4 py-3">Uhakiki</th></tr></thead>
                    <tbody>{preview.map(row => <tr key={row.row} className="border-t border-slate-100 align-top">
                      <td className="px-4 py-3 text-slate-500">{row.row}</td><td className="px-4 py-3 font-semibold text-slate-800">{row.name || '—'}</td><td className="px-4 py-3">{row.gender}</td><td className="px-4 py-3">{row.className}</td><td className="px-4 py-3">{row.subjects}</td>
                      <td className="px-4 py-3">{row.errors.length ? <span className="text-xs font-semibold text-rose-700">{row.errors.join(' ')}</span> : <span className="text-xs font-bold text-emerald-700">Sahihi</span>}</td>
                    </tr>)}</tbody>
                  </table>
                </div>
              </div>}
            </section>}

            {tab === 'optionalExcel' && <section className="space-y-5">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div><h2 className="text-lg font-black text-slate-900">Kuongeza somo la hiari kwa Excel</h2><p className="mt-1 text-sm text-slate-500">Njia hii hutumika baada ya wanafunzi kusajiliwa kwa Excel ya msingi.</p></div>
                  <button onClick={() => downloadWorkbook('optional', availableSubjects, bootstrap.level)} className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm font-bold text-blue-800">Pakua template</button>
                </div>
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <label className="text-sm font-bold text-slate-700">Somo la kuongeza
                    <select value={optionalSubjectId} onChange={e => setOptionalSubjectId(e.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 font-normal">
                      <option value="">Chagua somo la hiari</option>
                      {optionalSubjects.map(s => <option key={s.id} value={s.id}>{s.code ? s.code + ' · ' : ''}{s.name}</option>)}
                    </select>
                  </label>
                  <label className="text-sm font-bold text-slate-700">Excel yenye majina tu
                    <input type="file" accept=".xlsx,.xls,.csv" onChange={e => void handleOptionalFile(e)} className="mt-2 block w-full rounded-xl border border-slate-200 bg-white p-2.5 text-sm file:mr-2 file:rounded-lg file:border-0 file:bg-blue-50 file:px-3 file:py-2 file:font-bold file:text-blue-700"/>
                  </label>
                </div>
                <p className="mt-3 text-xs text-slate-500">Majina lazima yafanane na majina yaliyosajiliwa. Jina likiwiana kwa wanafunzi zaidi ya mmoja, mfumo hautabahatisha mwanafunzi.</p>
              </div>
              {optionalRows.length > 0 && <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="flex flex-col gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:justify-between"><div><h3 className="font-black text-slate-900">Majina yaliyosomwa</h3><p className="text-xs text-slate-500">{optionalRows.length} majina</p></div><button disabled={busy || !optionalSubjectId || optionalRows.every(r => !!r.error)} onClick={() => void saveOptionalImport()} className="rounded-xl bg-emerald-700 px-5 py-3 text-sm font-bold text-white disabled:opacity-50">{busy ? 'Inaongeza...' : 'Ongeza somo kwa majina haya'}</button></div>
                <div className="max-h-72 overflow-y-auto p-4"><div className="grid gap-2 sm:grid-cols-2">{optionalRows.map(row => <div key={row.row} className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2 text-sm"><span>{row.name}</span>{row.error && <span className="text-xs font-semibold text-rose-700">{row.error}</span>}</div>)}</div></div>
              </div>}
              {optionalOutcomes.length > 0 && <div className="rounded-2xl border border-slate-200 bg-white p-5"><h3 className="mb-3 font-black text-slate-900">Matokeo ya upakiaji</h3><div className="space-y-2">{optionalOutcomes.map((item, index) => <div key={index} className="flex items-start justify-between gap-3 border-b border-slate-100 py-2 text-sm"><span>{item.name}</span><span className={item.status === 'added' ? 'text-emerald-700' : 'text-rose-700'}>{item.message}</span></div>)}</div></div>}
            </section>}

            {tab === 'matrix' && <section className="space-y-5">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"><div><h2 className="text-lg font-black text-slate-900">Usajili kwa Excel yenye tiki</h2><p className="mt-1 text-sm text-slate-500">Excel itakuwa na Jina, Jinsia, Darasa na safu za masomo. Tiki inaonyesha mwanafunzi anasoma somo hilo.</p></div><button onClick={() => downloadWorkbook('matrix', availableSubjects, bootstrap.level)} className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm font-bold text-blue-800">Pakua template ya tiki</button></div>
                <div className="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-600">Weka alama <b>✓</b> au <b>x</b> kwenye masomo anayosomea. Masomo ya lazima yataongezwa kiotomatiki. {bootstrap.level === 'advanced' ? 'Kwa Advanced, tiki za masomo lazima zilingane na Combination iliyosanidiwa kwa darasa.' : ''}</div>
                <label className="mt-5 block"><span className="mb-2 block text-sm font-bold text-slate-700">Chagua Excel ya tiki</span><input type="file" accept=".xlsx,.xls,.csv" onChange={e => void handleBaseFile(e, 'matrix-import')} className="block w-full rounded-xl border border-slate-200 bg-white p-3 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-blue-50 file:px-3 file:py-2 file:font-bold file:text-blue-700"/></label>
              </div>
              {preview.length > 0 && <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="flex flex-col gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:justify-between"><div><h3 className="font-black text-slate-900">Uhakiki wa Excel yenye tiki</h3><p className="text-xs text-slate-500">{preview.length} mistari · {validPreview.length} sahihi · {invalidPreviewCount} yenye makosa</p></div><button disabled={busy || validPreview.length === 0} onClick={() => void saveBaseImport()} className="rounded-xl bg-emerald-700 px-5 py-3 text-sm font-bold text-white disabled:opacity-50">{busy ? 'Inahifadhi...' : 'Hifadhi walio sahihi (' + validPreview.length + ')'}</button></div>
                <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-4 py-3">Mstari</th><th className="px-4 py-3">Jina</th><th className="px-4 py-3">Jinsia</th><th className="px-4 py-3">Darasa</th><th className="px-4 py-3">Masomo</th><th className="px-4 py-3">Uhakiki</th></tr></thead><tbody>{preview.map(row => <tr key={row.row} className="border-t border-slate-100 align-top"><td className="px-4 py-3">{row.row}</td><td className="px-4 py-3 font-semibold">{row.name}</td><td className="px-4 py-3">{row.gender}</td><td className="px-4 py-3">{row.className}</td><td className="px-4 py-3">{row.subjects}</td><td className="px-4 py-3">{row.errors.length ? <span className="text-xs font-semibold text-rose-700">{row.errors.join(' ')}</span> : <span className="text-xs font-bold text-emerald-700">Sahihi</span>}</td></tr>)}</tbody></table></div>
              </div>}
            </section>}

            {tab === 'manage' && <section className="grid gap-5 lg:grid-cols-[.9fr_1.1fr]">
              <div className="space-y-4">
                <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <h2 className="text-lg font-black text-slate-900">Tafuta mwanafunzi</h2>
                  <p className="mt-1 text-sm text-slate-500">Tafuta kwa jina, kisha ongeza au ondoa somo la hiari.</p>
                  <form onSubmit={searchForStudent} className="mt-4 flex gap-2"><input value={manualQuery} onChange={e => setManualQuery(e.target.value)} placeholder="Andika jina la mwanafunzi..." className="min-w-0 flex-1 rounded-xl border border-slate-200 px-3 py-3 text-sm"/><button disabled={busy} className="rounded-xl bg-blue-700 px-4 py-3 text-sm font-bold text-white disabled:opacity-50">Tafuta</button></form>
                  {manualStudents.length > 0 && <div className="mt-4 space-y-2">{manualStudents.map(student => <button key={student.id} onClick={() => void selectStudent(student)} className={'block w-full rounded-xl border p-3 text-left ' + (selectedStudent?.id === student.id ? 'border-blue-300 bg-blue-50' : 'border-slate-200 hover:bg-slate-50')}><span className="block font-bold text-slate-900">{student.name}</span><span className="text-xs text-slate-500">{student.student_number} · {student.class_name}</span></button>)}</div>}
                </section>
                {selectedStudent && <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <h3 className="font-black text-slate-900">Ongeza somo la hiari</h3>
                  <p className="mt-1 text-sm text-slate-500">{selectedStudent.name} · {selectedStudent.class_name}</p>
                  <div className="mt-4 flex flex-col gap-2 sm:flex-row"><select value={manualSubjectId} onChange={e => setManualSubjectId(e.target.value)} className="min-w-0 flex-1 rounded-xl border border-slate-200 px-3 py-3 text-sm"><option value="">Chagua somo la hiari</option>{manualOptionalSubjects.map(s => <option key={s.id} value={s.id}>{s.code ? s.code + ' · ' : ''}{s.name}</option>)}</select><button disabled={busy || !manualSubjectId} onClick={() => void changeManualSubject('add', manualSubjectId)} className="rounded-xl bg-emerald-700 px-4 py-3 text-sm font-bold text-white disabled:opacity-50">Ongeza</button></div>
                  <p className="mt-2 text-xs text-slate-500">Masomo ya lazima na masomo ya Combination hayawezi kuondolewa.</p>
                </section>}
              </div>

              {selectedStudent ? <div className="space-y-4">
                <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <h2 className="font-black text-slate-900">Masomo anayosomea</h2>
                  <div className="mt-3 space-y-2">{selectedStudent.subjects.length ? selectedStudent.subjects.map(subject => <div key={subject.assignment_id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 px-3 py-3"><div><b className="text-sm text-slate-800">{subject.name}</b><span className="ml-2 text-xs text-slate-400">{subject.code}</span>{subject.is_compulsory && <span className="ml-2 rounded-full bg-slate-100 px-2 py-1 text-[10px] font-bold text-slate-600">LAZIMA</span>}</div>{subject.is_compulsory ? <span className="text-xs font-semibold text-slate-400">Linalindwa</span> : <button disabled={busy} onClick={() => void changeManualSubject('remove', subject.id)} className="text-xs font-bold text-rose-700 disabled:opacity-50">Ondoa</button>}</div>) : <p className="text-sm text-slate-500">Hakuna masomo yaliyopangwa kwa mwanafunzi huyu.</p>}</div>
                </section>
                <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <h2 className="font-black text-slate-900">Historia ya masomo</h2><p className="mt-1 text-xs text-slate-500">Mabadiliko yaliyofanyika, chanzo, mhusika na muda.</p>
                  <div className="mt-3 space-y-3">{history.length ? history.map(item => <div key={item.id} className="border-l-2 border-slate-200 pl-3"><div className="flex flex-wrap items-center gap-2"><b className="text-sm text-slate-800">{item.subject?.name || 'Somo'}</b><span className={'rounded-full px-2 py-0.5 text-[10px] font-bold ' + (item.action === 'added' ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700')}>{item.action === 'added' ? 'Limeongezwa' : 'Limeondolewa'}</span></div><p className="mt-1 text-xs text-slate-500">{sourceLabel(item.source)} · {item.actor} · {dateLabel(item.created_at)}</p></div>) : <p className="text-sm text-slate-500">Hakuna historia ya masomo bado.</p>}</div>
                </section>
              </div> : <section className="flex min-h-64 items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">Tafuta mwanafunzi na umchague ili kuona masomo na historia yake.</section>}
            </section>}
          </>
        )}
      </main>
    </AppLayout>
  )
}
