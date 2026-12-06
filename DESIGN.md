# Astir: Signal

Signal is the owner's selected direction from the [original five studies](docs/design-exploration/README.md). It is a working daily list, not a dashboard: the day, actual remaining work and checkboxes are the visual center. D22 in the [spec](docs/specs/2026-11-16-astir-v1.md) records the selection; D46 records the implementation defaults for appearance.

## Identity and type

The stepped mark suggests getting up and moving. `src/ui/Brand.tsx` shares it across loading, sign-in, browser handoff and the signed-in UI. The stable yellow-and-ink app icon and favicon use the same silhouette. `src-tauri/app-icon.svg` owns the native icon source; regenerate the existing desktop assets with `npx tauri icon src-tauri/app-icon.svg`.

Archivo is the single family: sturdy, open text for tasks and its heavier weights for Signal's sign-like headings. It is bundled as a variable WOFF2, not requested from a font service. Its SIL OFL ships at `public/licenses/Archivo-OFL.txt`. The scale is 16 / 20 / 28 / 48 / 96px, with the Today heading adapting between 48 and 72px in a narrow window. Text stays at least 16px. Numeric progress and counts use tabular figures.

## Palettes

All colors live in `src/appearance/themes.css`. Avoid hard-coded product colors in individual components.

| Theme | Mode | Background | Text | Progress surface | Action accent |
| --- | --- | --- | --- | --- | --- |
| Signal | Light | `#ffffff` | `#20251f` | `#f4d447` | `#20251f` |
| Blueprint | Light | `#ffffff` | `#1e3248` | `#c7ddf8` | `#214f85` |
| Fern | Light | `#fbfdf9` | `#233e2d` | `#d6e3b8` | `#28513b` |
| Midnight | Dark | `#172832` | `#edf4f3` | `#284953` | `#a5d8d2` |
| Carbon | Dark | `#242522` | `#f2f1e8` | `#494128` | `#edcf80` |
| Dusk | Dark | `#231d2c` | `#f1ecf6` | `#44345a` | `#cdb6f0` |
| Moss | Dark | `#1a231c` | `#eef3e8` | `#34482c` | `#bfe08f` |
| Obsidian | Dark | `#111214` | `#f3f4f6` | `#2a3243` | `#c3d3f5` |

The `astir-theme` preference is per device, outside account sync. The small HTML-head entry applies it before React renders. An unset or invalid preference follows the OS (Signal / Midnight); selecting any palette explicitly pins it. Other tabs and the quick-add webview follow storage changes. If persistence is blocked, the palette still applies and Settings explains how to retain it.

## Composition

Spacing is based on 4px. Panels have square corners and separate through flat color; controls use 4px corners. The progress block is the deliberate bold element. There are no shadows for elevation, gradients, entrance animations or ongoing decorative motion. A 2px navigation rule anchors the workspace. Focus uses an explicit 3px outline, and primary targets are at least 44px.

```text
Wide browser (1120px and above)
[brand / Today / History / named lists / New list / Settings / Sign out]
[Today + date + Add task                  ][ring / remaining / reset]
[Today's one list, in the owner's order                                ]
[Add box, in its own panel                                             ]

Windows utility window (440px default)
[brand                     Settings / Sign out]
[Today / History / named lists / New list      ]
[date                                         ]
[Today                                Add task]
[ring / remaining / reset                     ]
[Today's one list: drag handle, check, title  ]
[Add box: Once / Every day / Chosen days      ]

Narrow Settings
[header and navigation                        ]
[Settings / account                           ]
[Appearance: two-column palette picker        ]
[Day boundary / Windows options / devices     ]
[Export / sign-out / account deletion         ]
```

The browser and native app use the same components. Width, not a platform fork, determines the composition. The Windows shell starts narrow and remains resizable. Settings scrolls vertically in one readable column; controls and prose wrap within that column. Rename and delete show only on an open task's title row, so closed rows stay usable in a narrow window. An open task is a bordered card, and Today's add box is a separate panel below the list, so neither reads as part of the other.

The screenshot rounds and checks made when Signal was built into the app are recorded in the [design review](docs/design-exploration/REVIEW.md#signal-in-the-app).
