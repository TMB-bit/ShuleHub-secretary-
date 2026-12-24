import React, { useEffect, useMemo, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import './style.css';
import StudentsDashboard from './StudentsDashboard.jsx';
import IntroScreen from './components/Intro/IntroScreen.jsx';
import './styles/variables.css';
import './styles/typography.css';
import './styles/main.css';
import './styles/responsive.css';
import './styles/dashboard.css';
import './styles/students.css';
import './styles/reports.css';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY;
const sb = url && key ? createClient(url, key) : null;

const menuGroups = [
  { label: 'Menyu Kuu', items: [
    ['Dashibodi', 'dashboard'], ['Wanafunzi', 'students'],
    ['Walimu', 'profiles'], ['Madarasa', 'classes']
  ]},
  { label: 'Mitihani na Matokeo', items: [
    ['Mitihani', 'examinations'], ['Matokeo', 'results'], ['Ripoti', 'reports']
  ]}
];

const pages = {
  students: { title: 'Wanafunzi', table: 'students', description: 'Orodha ya wanafunzi wa shule na tawi ulilopangiwa.', columns: [['student_number','Namba'],['first_name','Jina la kwanza'],['middle_name','Jina la kati'],['last_name','Jina la mwisho'],['gender','Jinsia'],['guardian_name','Mzazi/Mlezi'],['guardian_phone','Simu ya mlezi'],['status','Hali']] },
  profiles: { title: 'Walimu na Watumishi', table: 'teachers', description: 'Taarifa za walimu na watumishi waliopo kwenye shule.', columns: [['employee_number','Namba ya ajira'],['first_name','Jina la kwanza'],['last_name','Jina la mwisho'],['phone','Simu'],['email','Barua pepe'],['status','Hali']] },
  classes: { title: 'Madarasa na Vidato', table: 'classes', description: 'Madarasa yaliyosajiliwa kwa ngazi na tawi husika.', columns: [['name','Jina la darasa'],['level','Ngazi'],['academic_year_id','Mwaka wa masomo']] },
  subjects: { title: 'Masomo', table: 'subjects', description: 'Masomo yaliyowekwa kwa ngazi, mkondo na aina yake.', columns: [['name','Somo'],['level','Ngazi'],['stream','Mkondo'],['subject_kind','Aina'],['is_compulsory','Lazima'],['is_offered','Linafundishwa']] },
  examinations: { title: 'Mitihani', table: 'exams', description: 'Mitihani iliyopangwa kwa shule na tawi husika.', columns: [['name','Jina la mtihani'],['level','Ngazi'],['term_name','Muhula'],['starts_on','Tarehe']] },
  results: { title: 'Matokeo', table: 'exam_results', description: 'Rekodi za matokeo zilizohifadhiwa kwenye mfumo.', columns: [['exam_id','Mtihani'],['student_id','Mwanafunzi'],['subject_id','Somo'],['marks','Alama'],['grade','Daraja'],['remarks','Maoni']] },
  timetable: { title: 'Ratiba za Masomo', table: 'timetable_entries', description: 'Vipindi vya masomo kwa siku, darasa na muda.', columns: [['day_of_week','Siku'],['starts_at','Muda wa kuanza'],['ends_at','Muda wa kumaliza'],['class_id','Darasa'],['subject_id','Somo'],['teacher_id','Mwalimu'],['room','Chumba']] },
  attendance: { title: 'Mahudhurio', table: 'attendance', description: 'Rekodi za mahudhurio ya wanafunzi.', columns: [['attendance_date','Tarehe'],['student_id','Mwanafunzi'],['class_id','Darasa'],['status','Hali'],['remarks','Maelezo']] },
  'teacher-assignments': { title: 'Ugawaji wa Walimu', table: 'teacher_subjects', description: 'Uhusiano wa mwalimu, somo na darasa.', columns: [['teacher_id','Mwalimu'],['subject_id','Somo'],['class_id','Darasa']] }
};

const formatValue = (value) => {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'Ndiyo' : 'Hapana';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
};

function Icon({ name }) {
  const paths = {
    dashboard: 'M3 10.5 12 3l9 7.5M5.5 9v11h13V9M9 20v-6h6v6',
    users: 'M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M20 8v6m3-3h-6',
    calendar: 'M8 3v4m8-4v4M4 9h16M5 5h14a1 1 0 0 1 1 1v13H4V6a1 1 0 0 1 1-1Z',
    chart: 'M4 19V5m0 14h17M8 15v-4m4 4V7m4 8v-6',
    book: 'M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 1 4 17.5zM4 16h16',
    message: 'M4 5h16v11H9l-5 4z',
    settings: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM4 12l-2-1 2-4 2 1 2-2-1-2 4-2 1 2h3l1-2 4 2-1 2 2 2 2-1 2 4-2 1v3l2 1-2 4-2-1-2 2 1 2-4 2-1-2h-3l-1 2-4-2 1-2-2-2-2 1-2-4 2-1z',
    logout: 'M10 17l5-5-5-5m5 5H3m10-9h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6',
    user: 'M20 21a8 8 0 0 0-16 0M12 13a5 5 0 1 0 0-10 5 5 0 0 0 0 10',
    school: 'M3 10 12 4l9 6M5 9v11h14V9M9 20v-6h6',
    file: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13h8M8 17h8'
  };
  return <svg className="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name] || paths.book}/></svg>;
}

function Login({ onLogin }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showHelp, setShowHelp] = useState(false);

  async function submit(event) {
    event.preventDefault();
    if (!(/^(?=.*[A-Za-z])(?=.*\\d)[A-Za-z\\d]{8,12}$/.test(password) || /^\\d{8,12}$/.test(password))) {
      setError('Tumia nenosiri lenye herufi na namba (8–12), au PIN ya zamani yenye tarakimu 8–12.');
      return;
    }
    setBusy(true);
    setError('');
    try { await onLogin(password); }
    catch (e) { setError(e instanceof Error ? e.message : 'Imeshindikana kuingia. Jaribu tena.'); }
    finally { setBusy(false); }
  }

  return <div className="login-screen">
    <header className="login-top">
      <div className="brand-mark">S</div>
      <div><b>Shule<span>Hub</span></b></div>
    </header>
    <section className="login-card">
      <h1>Karibu tena</h1>
      <p className="login-subtitle">Secretary Login</p>
      <form onSubmit={submit}>
        <label htmlFor="secretary-password">Nenosiri</label>
        <div className="login-password-wrap">
          <input
            id="secretary-password"
            className="login-password-input"
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            minLength={8}
            maxLength={12}
            required
            value={password}
            onChange={e => setPassword(e.target.value.replace(/[^A-Za-z0-9]/g, '').slice(0, 12))}
            placeholder="Ingiza nenosiri"
          />
          <button className="login-eye" type="button" onClick={() => setShowPassword(v => !v)} aria-label={showPassword ? 'Ficha nenosiri' : 'Onyesha nenosiri'}>
            {showPassword ? 'Ficha' : 'Onyesha'}
          </button>
        </div>
        <div className="login-forgot-row">
          <button className="login-forgot" type="button" onClick={() => setShowHelp(v => !v)}>Umesahau nenosiri?</button>
        </div>
        {showHelp && <p className="login-help-note">Wasiliana na mmiliki wa shule.</p>}
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary-btn full login-submit" disabled={busy || password.length < 8}>{busy ? 'Inathibitisha…' : 'Ingia'}</button>
      </form>
    </section>
    <footer className="login-footer">ShuleHub</footer>
  </div>;
}
function SchoolBrand({ schoolName, schoolLogo, className = '' }) {
  const [imageFailed, setImageFailed] = useState(false);
  return <div className={'school-brand ' + className}>
    {schoolLogo && !imageFailed
      ? <img className="school-brand-logo" src={schoolLogo} alt={'Nembo ya ' + (schoolName || 'shule')} onError={() => setImageFailed(true)}/>
      : <div className="brand-mark" aria-label="ShuleHub">S</div>}
    <div className="school-brand-copy"><b>{schoolName || 'Shule'}</b><small>SECRETARY PORTAL</small></div>
  </div>;
}

