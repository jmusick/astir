import { describe, expect, it } from 'vitest';
import { syncedTheme, themeChosen } from '../../src/sync/settings';
import { keyOf } from '../../src/sync/types';
import type { SyncRecord } from '../../src/sync/types';

const map = (records: SyncRecord[]) => new Map(records.map((r) => [keyOf(r), r]));

describe('account settings', () => {
  it('reads the synced theme, or null before any device has chosen one', () => {
    expect(syncedTheme(map([]))).toBeNull();
    expect(syncedTheme(map(themeChosen('dusk')))).toBe('dusk');
  });
  it('builds one theme record for the engine to stamp', () => {
    expect(themeChosen('moss')).toEqual([{ entity: 'setting', id: 'theme', editedAt: 0, deleted: false, data: { theme: 'moss' } }]);
  });
});
