import React, { useEffect, useMemo, useState } from 'react';
import './StudentsDashboard.css';

const LEVELS = {
  primary: { title: 'Primary', subtitle: 'Usimamizi wa wanafunzi wa shule ya msingi', grades: ['I', 'II', 'III', 'IV', 'V', 'VI'] },
  secondary: { title: 'Secondary', subtitle: 'Usimamizi wa wanafunzi wa sekondari', grades: ['I', 'II', 'III', 'IV'] },
  advanced: { title: 'Advance', subtitle: 'Usimamizi wa wanafunzi wa kidato cha tano na sita', grades: ['V', 'VI'] }
};

const fullName = student => [student?.first_name, student?.middle_name, student?.last_name].filter(Boolean).join(' ') || 'Jina halijapatikana';
const romanToNumber = value => ({ I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6 })[value] || null;

function gradeNumber(name, level) {
  const value = String(name || '').trim().toUpperCase();
  const roman = value.match(/(?:^|\\s)(I{1,3}|IV|V|VI|1|2|3|4|5|6)(?:$|\\s)/);
  if (!roman) return null;
  const token = roman[1];
  const number = /^\\d$/.test(token) ? Number(token) : romanToNumber(token);
  if (level === 'primary' && number >= 1 && number <= 6) return number;
  if (level === 'secondary' && number >= 1 && number <= 4) return number;
  if (level === 'advanced' && number >= 5 && number <= 6) return number;
  return null;
}

function StatCard({ label, value, tone, icon, onClick, hint = 'Bonyeza kuona majina' }) {
  return <button type="button" className={`students-stat-card ${tone}`} onClick={onClick}>
    <span className="students-stat-icon" aria-hidden="true">{icon}</span>
    <span className="students-stat-label">{label}</span>
    <strong>{Number(value || 0).toLocaleString('sw-TZ')}</strong>
    <span className="students-stat-hint">{hint}<span aria-hidden="true">↗</span></span>
  </button>;
}

function StudentList({ title, students, onClose }) {
  return <section className="students-list-panel" aria-live="polite">
    <div className="students-list-heading">
      <div><p className="students-eyebrow">ORODHA YA WANAFUNZI</p><h2>{title}</h2><p>{students.length.toLocaleString('sw-TZ')} wanafunzi</p></div>
      <button type="button" className="students-close" onClick={onClose}>Funga <span aria-hidden="true">×</span></button>
    </div>
    {students.length ? <div className="students-name-list">
      {students.map((student, index) => <div className="students-name-row" key={student.id || index}>
        <span className="students-name-avatar">{(student.first_name || 'M').slice(0, 1).toUpperCase()}</span>
        <span className="students-name-copy"><strong>{fullName(student)}</strong><small>{student.student_number || 'Bila namba ya usajili'}</small></span>
        <span className={`students-gender-tag ${student.gender || 'unknown'}`}>{student.gender === 'male' ? 'Mvulana' : student.gender === 'female' ? 'Msichana' : 'Haijabainishwa'}</span>
      </div>)}
    </div> : <div className="students-empty">Hakuna wanafunzi waliopatikana kwenye kundi hili.</div>}
  </section>;
}