function UserAvatar({ name, imageUrl, className = '' }) {
  const [imageFailed, setImageFailed] = useState(false);
  if (imageUrl && !imageFailed) return <img className={'user-avatar ' + className} src={imageUrl} alt={'Picha ya ' + (name || 'Secretary')} onError={() => setImageFailed(true)}/>;
  return <span className={'user-avatar avatar-fallback ' + className}>{(name || 'S').trim().slice(0,1).toUpperCase()}</span>;
}

function Sidebar({ active, onNavigate, onLogout, displayName, schoolName, schoolLogo, avatarUrl, mobileOpen, closeMobile }) {
  const [expanded, setExpanded] = useState({'Menyu Kuu':true,'Mitihani na Matokeo':true});
  const content = <div className="sidebar-inner">
    <SchoolBrand schoolName={schoolName} schoolLogo={schoolLogo} className="sidebar-brand"/>
    <nav className="side-nav" aria-label="Menyu ya mfumo">
      {menuGroups.map(group=><section className="nav-group" key={group.label}>
        <button className="group-toggle" aria-expanded={!!expanded[group.label]} onClick={()=>setExpanded(v=>({...v,[group.label]:!v[group.label]}))}>{group.label}<span>{expanded[group.label]?'⌄':'›'}</span></button>
        {expanded[group.label] && group.items.map(([label,key])=><button key={key} className={'nav-link '+(active===key?'active':'')} onClick={()=>{onNavigate(key);closeMobile();}}>
          <Icon name={key==='dashboard'?'dashboard':key==='students'||key==='profiles'?'users':key==='classes'?'book':key==='examinations'?'calendar':key==='results'?'chart':'book'}/>
          <span>{label}</span>{active===key&&<i/>}
        </button>)}
      </section>)}
    </nav>
    <div className="sidebar-account"><UserAvatar name={displayName} imageUrl={avatarUrl}/><div className="account-copy"><b>{displayName || 'Secretary'}</b><small>{schoolName || 'Shule'}</small></div></div>
    <button className="logout-btn" onClick={onLogout}><Icon name="logout"/> Toka kwenye mfumo</button>
  </div>;
  return <><aside className="sidebar desktop-sidebar">{content}</aside>{mobileOpen && <div className="mobile-sidebar-wrap"><button className="mobile-scrim" aria-label="Funga menyu" onClick={closeMobile}/><aside className="sidebar mobile-sidebar">{content}</aside></div>}</>;
}

