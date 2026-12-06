import { useEffect, useRef } from 'react';
import { syncedTheme, themeChosen } from '../sync/settings';
import type { SyncRecord } from '../sync/types';
import { currentTheme, isTheme, savedTheme, selectTheme } from './theme';

/**
 * Keeps this device's theme in step with the account's (D77). The synced choice is applied and
 * saved locally, so the next start, offline starts and the quick-add window open in it before any
 * sync. A device that chose a theme before themes synced offers it once a full sync finds none.
 */
export function useSyncedTheme(records: ReadonlyMap<string, SyncRecord> | undefined, synced: boolean, save: (records: SyncRecord[]) => void) {
  const theme = records ? syncedTheme(records) : null;
  useEffect(() => {
    // A theme this build doesn't know (added by a newer client) leaves this device's alone.
    if (isTheme(theme) && (theme !== savedTheme() || theme !== currentTheme())) selectTheme(theme);
  }, [theme]);

  const seeded = useRef(false);
  useEffect(() => {
    if (!synced || theme || seeded.current) return;
    seeded.current = true;
    const local = savedTheme();
    if (local) save(themeChosen(local));
  }, [synced, theme, save]);
}
