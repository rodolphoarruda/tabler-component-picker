# tabler-component-picker

A single-file, zero-dependency, dev-only inspector for Tabler HTML pages. Hover any
component to see its unique id, then copy clean `HTML` — or, for chart cards, a rich
`HTML+JS` block ready to paste into a coding-agent prompt.

Source: `tabler-component-picker.js` (~22 KB, no build step, no dependencies).

> Built for [Tabler](https://tabler.io/admin-template) — if this tool saves you time,
> please consider purchasing the Tabler admin template and its add-ons. It directly
> supports the author and keeps this excellent work going.

## Intended use — the micro workflow

Tabler ships hundreds of polished components, but lifting the *right one* into your
own web app usually means digging through demo pages and hand-trimming markup. This
script removes that friction with a three-step micro workflow:

1. **Pick** — browse any Tabler page and hover the exact component you intend to
   implement (card, table, modal, alert, chart card, …). It highlights in place
   with a stable id, so you know precisely what you are getting.
2. **Copy** — one click copies the component's clean structure (and, for charts, its
   CSS vars plus the init JS/data with `svg-start`/`svg-end` placement markers) to
   the clipboard.
3. **Build** — paste the block straight into a coding-agent prompt and have it
   integrate the component into your web app — same structure, same data, no
   retyping, no missing pieces.

That pick → copy → prompt loop is the value: any dev working with Tabler can go from
"I like that component" to agent-ready source in seconds.

## What it does

- **Visual identification** — hover highlights components (`2px dashed blue`) and
  sub-blocks (`2px solid green`), with a floating badge showing the unique id
  (e.g. `card-04-total-users`) and a copy button.
- **Unique ids** — assigns stable `data-tcp-id` / `data-tcp-role` attributes at load
  (e.g. `card-04-total-users`, `card-04-total-users > card-body-1`). Cards inside
  `.col-*` grid wrappers are handled correctly: the wrapper is skipped, the card wins.
- **Two copy modes**
  - Plain cards → `Copy component` / `Copy sub-block`: clean outer HTML plus a
    `<!-- file: … | component: … -->` header.
  - Chart cards → `Copy for agent (HTML+JS)`: HTML with the rendered Apex SVG replaced
    by `svg-start` / `svg-end` markers, plus the matching `<script>` init/data block
    and a `deps` comment (ApexCharts).
- **Agent-ready output** — everything the agent needs (structure + CSS vars + init JS +
  data), without the noise of Apex-generated SVG (which is omitted on purpose).
- **Hover UX that works** — 700 ms grace timer so the pointer can travel from the
  component to the badge button; `mouseenter` on the badge cancels the hide.
- **Dev-only helpers** — `Alt+L` toggles inspection, status pill (`Picker ON/OFF`),
  toast confirmations, green flash on the copied node, clipboard fallback for `file://`.

## Quick start (dev only)

1. Copy `tabler-component-picker.js` next to the page you want to inspect.
2. Add it at the end of **one** page first (smoke test), before `</body>`:

```html
<!-- Tabler Component Picker (dev only) -->
<script src="./tabler-component-picker.js" defer></script>
```

`defer` (or end-of-body placement) is required — the script appends UI nodes to `document.body`.

3. Open the page:
   - Pill `Picker ON (Alt+L)` appears bottom-left.
   - Hover a card → blue outline + badge `card-XX [Copy component]`.
   - Hover a header/body → green outline + `Copy sub-block`.
   - Hover a chart card → badge reads `Copy for agent (HTML+JS)`.
4. Click the badge button (you have ~700 ms to reach it), then paste.
5. Remove the `<script>` tag before shipping to production.

## Copy output

Plain component:

```html
<!-- file: dashboard/index.html | component: card-11 -->
<div class="card card-sm">...</div>
```

Chart component (agent mode):

```html
<!-- file: dashboard/index.html | component: card-04-total-users -->
<!-- deps: ./dist/libs/apexcharts/dist/apexcharts.min.js -->
<!-- chart: #chart-visitors (rendered svg omitted — see svg-start/svg-end markers) -->
<div class="card">
  ...
  <div id="chart-visitors" class="position-relative" role="img" aria-label="Total users">
    <!-- svg-start: #chart-visitors (original SVG/rendered chart area — paste your SVG here) -->
    <!-- svg-end: #chart-visitors -->
  </div>
  <style>:root { --chart-visitors-color-0: ... }</style>
</div>

<script>
// init extracted from dashboard/index.html for #chart-visitors
;(function () { /* ...new ApexCharts(document.getElementById('chart-visitors'), {...})... */ })()
</script>
```

