# Design review

Reviewed November 17, 2026 using the design-taste build workflow. These are visual direction prototypes, not a production redesign. The last section, [Signal in the app](#signal-in-the-app), records the check made when the selected direction was built into the app.

## Tells

| Severity | Location | Before | After | Why |
| --- | --- | --- | --- | --- |
| MEDIUM | Original `src/index.css:10` and the Today screen | Purple identity with a generic system-font treatment | Five separate identity systems in this folder | The owner requested alternatives to the initial visual direction. The production CSS is unchanged. |
| LOW | `preview.js:80` | Repeated decorative captions beneath task-group headings | Hidden captions in the working task panels | Task category names already explain their content; removing the captions makes the app more useful at everyday window heights. |

No violet gradients, glass, glow, fake charts, decorative monospace, emoji icons, or repeated entrance animations. Tinted task panels and real progress rings are retained because they are the owner's D22 product decision, with different compositions in each direction. Signal's strong yellow block is intentionally tied to its sign-inspired identity. Grove uses a green journal palette rather than the cream / terracotta formula.

## Floor

- Ran the skill's source linter: **0 FAIL, 0 WARN**.
- Ran `npm run lint`: **passed**, including the new browser script.
- Captured and opened full-page screenshots at **1440px and 390px** for every design, in both critique rounds.
- Checked horizontal overflow at **390, 768, 1024, 1280, and 1440px**: none in the sample Today screens.
- Computed visible text contrast in Chromium: all five desktop designs passed the applicable **4.5:1 normal / 3:1 large text** thresholds. Inspected the phone captures for contrast and wrapping. Decorative SVG artwork is not a text contrast test.
- Verified native checkbox semantics and labels, buttons/links, visible keyboard focus, task details, validation, task creation, named-list navigation, History, Settings feedback and Reset sample in all five designs.
- Verified that switching concepts preserves sample edits and that an undated task added to a named list stays out of Today.
- Exercised a long task title containing literal markup; it wraps and is treated as text.
- Verified that each design loads its own bundled fonts; no third-party requests are needed while viewing the gallery. Upstream SIL OFL files are included.
- Source controls have at least 44px targets, reduced ornament, semantic headings, a skip link, browser theme colors and themed focus/selection/native controls. Phone concept-picker labels use 14px inside 44px targets; app text is at least 16px.

## Motion

No animations or timed transitions. The frequently used task surface updates immediately. No motion loop is needed for this review.

## Critique

**Round one:** opened all ten full-page captures. The five identities and primary task hierarchy were clear. Desktop screens spent too much height on workspace chrome, captions and loose task rows. Phone layouts wrapped cleanly, with the task categories and reset time retained.

**Round two:** removed the extra workspace bar, hid repeated captions and tightened desktop rows; captured and opened all ten final images. All tasks remain readable with no clipping or horizontal overflow. Grove and Folio deliberately stack their groups and therefore scroll sooner than Signal's three-column composition. The comparison sheet uses crops of these final captures, rather than separately drawn UI.

Interaction verification found and fixed an overly broad concept-picker selector before delivery. The final browser checks passed. The automated contrast checker initially followed Folio's positioned navigation back to the red rail background; an explicit white navigation background now matches the rendered desktop surface and makes the check unambiguous.

## Sample content and limits

All task titles, notes, recurrence descriptions, reminder times, list names/counts, past-day examples and the November 17 display date are illustrative. Replace them with real account data when applying a selected direction.

Not verified: native Tauri/WebView2 rendering, full production feature/state coverage, screen-reader announcements in assistive software, every possible user-content length, and trademark availability of the logo concepts. These prototypes have no network or async data loading, so production loading/offline/error states are outside this study. The selected design will still need those states, final icon sizes, and actual application integration. No changes were made to the app or its existing tests.

## Signal in the app

Recorded when the selected Signal direction was built into the app on November 17, 2026 (commit c45252b). File and line references are as they stood then.

Two screenshot rounds captured Today and Settings in all five palettes at **1440, 430 and 390px**. Inspected contact sheets and individual captures. First-round refinement made the narrow Today heading fluid and added visible creation-field labels. Second-round captures retain readable task text and all Settings controls, with no horizontal overflow. A populated daily list and the full Settings screen scroll vertically in the narrow layout, as intended.

| Severity | Location | Before | After | Why |
| --- | --- | --- | --- | --- |
| MEDIUM | `src/index.css`, `src/today/TodayScreen.tsx:169` | Purple identity and a narrow, rounded layout at every window width | Signal typography, stepped identity, square task panels and responsive columns | Applies the owner's selected direction while preserving daily-list behavior. |
| MEDIUM | `src/today/ItemRow.tsx:75` | Three row actions competed with task titles in a narrow window | One details action, with rename and delete inside details | Keeps the task title and checkbox easy to use at the desktop target width. |
| LOW | `src/today/AddForms.tsx`, `src/lists/ListScreen.tsx`, `src/today/ItemDetails.tsx` | Creation inputs depended on placeholder or accessible-only labels | Persistent visible labels | The field's purpose remains visible while typing. |

Checks performed:

- Production build / TypeScript and ESLint passed; the design-taste source linter reported **0 FAIL, 0 WARN**.
- All **208 existing tests** passed.
- Browser verification exercised task completion, adding tasks, long titles, renaming, subtasks, theme selection, keyboard selection and focus, persistence across reload, cross-window propagation, invalid preferences and blocked storage.
- Today and Settings had no horizontal overflow at **360, 390, 430, 720, 960 and 1440px**.
- Computed Settings text contrast passed the applicable 4.5:1 / 3:1 thresholds for all five palettes. The app rendered under the production web CSP, with local fonts and CSS-based palette swatches.
- An actual service-worker offline restart preserved the chosen theme, local tasks and Archivo font; theme changes still worked offline.
- Windows-only Settings controls and the 520 × 108 quick-add component rendered at their target widths in Chromium with simulated Tauri IPC. The debug Windows executable compiled successfully using the installed Visual Studio 2022 development environment.

No new placeholder claims or product copy were introduced. Preview screenshots use synthetic tasks and an `example.test` account, not real account data. Tinted task groups and the progress ring are intentional D22 features. Not verified: interactive operation of the newly built executable inside an installed WebView2 window, or tray/background behavior in that new executable. No sync or native background logic changed.
