// Account settings (D77): one `setting` record each, keyed by name, so a choice made on one device
// follows the account to the others. The newest edit wins, like every record (D32).
import { blank, live } from './records';
import { recordKey } from './types';
import type { SettingData, SyncRecord } from './types';

export const THEME_SETTING = 'theme';

/** The account's color theme, or null before any device has synced one. */
export const syncedTheme = (records: ReadonlyMap<string, SyncRecord>): string | null =>
  live<SettingData>(records, recordKey('setting', THEME_SETTING))?.data?.theme ?? null;

export const themeChosen = (theme: string): SyncRecord[] => [blank<SettingData>('setting', THEME_SETTING, { theme })];