export default function StudentsDashboard({ db, scope }) {
  const [levels, setLevels] = useState([]);
  const [level, setLevel] = useState('');
  const [students, setStudents] = useState([]);
  const [classes, setClasses] = useState([]);
  const [enrollments, setEnrollments] = useState([]);
  const [yearName, setYearName] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [detail, setDetail] = useState(null);

  useEffect(() => {
    let live = true;
    async function load() {
      setLoading(true);
      setError('');
      setDetail(null);
      try {
        let levelQuery = db.from('branch_levels').select('level').eq('school_id', scope.school_id);
        if (scope.branch_id) levelQuery = levelQuery.eq('branch_id', scope.branch_id);
        const levelResult = await levelQuery;
        if (levelResult.error) throw levelResult.error;

        let yearQuery = db.from('academic_years').select('id,name,is_current,starts_on').eq('school_id', scope.school_id);
        if (scope.branch_id) yearQuery = yearQuery.eq('branch_id', scope.branch_id);
        const yearResult = await yearQuery.order('is_current', { ascending: false }).order('starts_on', { ascending: false }).limit(1);
        if (yearResult.error) throw yearResult.error;
        const currentYear = yearResult.data?.[0] || null;

        let classQuery = db.from('classes').select('id,name,level,academic_year_id').eq('school_id', scope.school_id);
        if (scope.branch_id) classQuery = classQuery.eq('branch_id', scope.branch_id);
        if (currentYear?.id) classQuery = classQuery.eq('academic_year_id', currentYear.id);
        const classResult = await classQuery.order('name');
        if (classResult.error) throw classResult.error;

        let studentQuery = db.from('students').select('id,student_number,first_name,middle_name,last_name,gender,status').eq('school_id', scope.school_id);
        if (scope.branch_id) studentQuery = studentQuery.eq('branch_id', scope.branch_id);
        const studentResult = await studentQuery.order('first_name');
        if (studentResult.error) throw studentResult.error;

        let enrollmentQuery = db.from('student_enrollments').select('id,student_id,class_id,academic_year_id,status').eq('school_id', scope.school_id).eq('status', 'active');
        if (scope.branch_id) enrollmentQuery = enrollmentQuery.eq('branch_id', scope.branch_id);
        if (currentYear?.id) enrollmentQuery = enrollmentQuery.eq('academic_year_id', currentYear.id);
        const enrollmentResult = await enrollmentQuery;
        if (enrollmentResult.error) throw enrollmentResult.error;

        if (!live) return;
        const configured = [...new Set((levelResult.data || []).map(row => row.level).filter(value => LEVELS[value]))];
        const available = configured.length ? configured : [...new Set((classResult.data || []).map(row => row.level).filter(value => LEVELS[value]))];
        setLevels(available);
        setLevel(current => available.includes(current) ? current : available[0] || '');
        setStudents((studentResult.data || []).filter(student => student.status !== 'inactive'));
        setClasses(classResult.data || []);
        setEnrollments(enrollmentResult.data || []);
        setYearName(currentYear?.name || '');
      } catch (err) {
        if (live) setError(err?.message || 'Imeshindikana kupakia taarifa za wanafunzi.');
      } finally {
        if (live) setLoading(false);
      }
    }
    load();
    return () => { live = false; };
  }, [db, scope.school_id, scope.branch_id]);

  const levelStudents = useMemo(() => {
    const ids = new Set(enrollments.filter(enrollment => classes.some(item => item.id === enrollment.class_id && item.level === level)).map(item => item.student_id));
    return students.filter(student => ids.has(student.id));
  }, [students, enrollments, classes, level]);

  const activeClasses = useMemo(() => classes.filter(item => item.level === level), [classes, level]);
  const activeEnrollments = useMemo(() => enrollments.filter(enrollment => activeClasses.some(item => item.id === enrollment.class_id)), [enrollments, activeClasses]);
  const enrolledIds = useMemo(() => new Set(activeEnrollments.map(item => item.student_id)), [activeEnrollments]);
  const displayedStudents = levelStudents.length ? levelStudents : students.filter(student => enrolledIds.has(student.id));
  const male = displayedStudents.filter(student => student.gender === 'male');
  const female = displayedStudents.filter(student => student.gender === 'female');

  const gradeCards = useMemo(() => {
    if (!LEVELS[level]) return [];
    return LEVELS[level].grades.map(grade => {
      const number = romanToNumber(grade);
      const matchingClasses = activeClasses.filter(item => gradeNumber(item.name, level) === number);
      const classIds = new Set(matchingClasses.map(item => item.id));
      const studentIds = new Set(activeEnrollments.filter(item => classIds.has(item.class_id)).map(item => item.student_id));
      return { label: level === 'primary' ? `Darasa la ${grade}` : `Form ${grade}`, count: students.filter(student => studentIds.has(student.id)).length, students: students.filter(student => studentIds.has(student.id)) };
    });
  }, [level, activeClasses, activeEnrollments, students]);

  const combinationCards = useMemo(() => {
    if (level !== 'advanced') return [];
    const grouped = new Map();
    activeClasses.forEach(classItem => {
      const label = String(classItem.name || '').trim()
        .replace(/^(?:FORM\\s*|KIDATO(?:\\s+CHA)?\\s*)?(?:V|VI)\\s*[-:–]?\\s*/i, '')
        .replace(/\\s*[-:–]?\\s*(?:FORM\\s*|KIDATO(?:\\s+CHA)?\\s*)(?:V|VI)$/i, '')
        .trim();
      if (!label) return;
      if (!grouped.has(label)) grouped.set(label, new Set());
      activeEnrollments.filter(item => item.class_id === classItem.id).forEach(item => grouped.get(label).add(item.student_id));
    });
    return [...grouped.entries()].map(([label, ids]) => {
      const list = students.filter(student => ids.has(student.id));
      return { label, count: list.length, students: list };
    }).filter(item => item.count > 0);
  }, [level, activeClasses, activeEnrollments, students]);

  function openList(title, list) {
    setDetail({ title, students: [...list].sort((a, b) => fullName(a).localeCompare(fullName(b), 'sw')) });
  }

  if (loading) return <div className="students-dashboard"><div className="students-loading"><span className="students-spinner"/><p>Inapakia takwimu za wanafunzi…</p></div></div>;

  return <div className="students-dashboard">
    <header className="students-page-heading">
      <div><p className="students-eyebrow">USIMAMIZI WA SHULE</p><h1>Wanafunzi</h1><p>Muhtasari wa wanafunzi na usajili wa madarasa.</p></div>
      {yearName && <span className="students-year-pill">Mwaka wa masomo · {yearName}</span>}
    </header>

    {error && <div className="students-error" role="alert">{error}</div>}
    {!error && !levels.length && <div className="students-empty-config"><strong>Aina ya shule haijawekwa bado</strong><p>Weka ngazi ya elimu kwenye mipangilio ya tawi ili Dashboard ionyeshe Primary, Secondary au Advance.</p></div>}

    {levels.length > 1 && <nav className="students-level-tabs" aria-label="Chagua ngazi ya elimu">
      {levels.map(item => <button key={item} type="button" className={level === item ? 'active' : ''} onClick={() => { setLevel(item); setDetail(null); }}>{LEVELS[item].title}</button>)}
    </nav>}

    {LEVELS[level] && <>
      <div className="students-level-intro"><div><span className="students-level-label">{LEVELS[level].title}</span><h2>Muhtasari wa {LEVELS[level].title}</h2><p>{LEVELS[level].subtitle}</p></div><span className="students-branch-label">{scope.branch?.name || 'Tawi kuu'}</span></div>

      <section className="students-stats-grid" aria-label="Takwimu za wanafunzi">
        <StatCard label="Jumla ya wanafunzi" value={displayedStudents.length} tone="total" icon="♧" onClick={() => openList('Wanafunzi wote', displayedStudents)}/>
        <StatCard label="Wavulana" value={male.length} tone="boys" icon="♂" onClick={() => openList('Wavulana', male)}/>
        <StatCard label="Wasichana" value={female.length} tone="girls" icon="♀" onClick={() => openList('Wasichana', female)}/>
        <StatCard label={level === 'primary' ? 'Madarasa' : level === 'advanced' ? 'Combinations' : 'Vidato'} value={level === 'primary' ? 6 : level === 'secondary' ? 4 : combinationCards.length} tone="groups" icon="▦" hint="Bonyeza kuona wanafunzi" onClick={() => openList('Wanafunzi wote', displayedStudents)}/>
      </section>

      {level === 'advanced' ? <>
        <section className="students-section">
          <div className="students-section-heading"><div><h2>Idadi kwa kila kidato</h2><p>Bonyeza kidato kuona majina ya wanafunzi.</p></div></div>
          <div className="students-grade-grid two">
            {['V', 'VI'].map(grade => {
              const number = romanToNumber(grade);
              const matchingClasses = activeClasses.filter(item => gradeNumber(item.name, level) === number);
              const ids = new Set(activeEnrollments.filter(item => matchingClasses.some(classItem => classItem.id === item.class_id)).map(item => item.student_id));
              const list = students.filter(student => ids.has(student.id));
              return <StatCard key={grade} label={`Form ${grade}`} value={list.length} tone="grade" icon="▤" onClick={() => openList(`Wanafunzi wa Form ${grade}`, list)}/>;
            })}
          </div>
        </section>
        <section className="students-section">
          <div className="students-section-heading"><div><h2>Idadi kwa kila Combination</h2><p>Combinations zitaonekana kulingana na madarasa yaliyosajiliwa na wanafunzi waliopo.</p></div></div>
          {combinationCards.length ? <div className="students-combination-grid">
            {combinationCards.map(item => <StatCard key={item.label} label={item.label} value={item.count} tone="combination" icon="⌘" onClick={() => openList(`Wanafunzi wa ${item.label}`, item.students)}/>)}
          </div> : <div className="students-empty">Hakuna Combination yenye wanafunzi waliosajiliwa kwenye mwaka huu wa masomo.</div>}
        </section>
      </> : <section className="students-section">
        <div className="students-section-heading"><div><h2>{level === 'primary' ? 'Idadi kwa kila darasa' : 'Idadi kwa kila kidato'}</h2><p>Bonyeza kadi kuona majina ya wanafunzi wa kundi husika.</p></div></div>
        <div className={`students-grade-grid ${level}`}>
          {gradeCards.map(item => <StatCard key={item.label} label={item.label} value={item.count} tone="grade" icon="▤" onClick={() => openList(`Wanafunzi wa ${item.label}`, item.students)}/>)}
        </div>
      </section>}

      {detail && <StudentList title={detail.title} students={detail.students} onClose={() => setDetail(null)}/>}
    </>}
  </div>;
}
