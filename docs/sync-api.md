# Sync API

The server half of #3. The client half is `src/sync/` (#4): `engine.ts` follows this contract, over IndexedDB in the browser and SQLite in the Windows app. Apply migrations with `npm run db:migrate:local` before testing locally.

## Authentication

Every endpoint requires the existing, verified browser session cookie and `X-Astir-Client: web`. POST also requires a trusted `Origin`. The server checks the session's expiry, revocation and account token version on every request. The Windows app instead sends `X-Astir-Client: app` and `Authorization: Bearer <device token>` (#11), with no `Origin` check; the token's `device_tokens` row is checked the same way. Ownership comes only from the session; payloads cannot set an owner or read another account's records. Responses have the API's security headers and `Cache-Control: no-store`.

## Push

`POST /api/sync/push`, `Content-Type: application/json`:

```json
{
  "changes": [
    {
      "entity": "list",
      "id": "client-generated-uuid",
      "editedAt": 1794848400000,
      "deleted": false,
      "data": { "title": "Work", "position": 0 }
    }
  ]
}
```

Each change is a **full record**, not a patch. A push may contain multiple entity types, in any order, with each entity/ID at most once. Include parents in the same push or push them first. The server orders lists before items, parents before subtasks, and items before schedules, completions and dismissals. Missing references reject the whole push; clients retain the changes locally and retry with the dependencies.

The response is `{ "accepted": 1, "serverTime": 1794848400000 }`. `accepted` counts valid submitted records, including stale writes and retries that made no change. Pull afterward to reconcile against authoritative records. A push never advances the client's pull cursor.

### Record envelope and conflicts

- `entity`: `list`, `item`, `schedule`, `completion`, `day`, `dismissal`, `pool`, `pick` or `setting`.
- List/item `id`: client-generated, 1–128 ASCII letters, digits, hyphens or underscores. UUIDs work. IDs are scoped to account and entity.
- `editedAt`: nonnegative, safe integer epoch milliseconds, within JavaScript's date range. More than five minutes ahead of server time is clamped to server time. Past timestamps are accepted for long offline gaps.
- `deleted`: required boolean. A delete may omit `data`; its supplied data is ignored. Existing archive data is retained.
- `data`: the fields below; unknown fields are rejected. Defaults are returned in normalized records.

The latest client edit timestamp wins per record. Equal timestamps keep the first accepted value. A delete always wins, even against a newer edit, and tombstones never resurrect. An unseen delete is stored with null data; a later full record may fill that missing archive data without clearing the tombstone. This allows dependent offline history to arrive afterward. Repeated deletes do not change an existing tombstone. Checking/unchecking a task is an edit to its completion record, independent of the item's fields. Use `completed: false` to uncheck; deleting a completion permanently tombstones it.

### Entity data

| Entity | Fields |
| --- | --- |
| `list` | `title` (required), `position` (optional number, default 0) |
| `item` | `kind`: `habit`, `today` or `task`; `title` (required); `notes` (default empty); `position` (default 0); nullable `listId`, `parentId`, `originalDay`, `createdDay`, `dueDay`, `reminder`, `todayPosition`, `carryPosition`, `carryDay` |
| `schedule` | `itemId`, `effectiveDay`, `weekdays`: distinct integers 0 (Sunday) to 6 (Saturday), all seven meaning every day and none meaning it doesn't repeat; nullable `missed`: `drop` or `carry`; nullable `perDay`: a bucket's picks a day, 0 to 20, 0 for none |
| `completion` | `itemId`, nullable `day`, `completed` (required boolean) |
| `day` | `effectiveDay`, `timeZone` (an IANA zone such as `America/New_York`), `startHour` (whole hour, 0–23) |
| `dismissal` | `itemId`, nullable `day`, `reminder` (the `HH:mm` time or UTC instant that was dismissed) |
| `pool` | `itemId`, `name` (required, title rules), `notes` (default empty), `paused` (default false), `position` (default 0), `createdDay` |
| `pick` | `itemId`, `day`, `poolId`, `slot` (0–100), `extra`, `done`, `skipped` (each default false), nullable `place` and `from` |
| `setting` | `theme`: a theme name, 1–32 lowercase letters, digits or hyphens starting with a letter |

`position` is finite, with absolute value at most `Number.MAX_SAFE_INTEGER`. Titles must contain non-whitespace text. Text length limits use JavaScript string length (UTF-16 code units). Dates are valid `YYYY-MM-DD` calendar days from year 0001 to 9999.

