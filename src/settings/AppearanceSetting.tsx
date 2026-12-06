import { useState, useSyncExternalStore } from 'react';
import { currentTheme, selectTheme, subscribeTheme, themes } from '../appearance/theme';
import { themeChosen } from '../sync/settings';
import type { SyncRecord } from '../sync/types';
import SettingsGroup from './SettingsGroup';

export default function AppearanceSetting({ save }: { save: (records: SyncRecord[]) => void }) {
  const selected = useSyncExternalStore(subscribeTheme, currentTheme);
  const [message, setMessage] = useState('');
  const choose = (theme: typeof themes[number]) => {
    const saved = selectTheme(theme.id);
    // Synced too, so the account's other devices follow (D77).
    save(themeChosen(theme.id));
    setMessage(saved ? `${theme.name} theme selected.` : `${theme.name} applied and synced. This device blocked saving it locally, so it may open in another theme until it syncs.`);
  };

  return <SettingsGroup id="appearance-heading" title="Appearance">
    <div className="setting">
      <div className="setting-text">
        <h3 id="theme-heading">Color theme</h3>
        <p className="hint">Your choice follows your account to every device, and works offline.</p>
      </div>
      <fieldset className="theme-picker setting-more" aria-labelledby="theme-heading">
        {themes.map(theme => <label className="theme-option" key={theme.id} data-palette={theme.id}>
          <input type="radio" name="color-theme" value={theme.id} checked={selected === theme.id}
            onChange={() => choose(theme)}
            onClick={() => { if (selected === theme.id) choose(theme); }} />
          <span className="theme-sample" aria-hidden="true"><span /><span /><span /></span>
          <span className="theme-name">{theme.name}<span className="theme-mode">{theme.mode}</span></span>
          <span className="theme-description">{theme.description}</span>
        </label>)}
      </fieldset>
      <p className="form-note setting-more" role="status">{message}</p>
    </div>
  </SettingsGroup>;
}