function ProfileMenu({ displayName, email, roleLabel, schoolName, avatarUrl, onNavigate, onLogout }) {
  const [open, setOpen] = useState(false);
  return <div className="profile-menu">
    <button type="button" className={'profile-trigger ' + (open ? 'is-open' : '')} aria-expanded={open} aria-label="Fungua taarifa za akaunti" onClick={()=>setOpen(v=>!v)}>
      <UserAvatar name={displayName} imageUrl={avatarUrl}/><span className="profile-trigger-copy"><b>{displayName || 'Secretary'}</b><small>{roleLabel}</small></span><span className="profile-chevron">⌄</span>
    </button>
    {open && <div className="profile-dropdown">
      <div className="profile-dropdown-heading"><UserAvatar name={displayName} imageUrl={avatarUrl}/><div><b>{displayName || 'Secretary'}</b><small>{roleLabel}</small></div></div>
      <div className="profile-detail"><span>Shule</span><b>{schoolName || '—'}</b></div>
      <div className="profile-detail"><span>Barua pepe</span><b>{email || 'Haijawekwa'}</b></div>
      <button type="button" className="profile-action" onClick={()=>{setOpen(false);onNavigate('settings');}}><Icon name="settings"/> Mipangilio ya akaunti</button>
      <button type="button" className="profile-action profile-logout" onClick={onLogout}><Icon name="logout"/> Toka kwenye akaunti</button>
    </div>}
  </div>;
}
function Dashboard({ school, scope, onNavigate }) {
  const [stats,setStats]=useState({students:0,teachers:0,classes:0,exams:0,results:0,timetable:0});
  const [recent,setRecent]=useState([]);
  const [loading,setLoading]=useState(true);
  const [loadError,setLoadError]=useState('');
  useEffect(()=>{
    let live=true;
    const run=async()=>{
      setLoading(true);setLoadError('');
      const tables=['students','teachers','classes','exams','exam_results','timetable_entries'];
      const responses=await Promise.all(tables.map(table=>{
        let q=sb.from(table).select('id',{count:'exact',head:true}).eq('school_id',scope.school_id);
        if(scope.branch_id) q=q.eq('branch_id',scope.branch_id);
        return q;
      }));
      const next={students:0,teachers:0,classes:0,exams:0,results:0,timetable:0};
      const keys=['students','teachers','classes','exams','results','timetable'];
      responses.forEach((r,i)=>{next[keys[i]]=r.count||0;});
      const studentQuery=sb.from('students').select('id,student_number,first_name,middle_name,last_name,status,created_at').eq('school_id',scope.school_id).order('created_at',{ascending:false}).limit(5);
      const recentRes=scope.branch_id?await studentQuery.eq('branch_id',scope.branch_id):await studentQuery;
      if(live){setStats(next);setRecent(recentRes.data||[]);setLoadError(responses.find(r=>r.error)?.error?.message||recentRes.error?.message||'');setLoading(false);}
    };
    run().catch(e=>{if(live){setLoadError(e.message||'Imeshindikana kupakia dashibodi');setLoading(false);}});
    return()=>{live=false;};
  },[scope.school_id,scope.branch_id]);
  const hour=new Date().getHours();
  const greeting=hour<12?'Habari za Asubuhi':hour<16?'Habari za Mchana':hour<19?'Habari za Jioni':'Habari za Usiku';
  const today=new Date().toLocaleDateString('sw-TZ',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
  const cards=[['Wanafunzi',stats.students,'students','blue'],['Walimu',stats.teachers,'profiles','violet'],['Madarasa',stats.classes,'classes','amber'],['Mitihani',stats.exams,'examinations','green'],['Matokeo',stats.results,'results','rose'],['Vipindi vya ratiba',stats.timetable,'timetable','cyan']];
  return <div className="page-stack sh-secretary-dashboard">
    <section className="hero-panel"><div><span className="online-pill"><i/> MFUMO UPO HEWANI</span><p className="hero-date">{today}</p><h1>{greeting}, {scope.display_name||'Secretary'}</h1><p>Karibu kwenye kituo chako cha usimamizi. Hapa unaweza kuona shughuli na taarifa muhimu za shule kwa haraka.</p></div><div className="hero-school"><small>SHULE INAYOSIMAMIWA</small><b>{school.name}</b><span>{scope.branch?.name||'Tawi kuu'}</span></div></section>
    {loadError&&<div className="notice warning">Baadhi ya takwimu hazikupatikana: {loadError}</div>}
    <section><div className="section-head"><div><h2>Muhtasari wa mfumo</h2><p>Takwimu kutoka kwenye hifadhidata ya shule yako</p></div><span className="live-state"><i className={loading?'loading-dot':''}/>{loading?'Inapakia taarifa':'Taarifa zimepakiwa'}</span></div>
      <div className="stats-grid">{cards.map(([label,value,to,tone])=><button key={label} className="stat-card" onClick={()=>onNavigate(to)}><span className={'stat-icon '+tone}><Icon name={to==='classes'?'book':to==='examinations'||to==='results'?'chart':'users'}/></span><span className="stat-label">{label}</span><b>{loading?'—':Number(value).toLocaleString('sw-TZ')}</b><small>Angalia taarifa <span>→</span></small></button>)}</div>
    </section>
    <section><div className="section-head"><div><h2>Vitendo vya haraka</h2><p>Fikia kazi unazotumia mara nyingi</p></div></div><div className="quick-grid">
      {[['Sajili mwanafunzi','students','＋','blue'],['Simamia walimu','profiles','♙','violet'],['Panga ratiba','timetable','▦','green'],['Tengeneza ripoti','reports','▤','amber'],['Ingiza matokeo','results','↗','rose'],['Mawasiliano ya walimu','staff-communication','✉','cyan']].map(([label,to,icon,tone])=><button className="quick-card" key={to} onClick={()=>onNavigate(to)}><span className={'quick-icon '+tone}>{icon}</span><b>{label}</b><span>Fungua sehemu <i>→</i></span></button>)}
    </div></section>
    <section className="content-card"><div className="section-head"><div><h2>Wanafunzi waliosajiliwa hivi karibuni</h2><p>Rekodi za hivi karibuni kutoka shule yako</p></div><button className="text-action" onClick={()=>onNavigate('students')}>Ona wote →</button></div>
      {loading?<div className="empty-state">Inapakia wanafunzi…</div>:recent.length?<div className="recent-list">{recent.map(s=><div className="recent-row" key={s.id}><div className="avatar student-avatar">{(s.first_name||'M').slice(0,1)}</div><div><b>{[s.first_name,s.middle_name,s.last_name].filter(Boolean).join(' ')}</b><small>{s.student_number||'Bila namba ya usajili'}</small></div><span className="status-tag">{s.status||'Active'}</span></div>)}</div>:<div className="empty-state">Hakuna mwanafunzi aliyesajiliwa bado.</div>}
    </section>
  </div>;
}

const editorFields = {
  students: [
    {key:'student_number',label:'Namba ya mwanafunzi',required:true},
    {key:'first_name',label:'Jina la kwanza',required:true},
    {key:'middle_name',label:'Jina la kati'},
    {key:'last_name',label:'Jina la mwisho',required:true},
    {key:'gender',label:'Jinsia',type:'select',options:[['unspecified','Haijabainishwa'],['male','Me'],['female','Ke'],['other','Nyingine']]},
    {key:'date_of_birth',label:'Tarehe ya kuzaliwa',type:'date'},
    {key:'guardian_name',label:'Jina la mzazi/mlezi'},
    {key:'guardian_phone',label:'Simu ya mzazi/mlezi'},
    {key:'status',label:'Hali',type:'select',options:[['active','Anaendelea'],['inactive','Hajasajiliwa kwa sasa']]}
  ],
  teachers: [
    {key:'first_name',label:'Jina la kwanza',required:true},
    {key:'last_name',label:'Jina la mwisho',required:true},
    {key:'employee_number',label:'Namba ya ajira'},
    {key:'phone',label:'Namba ya simu'},
    {key:'email',label:'Barua pepe',type:'email'},
    {key:'status',label:'Hali',type:'select',options:[['active','Anafanya kazi'],['inactive','Hafanyi kazi kwa sasa']]}
  ],
  classes: [
    {key:'name',label:'Jina la darasa/ kidato',required:true},
    {key:'level',label:'Ngazi ya elimu',type:'select',required:true,options:[['primary','Msingi'],['secondary','Sekondari'],['advanced','Advanced']]},
  ],
  subjects: [
    {key:'name',label:'Jina la somo',required:true},
    {key:'level',label:'Ngazi ya elimu',type:'select',required:true,options:[['primary','Msingi'],['secondary','Sekondari'],['advanced','Advanced']]},
    {key:'code',label:'Msimbo wa somo'},
    {key:'stream',label:'Mkondo',type:'select',options:[['general','General'],['vocational','Vocational']]},
    {key:'subject_kind',label:'Aina ya somo',type:'select',options:[['subject','Somo'],['learning_area','Learning area'],['vocational_field','Vocational field']]},
    {key:'learning_area',label:'Learning area'},
    {key:'is_compulsory',label:'Somo la lazima',type:'checkbox'},
    {key:'is_offered',label:'Somo linafundishwa',type:'checkbox'}
  ],
  exams: [
    {key:'name',label:'Jina la mtihani',required:true},
    {key:'level',label:'Ngazi ya elimu',type:'select',required:true,options:[['primary','Msingi'],['secondary','Sekondari'],['advanced','Advanced']]},
    {key:'term_name',label:'Muhula'},
    {key:'starts_on',label:'Tarehe ya kuanza',type:'date'}
  ]
};

function DataPage({ page, scope }) {
  const [rows,setRows]=useState([]);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  const [search,setSearch]=useState('');
  const [currentPage,setCurrentPage]=useState(1);
  const [pageSize,setPageSize]=useState(10);
  const [sort,setSort]=useState({key:page.columns[0]?.[0]||'id',direction:'asc'});
  const [editing,setEditing]=useState(null);
  const [form,setForm]=useState({});
  const [saving,setSaving]=useState(false);
  const [branches,setBranches]=useState([]);
  const [formBranch,setFormBranch]=useState(scope.branch_id||'');
  const fields=editorFields[page.table]||null;

  async function loadRows(){
    setLoading(true);setError('');
    let q=sb.from(page.table).select('*').eq('school_id',scope.school_id).limit(250);
    if(scope.branch_id) q=q.eq('branch_id',scope.branch_id);
    const result=await q;
    if(result.error){setError(result.error.message);setRows([]);}
    else setRows(result.data||[]);
    setLoading(false);
  }
  useEffect(()=>{
    let live=true;
    async function load(){
      setLoading(true);setError('');
      let q=sb.from(page.table).select('*').eq('school_id',scope.school_id).limit(250);
      if(scope.branch_id) q=q.eq('branch_id',scope.branch_id);
      const result=await q;
      if(!live)return;
      if(result.error){setError(result.error.message);setRows([]);}
      else setRows(result.data||[]);
      setLoading(false);
    }
    load().catch(e=>{if(live){setError(e.message||'Imeshindikana kupakia taarifa');setLoading(false);}});
    if(!scope.branch_id){
      sb.from('branches').select('id,name,is_headquarters').eq('school_id',scope.school_id).order('is_headquarters',{ascending:false}).then(({data})=>{
        if(live){setBranches(data||[]);if(data?.length)setFormBranch(data[0].id);}
      });
    }
    return()=>{live=false;};
  },[page.table,scope.school_id,scope.branch_id]);

  const filtered=useMemo(()=>{
    const matching=rows.filter(row=>page.columns.some(([key])=>formatValue(row[key]).toLowerCase().includes(search.toLowerCase())));
    return [...matching].sort((a,b)=>{
      const comparison=formatValue(a[sort.key]).localeCompare(formatValue(b[sort.key]),'sw',{numeric:true,sensitivity:'base'});
      return sort.direction==='asc'?comparison:-comparison;
    });
  },[rows,search,page.columns,sort]);
  const pageCount=Math.max(1,Math.ceil(filtered.length/pageSize));
  const pageRows=filtered.slice((currentPage-1)*pageSize,currentPage*pageSize);
  useEffect(()=>{if(currentPage>pageCount)setCurrentPage(pageCount);},[currentPage,pageCount]);
  function openCreate(){setEditing(null);setForm(fields?.reduce((acc,field)=>({...acc,[field.key]:field.key==='is_offered'?true:field.type==='checkbox'?false:(field.key==='gender'?'unspecified':field.key==='status'?'active':field.key==='stream'?'general':field.key==='subject_kind'?'subject':field.key==='is_offered'?true:'' )}),{})||{});setFormBranch(scope.branch_id||branches[0]?.id||'');}
  function openEdit(row){setEditing(row);setForm(fields?.reduce((acc,field)=>({...acc,[field.key]:row[field.key]??(field.type==='checkbox'?false:'')}),{})||{});setFormBranch(row.branch_id||scope.branch_id||branches[0]?.id||'');}
  async function save(event){
    event.preventDefault();if(!fields)return;
    if(!scope.branch_id&&!formBranch){setError('Chagua tawi kabla ya kuhifadhi rekodi.');return;}
    setSaving(true);setError('');
    const payload={...form,school_id:scope.school_id,branch_id:scope.branch_id||formBranch};
    for(const field of fields){if(payload[field.key]==='')payload[field.key]=null;}
    const result=editing
      ? await sb.from(page.table).update(payload).eq('id',editing.id).eq('school_id',scope.school_id).select('*').single()
      : await sb.from(page.table).insert(payload).select('*').single();
    if(result.error){setError(result.error.message);setSaving(false);return;}
    if(editing)setRows(current=>current.map(row=>row.id===editing.id?result.data:row));
    else setRows(current=>[result.data,...current]);
    setEditing(null);setForm({});setSaving(false);
  }
  return <div className="page-stack sh-secretary-students">
    <div className="page-intro"><div><p className="eyebrow">USIMAMIZI WA SHULE</p><h1>{page.title}</h1><p>{page.description}</p></div><span className="record-count">{loading?'…':rows.length} rekodi</span></div>
    <section className="content-card">
      <div className="table-toolbar"><div><h2>Orodha ya taarifa</h2><p>Data inachujwa kwa shule na tawi ulilopangiwa.</p></div><div className="table-actions"><input className="search-input" value={search} onChange={e=>{setSearch(e.target.value);setCurrentPage(1);}} placeholder="Tafuta kwenye orodha…" aria-label="Tafuta kwenye orodha"/>{fields&&<button className="primary-btn" onClick={openCreate}>＋ Ongeza mpya</button>}</div></div>
      {error&&<div className="notice warning">{error}</div>}
      {loading?<div className="empty-state">Inapakia taarifa…</div>:filtered.length?<><div className="table-scroll"><table><thead><tr>{page.columns.map(([key,label])=><th key={key} aria-sort={sort.key===key?(sort.direction==='asc'?'ascending':'descending'):'none'}><button type="button" className="table-sort" onClick={()=>{setSort(current=>({key,direction:current.key===key&&current.direction==='asc'?'desc':'asc'}));setCurrentPage(1);}}>{label}<span>{sort.key===key?(sort.direction==='asc'?' ↑':' ↓'):' ↕'}</span></button></th>)}{fields&&<th>Vitendo</th>}</tr></thead><tbody>{pageRows.map((row,index)=><tr key={row.id||index}>{page.columns.map(([key])=><td key={key}>{formatValue(row[key])}</td>)}{fields&&<td><button className="row-action" onClick={()=>openEdit(row)}>Hariri</button></td>}</tr>)}</tbody></table></div><div className="table-pagination"><span>Inaonyesha {filtered.length?((currentPage-1)*pageSize+1):0}–{Math.min(currentPage*pageSize,filtered.length)} kati ya {filtered.length} rekodi</span><div className="pagination-actions"><label>Kwa ukurasa <select value={pageSize} onChange={e=>{setPageSize(Number(e.target.value));setCurrentPage(1);}}><option value={10}>10</option><option value={25}>25</option><option value={50}>50</option></select></label><button type="button" className="page-btn" disabled={currentPage===1} onClick={()=>setCurrentPage(p=>p-1)}>Nyuma</button><span className="page-number">{currentPage} / {pageCount}</span><button type="button" className="page-btn" disabled={currentPage>=pageCount} onClick={()=>setCurrentPage(p=>p+1)}>Mbele</button></div></div></>:<div className="empty-state">{rows.length?'Hakuna rekodi inayolingana na utafutaji.':'Hakuna taarifa zilizopo kwenye sehemu hii kwa sasa.'}</div>}
    </section>
    {fields&&editing!==undefined&&form&&Object.keys(form).length>0&&(
      <div className="modal-backdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget){setEditing(null);setForm({});}}}>
        <section className="editor-modal" role="dialog" aria-modal="true" aria-labelledby="editor-title">
          <div className="modal-heading"><div><p className="eyebrow">TAARIFA ZA SHULE</p><h2 id="editor-title">{editing?'Hariri taarifa':'Ongeza taarifa mpya'}</h2></div><button className="modal-close" onClick={()=>{setEditing(null);setForm({});}} aria-label="Funga">×</button></div>
          <form onSubmit={save} className="editor-form">
            {!scope.branch_id&&<label className="form-field"><span>Tawi</span><select required value={formBranch} onChange={e=>setFormBranch(e.target.value)}>{branches.map(branch=><option key={branch.id} value={branch.id}>{branch.name}</option>)}</select></label>}
            <div className="editor-grid">{fields.map(field=><label className={'form-field '+(field.type==='checkbox'?'check-field':'')} key={field.key}>
              {field.type==='checkbox'?<><input type="checkbox" checked={!!form[field.key]} onChange={e=>setForm(v=>({...v,[field.key]:e.target.checked}))}/><span>{field.label}</span></>:<><span>{field.label}{field.required?' *':''}</span>{field.type==='select'?<select required={field.required} value={form[field.key]??''} onChange={e=>setForm(v=>({...v,[field.key]:e.target.value}))}>{field.options.map(([value,label])=><option key={value} value={value}>{label}</option>)}</select>:<input type={field.type||'text'} required={field.required} value={form[field.key]??''} onChange={e=>setForm(v=>({...v,[field.key]:e.target.value}))}/>}</>}
            </label>)}</div>
            <div className="modal-footer"><button type="button" className="secondary-btn" onClick={()=>{setEditing(null);setForm({});}}>Ghairi</button><button className="primary-btn" disabled={saving}>{saving?'Inahifadhi…':editing?'Hifadhi mabadiliko':'Hifadhi taarifa'}</button></div>
          </form>
        </section>
      </div>
    )}
  </div>;
}

function ReportsPage({ scope }) {
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [report,setReport]=useState({students:0,teachers:0,classes:0,exams:0,results:0});

  useEffect(()=>{
    let live=true;
    async function load(){
      setBusy(true);setError('');
      const tables=['students','teachers','classes','exams','exam_results'];
      const responses=await Promise.all(tables.map(table=>{
        let q=sb.from(table).select('id',{count:'exact',head:true}).eq('school_id',scope.school_id);
        if(scope.branch_id)q=q.eq('branch_id',scope.branch_id);
        return q;
      }));
      const failed=responses.find(result=>result.error);
      if(!live)return;
      if(failed){setError(failed.error.message);setBusy(false);return;}
      setReport({
        students:responses[0].count||0,
        teachers:responses[1].count||0,
        classes:responses[2].count||0,
        exams:responses[3].count||0,
        results:responses[4].count||0,
      });
      setBusy(false);
    }
    load().catch(e=>{if(live){setError(e.message||'Imeshindikana kupakia ripoti');setBusy(false);}});
    return()=>{live=false;};
  },[scope.school_id,scope.branch_id]);

  function exportCsv(){
    const rows=[
      ['Takwimu','Thamani'],
      ['Wanafunzi',report.students],
      ['Walimu',report.teachers],
      ['Madarasa',report.classes],
      ['Mitihani',report.exams],
      ['Matokeo',report.results],
    ];
    const csv=rows.map(row=>row.map(value=>`"${String(value).replaceAll('"','""')}"`).join(',')).join('\n');
    const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
    const link=document.createElement('a');
    link.href=url;link.download=`shulehub-ripoti-${new Date().toISOString().slice(0,10)}.csv`;
    link.click();URL.revokeObjectURL(url);
  }

  return <div className="page-stack sh-secretary-reports">
    <div className="page-intro"><div><p className="eyebrow">RIPOTI ZA SHULE</p><h1>Ripoti na takwimu</h1><p>Taarifa za kurasa kutoka kwenye hifadhidata ya shule na tawi ulilopangiwa.</p></div><button className="primary-btn" disabled={busy} onClick={exportCsv}>Pakua CSV</button></div>
    {error&&<div className="notice warning">{error}</div>}
    <section className="students-stats-grid">
      {[['Wanafunzi',report.students],['Walimu',report.teachers],['Madarasa',report.classes],['Mitihani',report.exams],['Matokeo',report.results]].map(([label,value])=><article className="students-stat-card" key={label}><div><b>{label}</b><strong>{busy?'—':value}</strong></div></article>)}
    </section>
  </div>;
}

function FeatureRoadmap({ active }) {
  const labels={
    'peramiho-assistance':['Peramiho Assistance','Msaada wa AI, historia ya mazungumzo, hatua zinazohitaji idhini na kumbukumbu za ukaguzi.'],
    announcements:['Matangazo','Kutengeneza, kuhariri, kuchapisha na kusimamia matangazo ya shule.'],
    events:['Matukio','Kalenda ya shule, ratiba za matukio na taarifa za shughuli zijazo.'],
    library:['Maktaba','Usimamizi wa vitabu, nyaraka na rasilimali za shule.'],
    messages:['Ujumbe wa Wageni','Kupokea na kujibu ujumbe unaotumwa kupitia tovuti ya shule.'],
    'staff-communication':['Mawasiliano ya Walimu','Ujumbe, taarifa na arifa za watumishi pamoja na Teacher Portal.'],
    'results-requests':['Maombi ya Matokeo','Kuomba, kufuatilia na kuidhinisha mchakato wa matokeo.'],
    'teacher-performance':['Teacher Performance','Takwimu na ufuatiliaji wa utendaji wa walimu.'],
    payments:['Malipo','Kuunganisha malipo na mfumo mkuu wa ShuleHub bila kurudisha subscription gate ya mfumo wa zamani.'],
    'exam-centres':['Vituo vya Mitihani','Usimamizi wa vituo vya mitihani na taarifa za matokeo.'],
    'academic-analytics':['Academic Analytics','Uchambuzi wa maendeleo ya kitaaluma na ulinganisho wa matokeo.'],
    reports:['Ripoti','Kutengeneza, kuhakiki, kuhifadhi na ku-export ripoti za shule.'],
    settings:['Mipangilio','Mipangilio ya shule kulingana na ruhusa za Secretary.'],
    backup:['Backup na Storage','Hifadhi rudufu, matumizi ya storage na export za data.']
  };
  const [title,description]=labels[active]||['Moduli ya usimamizi','Kazi hii ipo kwenye orodha ya uhamishaji wa mfumo wa reference.'];
  return <div className="page-stack"><div className="page-intro"><div><p className="eyebrow">MODULI YA SECRETARY PORTAL</p><h1>{title}</h1><p>{description}</p></div></div><section className="content-card migration-card"><div className="migration-icon"><Icon name="book"/></div><h2>Uhamishaji wa moduli hii unaendelea</h2><p>Sehemu hii imeorodheshwa kwenye mpango wa kulinganisha na mfumo wa reference. Sijaweka fomu za majaribio au vitufe visivyofanya kazi; moduli itaunganishwa baada ya kukamilisha ukaguzi wa data, ruhusa na workflows zake.</p><div className="migration-meta"><span>Chanzo: mwiseco-secretary</span><span>Inahitaji uunganishaji wa backend na uthibitishaji</span></div></section></div>;
}



export default function App() {
  const [session,setSession]=useState(null);
  const [memberships,setMemberships]=useState([]);
  const [activeMembership,setActiveMembership]=useState('');
  const [busy,setBusy]=useState(true);
  const [error,setError]=useState('');
  const [active,setActive]=useState('dashboard');
  const [mobileOpen,setMobileOpen]=useState(false);
  const [showWelcome,setShowWelcome]=useState(false);

  async function loadMemberships(user) {
    setBusy(true);setError('');
    const result=await sb.from('memberships').select('id,school_id,branch_id,role,status,schools(id,name,slug,status),branches(id,name)').eq('user_id',user.id).eq('status','active');
    if(result.error){setError(result.error.message);setMemberships([]);}
    else {
      const allowed=(result.data||[]).filter(m=>m.role==='secretary'||m.role==='school_owner');
      setMemberships(allowed);
      setActiveMembership(current=>allowed.some(m=>m.id===current)?current:(allowed[0]?.id||''));
    }
    setBusy(false);
  }
  useEffect(()=>{
    if(!sb){setBusy(false);return;}
    let live=true;
    sb.auth.getSession().then(({data})=>{if(!live)return;setSession(data.session);if(data.session)loadMemberships(data.session.user);else setBusy(false);});
    const {data:{subscription}}=sb.auth.onAuthStateChange((_event,next)=>{if(!live)return;setSession(next);if(next)loadMemberships(next.user);else{setMemberships([]);setBusy(false);}});
    return()=>{live=false;subscription.unsubscribe();};
  },[]);
  async function login(password){
    const {data,error:invokeError}=await sb.functions.invoke('secretary-pin-auth',{body:{action:'login',password}});
    if(invokeError)throw invokeError;
    if(data?.error)throw new Error(data.error);
    if(!data?.session?.access_token||!data?.session?.refresh_token)throw new Error('Imeshindikana kuanzisha session. Jaribu tena.');
    const {data:sessionData,error:sessionError}=await sb.auth.setSession({access_token:data.session.access_token,refresh_token:data.session.refresh_token});
    if(sessionError)throw sessionError;
    setSession(sessionData.session);await loadMemberships(sessionData.session.user);setShowWelcome(true);
  }
  async function logout(){await sb.auth.signOut();setSession(null);setMemberships([]);setActive('dashboard');setShowWelcome(false);}
  const membership=memberships.find(m=>m.id===activeMembership);
  const scope=membership?{school_id:membership.school_id,branch_id:membership.branch_id,branch:membership.branches,display_name:session?.user?.user_metadata?.full_name||'Secretary'}:null;
  const school=membership?.schools;
  const [schoolLogo,setSchoolLogo]=useState('');
  const avatarUrl=session?.user?.user_metadata?.avatar_url||session?.user?.user_metadata?.picture||session?.user?.user_metadata?.photo_url||'';
  const roleLabel=membership?.role==='school_owner'?'Mmiliki wa shule':'Secretary';
  useEffect(()=>{
    let live=true;
    if(!membership?.school_id){setSchoolLogo('');return ()=>{live=false;};}
    sb.from('schools').select('logo_url').eq('id',membership.school_id).maybeSingle()
      .then(({data,error:logoError})=>{if(live)setSchoolLogo(!logoError?(data?.logo_url||''):'');})
      .catch(()=>{if(live)setSchoolLogo('');});
    return ()=>{live=false;};
  },[membership?.school_id]);
  const currentLabel=menuGroups.flatMap(g=>g.items).find(([,key])=>key===active)?.[0]||pages[active]?.title||active;
  if(!sb)return <div className="config-error"><h1>Mipangilio haijakamilika</h1><p>Weka VITE_SUPABASE_URL na VITE_SUPABASE_PUBLISHABLE_KEY kwenye GitHub Actions secrets.</p></div>;
  if(!session)return <Login onLogin={login}/>;
  if(busy)return <div className="loading-screen"><div className="loading-mark">S</div><p>Inapakia taarifa za akaunti…</p></div>;
  if(error)return <div className="config-error"><h1>Imeshindikana kupakia ruhusa</h1><p>{error}</p><button className="primary-btn" onClick={()=>loadMemberships(session.user)}>Jaribu tena</button></div>;
  if(!memberships.length)return <div className="config-error"><h1>Hakuna ruhusa ya Secretary</h1><p>Akaunti hii haina jukumu la Secretary kwenye shule yoyote. Wasiliana na mmiliki wa shule.</p><button className="primary-btn" onClick={logout}>Toka</button></div>;
  if(showWelcome)return <IntroScreen onComplete={()=>setShowWelcome(false)}/>;
  return <div className="app-shell">
    <Sidebar active={active} onNavigate={setActive} onLogout={logout} displayName={scope.display_name} schoolName={school?.name||'Shule'} schoolLogo={schoolLogo} avatarUrl={avatarUrl} mobileOpen={mobileOpen} closeMobile={()=>setMobileOpen(false)}/>
    <div className="main-column">
      <header className="topbar">
        <div className="topbar-left">
          <button className="mobile-menu-btn" onClick={()=>setMobileOpen(true)} aria-label="Fungua menyu">☰</button>
          <SchoolBrand schoolName={school?.name||'Shule'} schoolLogo={schoolLogo} className="topbar-school-brand"/>
          <div className="topbar-page-title"><h2>{currentLabel}</h2><p>{scope.branch?.name||'Tawi kuu'}</p></div>
        </div>
        <div className="topbar-right">
          {memberships.length>1&&<select aria-label="Chagua shule au tawi" value={activeMembership} onChange={e=>setActiveMembership(e.target.value)}>{memberships.map(m=><option key={m.id} value={m.id}>{m.schools?.name} · {m.branches?.name||'Tawi kuu'}</option>)}</select>}
          <ProfileMenu displayName={scope.display_name} email={session.user.email} roleLabel={roleLabel} schoolName={school?.name||'Shule'} avatarUrl={avatarUrl} onNavigate={setActive} onLogout={logout}/>
        </div>
      </header>
      <main className="main-content">
        {active==='dashboard'?<Dashboard school={school} scope={scope} onNavigate={setActive}/>:active==='students'?<StudentsDashboard db={sb} scope={scope}/>:active==='reports'?<ReportsPage scope={scope}/>:pages[active]?<DataPage page={pages[active]} scope={scope}/>:<FeatureRoadmap active={active}/>}
      </main>
      <footer className="app-footer">ShuleHub Secretary Portal · Taarifa zako zinalindwa kwa ruhusa za shule na tawi</footer>
    </div>
  </div>;
}
