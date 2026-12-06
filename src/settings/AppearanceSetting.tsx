import { useState, useSyncExternalStore } from 'react';
import { currentTheme, selectTheme, subscribeTheme, themes } from '../appearance/theme';
import SettingsGroup from './SettingsGroup';

export default function AppearanceSetting() {
  const selected = useSyncExternalStore(subscribeTheme, currentTheme);
  const [message, setMessage] = useState('');
  const choose = (theme: typeof themes[number]) => {
    const saved = selectTheme(theme.id);
    setMessage(saved ? `${theme.name} theme selected.` : `${theme.name} applied. This device blocked saving your choice; allow local storage to keep it after restarting.`);
  };

  return <SettingsGroup id="appearance-heading" title="Appearance">
    <div className="setting">
      <div className="setting-text">
        <h3 id="theme-heading">Color theme</h3>
        <p className="hint">Your choice stays on this device and works offline.</p>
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
