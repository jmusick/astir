import { useEffect, useState } from 'react';
import { autostartOffered, markAutostartOffered, setStartsAtLogin, startsAtLogin, systemName } from './nativeShell';
import { isApp } from './platform';

/** Offered once on first run; off unless the user says yes (D35). App only. */
export function StartAtLoginOffer() {
  const [show, setShow] = useState(() => isApp && !autostartOffered());
  if (!show) return null;
  const answer = (on: boolean) => {
    markAutostartOffered(); setShow(false);
    if (on) void setStartsAtLogin(true).catch(() => undefined);
  };
  return <div className="notice reminders" role="status">
    <p>Start Astir when you sign in to {systemName()}? It opens quietly in the tray, so your day is ready and reminders can reach you.</p>
    <p>
      <button type="button" className="quiet" onClick={() => answer(true)}>Start with {systemName()}</button>
      {' '}<button type="button" className="link" onClick={() => answer(false)}>No thanks</button>
    </p>
  </div>;
}

/** The Settings switch for starting at login. App only. */
export function StartAtLoginSetting() {
  const [on, setOn] = useState<boolean | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    startsAtLogin().then((value) => { if (live) setOn(value); }).catch(() => { if (live) setOn(false); });
    return () => { live = false; };
  }, []);
  if (!isApp) return null;
  async function change(next: boolean) {
    setError(''); markAutostartOffered();
    try { await setStartsAtLogin(next); setOn(next); } catch { setError('Astir couldn’t change that setting. Try again.'); }
  }
  return <div className="setting">
    <div className="setting-text">
      <h3><label htmlFor="start-at-login">Start with {systemName()}</label></h3>
      <p className="hint" id="start-at-login-hint">Opens Astir in the tray when you sign in to {systemName()}. Closing the window keeps Astir in the tray, syncing and reminding. Quit from the tray icon’s menu.</p>
    </div>
    <div className="setting-control">
      <input id="start-at-login" type="checkbox" role="switch" className="switch" aria-describedby="start-at-login-hint"
        checked={on ?? false} disabled={on === null} onChange={(e) => void change(e.target.checked)} />
    </div>
    {error && <p className="form-error setting-more" role="alert">{error}</p>}
  </div>;
}