Static Tabler icon SVGs (`<svg class="icon">`) are preserved — they are source.
Only the chart render area is replaced by the markers, so the agent (or a human) knows
exactly where to paste the SVG of their choice.

## How it is implemented

All logic lives in one IIFE in `tabler-component-picker.js`:

| Area | Implementation |
|---|---|
| Guard | `window.__tablerComponentPickerLoaded` prevents double loads. |
| Selectors | `CONFIG.topSelectors` (`.card`, `.table-responsive`, `.modal`, `.alert`, `.offcanvas`, `.nav-tabs`, `.accordion`, `.row > [class*="col-"]`), `subSelectors` (header/body/footer, progress, chart, svg, table, btn-list, list-group), `ignoreSelectors` (own UI + `script/style/link/meta`). |
| Col-wrapper fix | `isColWrapper()` skips `.col-*` nodes that only wrap a `.card`/`.table-responsive`; the parent check ignores those wrappers so `card inside col` (the default dashboard layout) is registered. |
| Id assignment | `assignIds()` runs on init + `window load`. Role via `inferRole()`, hint via `inferTitleHint()` (card title slug), counter per role → `card-04-total-users`. Sub-blocks get `parentId > subRole-idx-hint`. Size guard (sub ≥ 95% of parent) only applies when layout is measurable. |
| Hover | `mousemove` → `elementsFromPoint()` → innermost `[data-tcp-is-sub]` else `[data-tcp-id]`. `setHoveredTarget()` highlights + positions the badge. `hideTimer` (700 ms, 350 ms on badge leave) keeps the button reachable. |
| Badge/UI | Nodes `#tcp-badge`, `#tcp-toast`, `#tcp-status-pill` + `<style id="tcp-styles">`, all marked `.tcp-ui` and excluded from picking/copying. |
| Chart mode | `CHART_SEL = [id*="chart"], [class*="chart"], .apexcharts, .apexcharts-canvas`. `hasChart()` switches the button label. `getChartIds()` keeps source ids only (drops `/^apexcharts/i` runtime ids). Rendered SVG inside each chart box is replaced with `svg-start`/`svg-end` comments (outermost box only). |
| JS extraction | `extractChartScripts()` scans inline `document.scripts` (skips self) and keeps blocks that mention the id with `scriptMentionsId()` — an exact match (`'…'`, `"…"`, `#…` + delimiter) so `chart-active-users` never matches `chart-active-users-4`. `findChartLib()` reports the ApexCharts `<script src>`. |
| Cleanup | `cleanNode()` strips `data-tcp-*`, `tcp-highlight*`, `tcp-copied-flash` from the clone **including the root** (`querySelectorAll` skips the root), removes leftover `.tcp-ui` nodes. Root `class=""` attributes are dropped when emptied. |
| Filename | `getFileName()` returns the `dist/`-relative path when applicable, and normalizes directory URLs (`/dashboard` → `dashboard/index.html`). |
| Clipboard | `navigator.clipboard.writeText` when available, `textarea` + `execCommand('copy')` fallback for `file://`. Toast confirms `Copied: …` / `Copied for agent (HTML+JS): …`. |
| Toggle | `Alt+L` flips `isActive`, updates the pill, hides immediately on OFF. |

## Minimal API (console / smoke tests)

```js
window.__tcp.count()    // number of annotated nodes
window.__tcp.rescan()   // re-run assignIds()
window.__tcp.isActive() // inspection on/off
window.__tcp.hasChart(el)
window.__tcp.preview()  // payload for the current hover target
```

## Limitations

- Dev tool only — do not ship the `<script>` tag to production.
- Chart init extraction is heuristic (inline footer scripts matched by chart id). If the
  init lives in an external file, the copy ends with a `not auto-located` comment telling
  you where to look.
- The `:root` chart `<style>` vars in Tabler are global; scope them to your theme tokens
  when integrating into another app.

## Files

```
tabler-component-picker/
├── tabler-component-picker.js  # the inspector (this repo)
└── README.md                   # this file
```

MIT — use freely in dev workflows.
