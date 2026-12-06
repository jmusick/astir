import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { authApi } from '../authApi';
import type { Account, Device } from '../authApi';
import { addDays, changeDaySettings, dayLabel, settingsOn } from '../sync/day';
import type { SyncEngine } from '../sync/engine';
import type { DayData, SyncRecord } from '../sync/types';
import DaySettingsForm from './DaySettingsForm';
import { exportNow, lastActive } from './accountData';
import { openInBrowser } from '../platform/appSignIn';
import { isApp, webUrl } from '../platform/platform';
import { StartAtLoginSetting } from '../platform/StartAtLogin';
import QuickAddSetting from '../platform/QuickAddSetting';
import UpdateSetting from '../platform/UpdateSetting';
import AppearanceSetting from './AppearanceSetting';
import SettingsGroup from './SettingsGroup';

const CONFIRM_WORD = 'DELETE';

interface Props {
  account: Account;
  engine: SyncEngine;
  versions: readonly DayData[];
  /** The account's current day. */
  day: string;
  save: (records: SyncRecord[]) => void;
  signOut: () => void;
  signingOut: boolean;
  /** The account is gone from the server; the caller clears this device. */
  onDeleted: () => Promise<void>;
}

function Devices() {
  const [devices, setDevices] = useState<Device[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    authApi('devices').then((data) => { if (live) setDevices(data.devices ?? []); })
      .catch((err: unknown) => { if (live) setError(err instanceof Error && (err as { status?: number }).status ? err.message : 'Connect to the internet to see your devices.'); });
    return () => { live = false; };
  }, [attempt]);
  const load = () => { setError(''); setAttempt((n) => n + 1); };

  async function revoke(device: Device) {
    if (!window.confirm(`Sign out ${device.name}? Anything it hasn’t synced yet stays on it until someone signs in there again.`)) return;
    setBusy(device.id); setError('');
    try {
      await authApi('devices/revoke', { id: device.id });
      setDevices((list) => list?.filter((d) => d.id !== device.id) ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not sign out that device.');
    } finally { setBusy(''); }
  }

  return <div className="setting" role="group" aria-labelledby="devices-heading">
    <div className="setting-text">
      <h3 id="devices-heading">Signed-in devices</h3>
    </div>
    <div className="setting-more">
      {error && <p className="form-error" role="alert">{error} <button type="button" className="link" onClick={load}>Try again</button></p>}
      {!devices && !error && <p className="hint" role="status">Loading devices…</p>}
      {devices && <ul className="devices">
        {devices.map((device) => <li key={device.id}>
          <div className="device">
            <span className="device-name"><strong>{device.name}</strong>{device.current && <span className="tag">{isApp ? 'This app' : 'This browser'}</span>}</span>
            <span className="hint">{device.current ? 'Active now' : lastActive(device.lastActiveAt)}, signed in {dayLabel(new Date(device.createdAt).toISOString().slice(0, 10))}</span>
          </div>
          {!device.current && <button type="button" className="quiet" disabled={busy === device.id} onClick={() => void revoke(device)}>
            {busy === device.id ? 'Signing out…' : 'Sign out'}<span className="visually-hidden"> {device.name}</span>
          </button>}
        </li>)}
      </ul>}
    </div>
  </div>;
}

function DeleteAccount({ onDeleted }: { onDeleted: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState('');
  const [deleting, setDeleting] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (confirmation !== CONFIRM_WORD) { setError(`Type ${CONFIRM_WORD} to confirm.`); return; }
    setDeleting(true); setError('');
    try {
      await authApi('delete-account', { password, confirmation });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete your account. Please try again.');
      setDeleting(false);
      return;
    }
    await onDeleted();
  }

  function toggle() {
    setOpen(!open);
    if (open) { setPassword(''); setConfirmation(''); setError(''); }
  }

  return <div className="setting">
    <div className="setting-text">
      <h3 id="delete-heading">Delete your account</h3>
      <p className="hint">This deletes your account and everything in it right away: every list, task, habit and day of history. It can’t be undone. Download a copy first if you want one.</p>
    </div>
    <div className="setting-control">
      <button type="button" className="quiet danger-outline" aria-expanded={open} aria-controls="delete-form" onClick={toggle} disabled={deleting}>
        {open ? 'Cancel' : 'Delete account…'}
      </button>
    </div>
    {open && <form id="delete-form" className="setting-more delete-form" onSubmit={submit} aria-labelledby="delete-heading">
      <div className="field-row">
        <label className="field">Password
          <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required autoFocus />
        </label>
        <label className="field">Type {CONFIRM_WORD} to confirm
          <input value={confirmation} autoComplete="off" spellCheck={false} onChange={(e) => setConfirmation(e.target.value)} required />
        </label>
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div><button type="submit" className="danger" disabled={deleting}>{deleting ? 'Deleting…' : 'Delete my account'}</button></div>
    </form>}
  </div>;
}

export default function SettingsScreen({ account, engine, versions, day, save, signOut, signingOut, onDeleted }: Props) {
  const upcoming = settingsOn(versions, addDays(day, 1));
  const current = settingsOn(versions, day);
  const pending = upcoming.timeZone !== current.timeZone || upcoming.startHour !== current.startHour;
  const [exporting, setExporting] = useState(false);

  return <section className="settings-screen" aria-labelledby="settings-heading">
    <h1 id="settings-heading">Settings</h1>

    <AppearanceSetting save={save} />

    <SettingsGroup id="day-heading" title="Your day">
      <DaySettingsForm key={`${upcoming.timeZone} ${upcoming.startHour}`} settings={upcoming} current={pending ? current : null}
        onSave={(next) => save(changeDaySettings(versions, next))} />
    </SettingsGroup>

    {isApp && <SettingsGroup id="computer-heading" title="On this computer">
      <QuickAddSetting />
      <StartAtLoginSetting />
      <UpdateSetting />
    </SettingsGroup>}

    <SettingsGroup id="account-heading" title="Account">
      <div className="setting">
        <div className="setting-text">
          <h3>Signed in as <span className="email">{account.email}</span></h3>
          <p className="hint">Signing out syncs first, then removes this account’s data from this {isApp ? 'computer' : 'browser'}.</p>
        </div>
        <div className="setting-control">
          <button type="button" className="quiet" onClick={signOut} disabled={signingOut}>{signingOut ? 'Signing out…' : 'Sign out'}</button>
        </div>
      </div>

      <Devices />

      <div className="setting">
        <div className="setting-text">
          <h3>Your data</h3>
          <p className="hint">Download every list, item, checkmark and day of history as a JSON file.</p>
        </div>
        <div className="setting-control">
          <button type="button" className="quiet" disabled={exporting}
            onClick={() => { setExporting(true); void exportNow(engine, account.email).finally(() => setExporting(false)); }}>
            {exporting ? 'Preparing…' : 'Download your data'}</button>
        </div>
      </div>

      {isApp
        // The app has no password form of its own (D28), so deletion happens on the web.
        ? <div className="setting">
          <div className="setting-text">
            <h3>Delete your account</h3>
            <p className="hint">Deleting your account removes everything in it right away. You can do it from Settings on the web; this app then clears its copy.</p>
          </div>
          <div className="setting-control">
            <button type="button" className="quiet" onClick={() => void openInBrowser(webUrl('/#/settings')).catch(() => undefined)}>Open Settings on the web</button>
          </div>
        </div>
        : <DeleteAccount onDeleted={onDeleted} />}
    </SettingsGroup>
  </section>;
}
