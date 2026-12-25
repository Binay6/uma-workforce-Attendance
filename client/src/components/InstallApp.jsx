import React, { useEffect, useState } from 'react';

export function InstallApp() {
  const [prompt, setPrompt] = useState(null);
  const [installed, setInstalled] = useState(() =>
    window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true);
  useEffect(() => {
    const before = event => { event.preventDefault(); setPrompt(event); };
    const done = () => { setPrompt(null); setInstalled(true); };
    window.addEventListener('beforeinstallprompt', before);
    window.addEventListener('appinstalled', done);
    return () => {
      window.removeEventListener('beforeinstallprompt', before);
      window.removeEventListener('appinstalled', done);
    };
  }, []);
  if (installed) return null;
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (prompt) return <button type="button" className="secondary" onClick={async () => {
    try { await prompt.prompt(); await prompt.userChoice; } finally { setPrompt(null); }
  }}>Install Uma Workforce</button>;
  if (ios) return <p className="muted">Install: in Safari, choose Share → Add to Home Screen.</p>;
  return null;
}
