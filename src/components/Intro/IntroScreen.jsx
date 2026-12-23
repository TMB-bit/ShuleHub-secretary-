import React, { useEffect } from 'react';
import './IntroScreen.css';

export default function IntroScreen({ onComplete }) {
  useEffect(() => {
    const timeout = window.setTimeout(onComplete, 2100);
    return () => window.clearTimeout(timeout);
  }, [onComplete]);

  return (
    <main className="shulehub-intro" aria-label="ShuleHub">
      <div className="shulehub-intro__logo" aria-hidden="true">
        <span>S</span>
      </div>
    </main>
  );
}
