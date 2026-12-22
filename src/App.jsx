import React, { useEffect, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import './style.css';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY;
const sb = url && key ? createClient(url, key) : null;
const modules = [
  ["Wanafunzi", "Usajili na taarifa za wanafunzi."],
  ["Mitihani na matokeo", "Usimamizi wa mitihani na ripoti za matokeo."],
  ["Ratiba", "Kuandaa na kusimamia ratiba za shule."],
  ["Walimu na madarasa", "Taarifa za walimu, madarasa na masomo."],
  ["Ripoti", "Ripoti za kitaaluma na taarifa za shule."],
  ["Mialiko ya watumiaji", "Mialiko na ruhusa za watumishi."]
];

export default function App() {
  const [session, setSession] = useState(null);
  const [rows, setRows] = useState([]);
  const [busy, setBusy] = useState(true);
  const [loggingIn, setLoggingIn] = useState(false);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  async function load(user) {
    setBusy(true);
    setError('');
    const q = await sb.from('memberships')
      .select('id,school_id,branch_id,role,status')
      .eq('user_id', user.id)
      .eq('status', 'active');
    if (q.error) {
      setError(q.error.message);
      setBusy(false);
      return;
    }
    const memberships = q.data || [];
    const allowed = memberships.filter(m => m.role === 'secretary' || m.role === 'school_owner');
    const ids = [...new Set(allowed.map(m => m.school_id))];
    const branchIds = [...new Set(allowed.map(m => m.branch_id).filter(Boolean))];
    const [schools, branches] = await Promise.all([
      ids.length ? sb.from('schools').select('id,name,slug,status').in('id', ids) : Promise.resolve({ data: [] }),
      branchIds.length ? sb.from('branches').select('id,name').in('id', branchIds) : Promise.resolve({ data: [] })
    ]);
    if (schools.error || branches.error) {
      setError((schools.error || branches.error).message);
      setRows([]);
    } else {
      const schoolMap = new Map((schools.data || []).map(x => [x.id, x]));
      const branchMap = new Map((branches.data || []).map(x => [x.id, x]));
      setRows(allowed.map(m => ({
        ...m,
        school: schoolMap.get(m.school_id),
        branch: branchMap.get(m.branch_id)
      })).filter(m => m.school));
    }
    setBusy(false);
  }

  useEffect(() => {
    if (!sb) { setBusy(false); return; }
    let live = true;
    sb.auth.getSession().then(({ data }) => {
      if (!live) return;
      setSession(data.session);
      if (data.session) load(data.session.user);
      else setBusy(false);
    });
    const { data: { subscription } } = sb.auth.onAuthStateChange((_event, next) => {
      if (!live) return;
      setSession(next);
      if (next) load(next.user);
      else setRows([]);
    });
    return () => { live = false; subscription.unsubscribe(); };
  }, []);

  async function login(event) {
    event.preventDefault();
    if (!(/^(?=.*[A-Za-z])(?=.*\d)[A-Za-z\d]{8,12}$/.test(password) || /^\d{8,12}$/.test(password))) {
      setError('Tumia password yenye herufi na namba (8–12), au PIN ya zamani yenye tarakimu 8–12.');
      return;
    }
    setLoggingIn(true);
    setError('');
    try {
      const { data, error: invokeError } = await sb.functions.invoke('secretary-pin-auth', {
        body: { action: 'login', password }
      });
      if (invokeError) throw invokeError;
      if (data?.error) throw new Error(data.error);
      if (!data?.session?.access_token || !data?.session?.refresh_token) {
        throw new Error('Imeshindikana kuanzisha session. Jaribu tena.');
      }
      const { error: sessionError } = await sb.auth.setSession({
        access_token: data.session.access_token,
        refresh_token: data.session.refresh_token
      });
      if (sessionError) throw sessionError;
      setPassword('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Password haijathibitishwa. Jaribu tena.');
    } finally {
      setLoggingIn(false);
    }
  }

  async function logout() {
    await sb.auth.signOut();
    setSession(null);
    setRows([]);
  }

  if (!sb) return <>
    <header className="top"><b className="brand">Shule<span>Hub</span></b></header>
    <main className="wrap"><section className="panel"><h1>Mipangilio haijakamilika</h1><p className="muted">Weka VITE_SUPABASE_URL na VITE_SUPABASE_PUBLISHABLE_KEY kwenye GitHub Actions secrets.</p></section></main>
  </>;

  if (!session) return <>
    <header className="top"><b className="brand">Shule<span>Hub</span> <small className="portal-tag">/ Secretary Portal</small></b></header>
    <main className="login-wrap">
      <section className="login-card">
        <span className="eyebrow">INGIA KWENYE AKAUNTI YAKO</span>
        <h1 className="heading">Secretary Portal</h1>
        <p className="muted">Ingiza password uliyopewa na mmiliki wa shule. Huhitaji email wala akaunti ya Google.</p>
        <form onSubmit={login} className="pin-form">
          <label htmlFor="secretary-password">Password ya kuingia</label>
          <input id="secretary-password" type="password" autoComplete="current-password"
            pattern="[A-Za-z0-9]{8,12}" minLength={8} maxLength={12} required value={password}
            onChange={e => setPassword(e.target.value.replace(/[^A-Za-z0-9]/g, '').slice(0, 12))}
            placeholder="Ingiza password yako" />
          {error && <p className="error" role="alert">{error}</p>}
          <button className="btn login-btn" disabled={loggingIn || password.length < 8}>
            {loggingIn ? 'Inathibitisha…' : 'Ingia'}
          </button>
        </form>
        <p className="login-help">Umesahau password? Wasiliana na mmiliki wa shule ili akupe password mpya.</p>
      </section>
    </main>
    <footer className="foot">ShuleHub · Ufikiaji wa mfumo unalindwa kwa password</footer>
  </>;

  const allowed = rows.filter(m => m.role === 'secretary' || m.role === 'school_owner');
  const displayName = session.user.user_metadata?.full_name || 'Secretary';
  return <>
    <header className="top">
      <b className="brand">Shule<span>Hub</span> <small className="portal-tag">/ Secretary Portal</small></b>
      <div className="account-menu"><small>{displayName}</small><button className="btn light" onClick={logout}>Toka</button></div>
    </header>
    <main className="wrap">
      <span className="eyebrow">MFUMO WA PAMOJA KWA SHULE ZOTE</span>
      <h1 className="heading">Karibu, {displayName}</h1>
      <p className="muted" style={{maxWidth:680}}>Simamia shughuli za shule kulingana na ruhusa ulizopewa. Taarifa zinachujwa kwa shule na tawi ulilopangiwa kupitia ruhusa za Supabase.</p>
      {busy ? <div className="panel">Inapakia ruhusa zako...</div> : <>
        <h2 className="section-title">Shule ulizopangiwa <span className="pill">{allowed.length}</span></h2>
        {error && <p className="error">{error}</p>}
        {allowed.length === 0 ? <div className="panel"><h3>Hakuna ruhusa ya portal hii</h3><p className="muted">Akaunti hii haina jukumu la Secretary. Wasiliana na mmiliki wa shule.</p></div> :
          <div className="list">{allowed.map(m => <article className="school" key={m.id}>
            <div><strong>{m.school.name}</strong><small>{m.branch?.name || 'Tawi kuu'} · {m.role}</small></div>
            <span className="pill">{m.school.status || 'Active'}</span>
          </article>)}</div>}
        <h2 className="section-title">Huduma za portal</h2>
        <div className="grid">{modules.map(([name, description]) => <article className="tile" key={name}>
          <h3>{name}</h3><p>{description}</p><p className="tile-status"><span className="pill">Inajengwa</span></p>
        </article>)}</div>
      </>}
    </main>
    <footer className="foot">ShuleHub · Taarifa za kila shule zinalindwa kwa ruhusa zake</footer>
  </>;
}
