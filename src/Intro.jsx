import React, { useEffect, useState } from 'react';

export default function Intro({ onEnter }) {
  const [progress, setProgress] = useState(0);
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    const start = Date.now();
    const duration = 2200;
    const timer = window.setInterval(() => {
      const p = Math.min(100, ((Date.now() - start) / duration) * 100);
      setProgress(p);
      if (p >= 100) {
        window.clearInterval(timer);
        setLeaving(true);
        window.setTimeout(onEnter, 380);
      }
    }, 40);
    return () => window.clearInterval(timer);
  }, [onEnter]);
  return (
    <div className={'intro-screen' + (leaving ? ' intro-leaving' : '')}>
      <div className="intro-mark">S</div>
      <div className="intro-brand">
        <b>Shule<span>Hub</span></b>
        <small>SECRETARY</small>
      </div>
      <div className="intro-bar"><span style={{ width: progress + '%' }} /></div>
    </div>
  );
}