- A **habit** requires `createdDay`. It has no list, original day or due date, and its `parentId` may only name another habit (a daily checklist, D55): the subtask carries the parent's `createdDay`. Habit subtasks need migration `0007_daily_checklists.sql`. Its reminder is an optional `HH:mm` time.
- A **today-only task** requires `originalDay`. It has no list, creation day or due date. Its reminder is an optional `HH:mm` time on its original day. Clients preserve the original day across rollovers.
- A **named-list task** requires `listId`. It has no creation or original day. Its optional due date is `dueDay`. Its reminder is an optional UTC instant formatted `YYYY-MM-DDTHH:mm:00.000Z`.
- An item's `parentId` may reference a top-level item of the same kind, list and original day. A repeating task's subtasks are checked per occurrence with `itemId:YYYY-MM-DD`, the day the occurrence (or its carry) began; a today-only task's own day keeps `itemId:task`. Subtasks cannot have their own subtasks. They have independent completion records; completing all children does not complete the parent.
- **Places.** `position` orders a list's tasks, a task's subtasks and lists themselves. `todayPosition` is a habit's or today-only task's usual place on Today; records written before it existed have none, and clients sort those habits first, then tasks, by `position` (D68). `carryPosition` with `carryDay` is a place on Today that lasts for one carry or due date only: a list task's applies while its `dueDay` equals `carryDay` (D54, D65). All three are optional, so older clients that don't know them keep working, and they pass them through untouched because every edit sends the whole record (D72). A drag edits only the moved records.
- Item `kind`, `listId`, `parentId`, `originalDay` and `createdDay` are immutable. This API does not support moving or converting items.
- A schedule references a habit, or a top-level today-only task (D51), and holds its repeat and missed setting (D52). Its ID is **`itemId:effectiveDay`**. A habit's first version takes effect on its creation day; a today-only task's versions take effect on or after its original day, and its repeats start after that day. A null `missed` keeps the previous version's (older clients write none), and with no version saying, habits drop and today-only tasks roll over. Today-only tasks may have schedules, per-day completions and dismissals only after migration `0006_repeating_tasks.sql`: apply it before deploying a client that writes them. the client submits later versions effective from the next account reset (D34/D40). History selects the latest version effective on or before the day being viewed. The server stores these versions separately and rejects versions before the creation day; computing the account's current day and next reset belongs to the client (`src/sync/day.ts`).
- A habit completion's ID is **`itemId:YYYY-MM-DD`**, with that day in `data.day`, on or after creation. A task/subtask completion's ID is **`itemId:task`**, with null/omitted `data.day`. A today-only task checks its own day (and any carry of it) with `itemId:task`, and each day it repeats on with `itemId:YYYY-MM-DD`, on or after its original day. These semantic IDs ensure two devices create one record for the same completion.
- A **dismissal** records that the user dismissed a reminder, so devices that haven't shown it yet skip it (D42). Its ID and references follow completions: **`itemId:YYYY-MM-DD`** for a habit's day, on or after creation, and **`itemId:task`** with null `day` for a task. `reminder` is the item's reminder value when it was dismissed; clients show the reminder again only if the item's reminder has changed since. Dismissals don't count toward any quota. They need migration `0004_dismissals.sql`: apply it before deploying a client that sends them, or every push that includes one is rejected.
- **Day settings** are the account's time zone and day-start hour (D6). Each version's ID is its **`effectiveDay`**; it governs from that day until a later version takes over. The client writes the first version as `0001-01-01` and later changes effective from the next account reset (D34), so a day is never split or counted twice.

- **Buckets** (D56–D62) need migration `0008_buckets.sql`. A `pool` record is one of a top-level daily task's pool items, with a client ID; a task holds at most 100 live ones. A `pick` records an item picked for a day, with ID **`itemId:day:poolId`**, so two devices picking different items never overwrite each other; its `poolId` must be a pool item of the same task. `done` is its checkmark, `skipped` swaps it out for the day, `extra` marks a "Do another" row and `place` is where it was dragged that day. A missed pick of a task set to roll over is recorded again on each day it's carried, with `from` naming the day it was first missed (D60). A subtask checked on one pick's row is a `completion` with that pick's `poolId` and the day its carry began (`day`), ID **`itemId:day:poolId`**, so each pick row has its own checks and a carried pick keeps them (D55, D59). Picks don't count toward any quota. A schedule's `perDay` is null on versions that predate buckets and keeps the previous version's.
- **Account settings** (D77) need migration `0009_settings.sql`. A `setting` record's ID is the setting's name; the only one is **`theme`**, the color theme every device applies. The server checks the name's shape, not a list of themes, so a client adding themes needs no server change; clients ignore a theme they don't know. Settings can't be deleted (a tombstone would beat every later choice), so a push that deletes one is rejected.
- 0008 also requires a habit's subtask to carry its parent's `createdDay`, and stops counting habit subtasks (daily checklist steps) as open items.

