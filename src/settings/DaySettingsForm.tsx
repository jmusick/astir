import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { deviceTimeZone, hourLabel } from '../sync/day';
import type { DaySettings } from '../sync/day';

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);
function timeZones(current: string): string[] {
  let zones: string[] = [];
  try { zones = Intl.supportedValuesOf('timeZone'); } catch { /* older engines: offer the two we know */ }
  return [...new Set([current, deviceTimeZone(), ...zones])].sort();
}
const zoneName = (zone: string) => zone.replaceAll('_', ' ');

/**
 * The account's day boundary, in Settings. Changes start at the next reset (D34), so the fields show
 * the settings from then on; `current` is today's, when they differ.
 */
export default function DaySettingsForm({ settings, current, onSave }: { settings: DaySettings; current: DaySettings | null; onSave: (next: DaySettings) => void }) {
  const [timeZone, setTimeZone] = useState(settings.timeZone);
  const [startHour, setStartHour] = useState(settings.startHour);
  const zones = useMemo(() => timeZones(settings.timeZone), [settings.timeZone]);
  const changed = timeZone !== settings.timeZone || startHour !== settings.startHour;

  function submit(event: FormEvent) {
    event.preventDefault();
    if (changed) onSave({ timeZone, startHour });
  }

  return <form className="day-settings" onSubmit={submit} aria-label="When your day resets">
    <div className="setting">
      <label className="setting-text" htmlFor="day-start">Day starts at</label>
      <select id="day-start" className="setting-control" value={startHour} onChange={(e) => setStartHour(Number(e.target.value))}>
        {HOURS.map((hour) => <option key={hour} value={hour}>{hourLabel(hour)}</option>)}
      </select>
    </div>
    <div className="setting">
      <label className="setting-text" htmlFor="time-zone">Time zone</label>
      <select id="time-zone" className="setting-control" value={timeZone} onChange={(e) => setTimeZone(e.target.value)}>
        {zones.map((zone) => <option key={zone} value={zone}>{zoneName(zone)}</option>)}
      </select>
    </div>
    <div className="setting setting-foot">
      <p className="hint setting-text">
        {current && <>Today follows {zoneName(current.timeZone)} time and resets at {hourLabel(current.startHour)}. </>}
        Changes start at your next reset, so today stays as it is.
      </p>
      {changed && <div className="setting-control"><button type="submit">Save</button></div>}
    </div>
  </form>;
}