Deleting a list, item or schedule does not cascade through sync records. Parents retain their archived data so offline dependent records remain valid. Clients must preserve and reconcile children of archived parents; hiding a parent must not silently discard them. Account deletion, by contrast, cascades through all the account's records. Tombstones and completion history are retained without expiry.

## Pull

`GET /api/sync/pull?cursor=0` starts a full download. The response is:

```json
{
  "changes": [],
  "cursor": "0",
  "hasMore": false,
  "serverTime": 1794848400000
}
```

Up to 100 full records are returned per page, including tombstones. Continue with the returned cursor until `hasMore` is false. Apply a page and persist its cursor together in the local store. Keep cursors per account; reset to `0` when initializing a fresh local store. Treat cursors as opaque strings.

The server allocates monotonically increasing revisions transactionally, independently of client clocks. Pull returns the current state of records changed since the cursor, not an audit log of every intermediate edit. Records edited during pagination may appear again at a later revision. A page only advances to its last delivered revision; an empty page keeps the cursor unchanged. Pull after each push, including stale writes and clamped edits, so the client converges on the stored result. Compare `serverTime` with the device clock to detect skew.

## Limits and errors

Approved for D31: 100 active lists, 10,000 open items per account (habits always count; tasks/subtasks count unless their live completion says completed), 100 active subtasks per parent, 1,000 live day-setting versions, 500 title characters, 20,000 note characters, and at most 500 changes / 1 MiB of streamed UTF-8 request bytes per push. Deleted records do not count. Completed tasks and history have no count limit. Quotas are checked against the final batch state, so completing/deleting one item and adding another works at the limit.

Malformed data or references return 400, missing/invalid/revoked sessions 401, client/origin failures 403, count quotas 409, request size/change-count overflow 413, wrong content type 415, and temporary failures 503. All errors have `{ "error": "clear message" }`. A rejected push commits nothing. Clients keep rejected work locally, show the message, and let the user trim or correct it before retrying. SQL, task contents and credentials are not logged by the sync handler.

## Local test

Run `npm run dev`, sign in at `http://localhost:5173`, then open the browser's JavaScript console to exercise the API directly, below the Today view. These requests use the current cookie without exposing it. Paste the following helper and initial changes:

```js
let api = async (path, changes) => {
  let response = await fetch('/api/sync/' + path, {
    method: changes === undefined ? 'GET' : 'POST',
    headers: { 'X-Astir-Client': 'web', 'Content-Type': 'application/json' },
    ...(changes === undefined ? {} : { body: JSON.stringify({ changes }) })
  });
  return { status: response.status, ...await response.json() };
};
let taskId = crypto.randomUUID();
let stamp = Date.now();
let sample = {
  entity: 'item', id: taskId, editedAt: stamp, deleted: false,
  data: { kind: 'today', title: 'Sync test', originalDay: '2026-11-16' }
};
await api('push', [sample]); // 200
let page = await api('pull?cursor=0');
page; // Includes your task (follow page.cursor while page.hasMore is true).
```

Check completion deduplication and stale edits:

```js
let check = {
  entity: 'completion', id: taskId + ':task', editedAt: stamp,
  deleted: false, data: { itemId: taskId, day: null, completed: true }
};
await api('push', [check]);
await api('push', [check]); // Retry: still one completion in a full pull.
await api('push', [{ ...sample, editedAt: stamp - 1, data: { ...sample.data, title: 'Stale' } }]);
await api('pull?cursor=0'); // Title stays "Sync test"; completion stays true.
```

Check deletes and isolation:

```js
await api('push', [{ entity: 'item', id: taskId, editedAt: stamp - 2, deleted: true }]);
await api('push', [{ ...sample, editedAt: Date.now() }]);
await api('pull?cursor=0'); // Task stays deleted with its archived title and completion.
await fetch('/api/sync/pull', { credentials: 'omit', headers: { 'X-Astir-Client': 'web' } }); // 401
```

Optionally sign out and sign in as a different local account: its pull must not contain the first account's records. Sign back in to see the original records. These smoke-test records remain in local D1 only. Automated tests cover pagination, timestamp clamping, quotas, rollback, bad input, account isolation and revoked sessions with the real migration SQL.
