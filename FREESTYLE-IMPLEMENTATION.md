# Freestyle shape: implementation plan

Design and decisions: [`FREESTYLE-PLAN.md`](FREESTYLE-PLAN.md) §12. In short:
- **Bend:** deflection.
- **Scale:** schematic.
- **Hooks:** never named.
- **Storage:** this browser only.
- **Legs:** no limit on L sides, and every leg is editable on its own.

Code references are to function names in `viewer.html`, because line numbers move.

## Status

**Phase 1 is built (2026-12-02).** `npm run check` passes (115 asserts) and so does `npm run check:free` (37). All 21 presets render byte-identically to the pre-change baseline in four configurations: base, dims + "L1 = 300", angles, 135° hooks. Phase 2 (§8: drawing on the canvas, drag, undo/redo) has not been started.

Where the build differs from this plan:
- **Scale.** The longest leg is `max(2·minPx, min(420, 2400 / legs))` px, not a fixed 420. Otherwise a 25-leg bar became a long staircase with tiny labels once it was cropped. `minPx` (1.2 × the widest label) is capped at 250 px, so the "L1 = 300" format doesn't make every leg the same length.
- **Closing leg name.** The model has a `closeName` field (null means auto), but no UI sets it yet, so the closing leg is always auto-named.
- **Import.** Import JSON / SVG sits in the Custom shape card, so a custom shape (any one) has to be open first.
- **Closing leg rules.** The computed closing leg must pass the same length (10–12000 mm) and bend (≤ 175°) rules as a typed leg. A failure shows under the table and blocks import, but the drawing still renders.
- **Total label.** For a custom shape the status reads "Sum of legs", not "Total cut length": it adds up the legs with no bend deductions.
- **Imported names.** `name` and `closeName` from a file are cut to 8 characters, the same limit as typing.
- **Legs that already meet.** If a closed shape's legs already meet (no closing leg), the single joining corner is counted as one bend.

## 0. Ground rules

- **One file stays one file.** Everything goes into `viewer.html`. `shape-diagram.mjs` serves only `/`, `/index.html` and `/viewer.html` and returns 404 for everything else, so no new JS file.
- **The drawing pipeline is reused, not forked:**
  - `filletPath(pts, r)` builds the path.
  - `addEndHooks()` reads the rendered path.
  - `cropToContent()` fits the viewBox.
  - the three exports stay as they are.
- **Preset shapes must not change.** After every step, all 21 presets render and export as before (`npm run check` plus a click-through).
- **The data lives in one place:** `state.free`, the custom shape being edited. The table, canvas, status bar and export all read it, and nothing keeps a second copy.

## 1. Data model

```js
// state.free: the open custom shape (also what localStorage stores, one per id)
{
  version: 1,
  id: 'c_' + Date.now().toString(36),
  title: 'Custom 1',          // tile + file name
  closed: false,
  startDir: 0,                // heading of leg 1 in degrees: 0 → right, 90 ↑, 180 ←, 270 ↓
  segments: [
    // name: null = auto "L{n}" (renumbered on every change) · string = user override · '' = no label
    { len: 1000, bend: 0,  turn: 'left', name: null, side: 'auto' },
    { len: 300,  bend: 90, turn: 'left', name: null, side: 'auto' },
  ],
}
```

- **`bend`** is the deflection at the start of the leg: 0–175 in steps of 5. Leg 1's bend is ignored and `startDir` is used instead.
- **`turn`** is `'left'` (counter-clockwise on screen) or `'right'`.
- **No upper limit on `segments.length`.** The minimum is 1 for an open shape and 3 for a closed one (the closing leg comes on top).
- **Names.**
  - `name: null` means "auto". Insert, move and delete renumber the auto names, so L1, L2, L3 never drift to L1, L2, L5.
  - Typing in the name box stores a string.
  - A **↺ auto** button next to it sets `null` again.
  - An empty box stores `''`, which means no label.
- **Hooks** are not segments. Open shapes use the existing End hooks card (`state.hookType`, `state.hookFlip`). Hooks get no name and are not counted in Sides.
- **Style is not saved per shape.** Font size, colours, thickness, bend radius and label format stay global in `state`, the same as presets.

## 2. Geometry: a pure block that Node can run

Put a marked block at the top of the main `<script>`:

```js
/* freestyle-geom:start */
function freeLabel(shape, i) { … }            // null → `L${i+1}`, string as is
function segmentsToMm(shape) { … }            // turtle walk in mm: [{x,y}] points, true geometry
function closingLeg(shape, ptsMm) { … }       // {len, bend, turn} from the last point back to the first
function schematicPx(shape, minPx) { … }      // px points: each leg = clamp(len·k, minPx, 420), angles exact
function validateFree(obj) { … }              // → { ok, errors[] }: used by import and by the table
/* freestyle-geom:end */
```

The rules:

1. **Turtle walk.**
   - `heading = startDir`, start at (0, 0).
   - For leg i ≥ 1: `heading += (turn === 'left' ? +bend : -bend)`.
   - Step `len` along `heading`.
   - The y-axis is flipped for the screen (an up heading is −y).
2. **Schematic scale.**
   - `k = 420 / max(len)`.
   - Each leg is `clamp(len·k, minPx, 420)` px.
   - `minPx = max(48, 1.2 × estLabelW(longest label, fontSize))`. Tying it to label width rather than a fixed 40 px stops every short zigzag leg from being smaller than its own label.
   - Angles are always exact.
3. **Closed shapes.**
   - The closing leg's **length and bends are computed in mm** (`segmentsToMm` + `closingLeg`). Those values feed its label, the Total and the Bends list.
   - In **px**, the closing leg is drawn from the last point to the first, because clamping means the px polygon would not close by itself.
   - If the open legs already meet (gap < 1 mm), no closing leg is added.
   - Closed shapes take **no end hooks** in v1.
4. **Validation** (the messages are the UI copy):
   - `len` outside 10–12000: "Length must be 10 to 12000 mm."
   - `bend` above 175: "A 180° bend folds the bar onto itself; use 175° or a hook."
   - closed with fewer than 3 legs: "A closed shape needs at least 3 legs."
   - unknown `version`, `segments` not an array, a wrong type: "Not a shape file."
   - Self-crossing is a **warning**, not an error: "Legs L2 and L5 cross."

## 3. Wiring changes in `viewer.html`

Make these in order; each is small.

| # | Where | Change | Why |
|---|---|---|---|
| 3.1 | `shapeNames` | add `'free': 'Custom shape'` | the selfcheck pairs each `data-shape` tile with a name |
| 3.2 | library markup | add a **Custom** group: one static `<button data-shape="free" class="shape-card">` "+ New", and an empty `<div id="custom-tiles">` | saved tiles are added at runtime |
| 3.3 | saved tiles | build them with DOM APIs and **`data-custom` set via `dataset`**. Never write a literal `data-shape="${…}"` in a template string | the selfcheck regex scans the whole file, script included, and would count it as a card |
| 3.4 | shape click | replace the per-button listeners on the static `shapeButtons` NodeList with **one delegated click on `#shape-selector`** that re-queries `.shape-card` for the active state | tiles added later otherwise get no listener |
| 3.5 | `getLabelText(key, len)` | split out `labelText(name, len)` (tag / val / both), and keep `getLabelText` as a one-line wrapper | labels are keyed `l1`/`l2`/`l3` today, so L4+ would break |
| 3.6 | `updateLegVisibility` | add a `free` branch **before** the `cont-` early return: hide legs, angle, cont, lx and stirrup; show `#card-free`; disable the three `label-name-l*` inputs; fill the stats (§6) | names come from the table now |
| 3.7 | `isHookable` / `legsDown` | `isHookable('free') = !state.free.closed`; `legsDown('free') = false` (a flat free shape curls its hooks up, like a straight bar) | `addEndHooks` reads both |
| 3.8 | `renderDiagram` | new `else if (state.shape === 'free')` branch → `renderFree(R, fs, strokeW)` returning `{ pathD, html }`, the same contract as `renderBentBar` | one more branch, nothing else touched |
| 3.9 | `aligned()` | lift it out of `renderBentBar` into a top-level `alignedLabel(P, Q, n, text, fs)`. `renderBentBar` calls it with `getLabelText(key, state[key])` | one copy for sloped presets and free legs |
| 3.10 | metadata | in the free branch, append `<metadata id="free-shape">${escapeXml(JSON.stringify(state.free))}</metadata>` inside the SVG | all three exports carry it with no export change |
| 3.11 | `exportSource()` | one helper that clones `svgEl`, removes `.ui-only`, adds `xmlns` and serializes. The three handlers (copy, save SVG, PNG) call it instead of their own `XMLSerializer` code | strips the selection overlay from every export in one place |
| 3.12 | file names | free shape: `rebar-${slug(state.free.title)}.png/.svg`, where `slug` keeps `[a-z0-9-]` and caps at 40 characters | today the name uses `state.shape` and l1/l2, which would export as `rebar-free-300-800.png` |

## 4. Rendering the free shape (`renderFree`)

1. **Points.** `px = schematicPx(state.free, minPx)`, translated so the bbox centre sits at (W/2, 260). `cropToContent()` refits it afterwards, so the size of the shape doesn't matter.
2. **Path.**
   - Open: `filletPath(px, R)`.
   - Closed: `filletPath([...px, px[0], px[1]], R)`. This rounds the closing corner and, by re-entering leg 1, the start corner too.
3. **Labels.** For each leg with a label:
   - `alignedLabel(P, Q, n, labelText(freeLabel(shape, i), len), fs)`.
   - **Side** `left` / `right` = that normal of the leg's heading.
   - **Side `auto`, closed shape:** the normal pointing away from the polygon centroid.
   - **Side `auto`, open shape:** sample 5 points 60 px out on each side, count how many fall within `strokeW + fs/2` of any other leg, pick the side with fewer hits, and break ties to the left.
   - The closing leg gets a label from the mm `closingLeg`.
4. **Dimension lines.** With "Show dimension lines" on, `alignedLabel` already draws the aligned dimension. Nothing new is needed.
5. **Hooks.** `renderDiagram` already calls `addEndHooks()` when `isHookable && hookType`. 3.7 makes that work for open free shapes.
6. **Selection overlay** (`class="ui-only"`, kept **outside `#diagram-content`** so `cropToContent()` ignores it):
   - one wide transparent `<line data-seg="i">` per leg, so a click selects the row;
   - the selected leg drawn again in `--accent` at 40% opacity.
7. **Overlap note.** Collect label bboxes via `getBBox()` after render. If any two overlap, or a label overlaps the path, show the note under the table: "Labels overlap on L3, L5. Flip one." Each name in it is a button that flips that leg's side.

## 5. The Segments card (`#card-free`)

```
Custom shape  [Custom 1____________]   [Duplicate] [Delete]
Start  (→)(↑)(←)(↓) [ 0 ]°     [x] Close shape
 #  Name     Length      Bend     Turn   Side      ⋮
 1  [L1 ]↺  [1000|mm]   start    —      [auto▾]   ⋮
 2  [L2 ]↺  [ 300|mm]   [ 90]°   (↺|↻)  [auto▾]   ⋮   ← row menu: Insert below · Move up · Move down · Delete
 …  (no limit; the card scrolls with the Settings pane)
 [+ Add leg]                          (adds 300 mm, 90°, same turn as the last leg)
 Closing leg (auto): L5 = 412 mm, 101° ↺       ← read-only, closed shapes only
 Export JSON · Import JSON / SVG
```

- **No rebuild while typing.** Inputs update `state.free` and redraw, but the rows are **not rebuilt**. Rows are rebuilt (`renderRows()`) only on add, insert, move, delete, import, opening a tile, and auto-name renumbering. That keeps focus and the caret in place.
- **Build rows with DOM APIs** (`createElement` + `textContent`/`value`). Never interpolate names into `innerHTML`.
- **Linked highlight.** Hovering or focusing a row highlights its leg (overlay), and clicking a leg focuses its row's length box.
- **Each input** uses the same clamp-on-blur behaviour as `syncInput`: it draws the clamped value while typing and writes it back on change.
- **Keyboard:**
  - Enter in a length box moves to the next row's length.
  - Alt+↑ / Alt+↓ moves the row.
  - Ctrl+Z / Ctrl+Shift+Z undo / redo (phase 2 adds this; see §8).
- **Delete shape** asks inline ("Delete Custom 1? [Delete] [Cancel]"), with no `confirm()` dialog.

## 6. Status bar

- **Total cut length:** the sum of `len` plus the closing leg, if any, as `"1 800 mm"`.
- **Bends:** `3 bends (90°, 90°, 135°)`, counted over legs 2…n plus the closing corners. More than 6 shows as `"8 bends"` with the full list in `title`.
- **Sides:** a new `<span class="stat">Sides <strong id="total-sides-val">`, shown only for `free`. The value is the leg count, including the closing leg and excluding hooks. This is Admin → Shapes `numberOfSides`.

## 7. Saving (browser only)

- **localStorage:**
  - Key `shape-diagram.custom.v1` holds an **array** of shape objects.
  - Autosave 300 ms after the last edit.
  - The Custom tiles are rebuilt from it on load and after save, rename or delete.
  - Each tile shows a 44×30 thumbnail: `schematicPx` + `filletPath` in a mini SVG, with no labels.
- **Failure** (quota, private mode, blocked): toast "Couldn't save in this browser. Use Export JSON." Editing keeps working.
- **localStorage belongs to the origin.** If the port changes from 3060, the saved list looks empty. The **JSON file is the durable copy.** Say this in the card's hint text.
- **Export JSON** downloads `rebar-${slug}.json`.
- **Import JSON / SVG:**
  - Read the file as text.
  - For `.svg`, parse with `DOMParser` and read **only** `#free-shape` metadata. Never insert the SVG itself.
  - `JSON.parse`, then `validateFree`.
  - On success, give it a new `id` and save it.
  - On failure, show the plain message inline.

## 8. Phase 2: draw and drag on the canvas

Build this after phase 1 ships and is checked.

- **Toolbar** (free shape only), in the drawing pane head beside the ratio buttons: `Draw` · `Move` · `Undo` · `Redo`.
- **Pointer to drawing coordinates:** `svgEl.getScreenCTM().inverse()`.
- **Draw mode:**
  - Each click appends a leg from the current end.
  - The heading change snaps to 15°; the length is `px / k`, snapped to 10 mm.
  - Shift turns snapping off.
  - Clicking within 12 px of the first point sets `closed = true`.
  - Enter or a double-click ends; Esc drops the leg in progress.
- **Move mode:** drag a corner and the two legs meeting there change.
  - **Freeze `k` for the whole drag**, so the drawing doesn't rescale under the pointer.
  - Recompute mm from the unclamped `k` (a clamped leg cannot be inverted), snap to 10 mm and 5°, and write to `state.free`.
  - The table rows update in place.
- **Undo / redo:**
  - Snapshot `JSON.stringify(state.free)` before each committed change: a row edit on change (not every keystroke), each structural change, each drag end.
  - Stacks are capped at 100 and cleared when another shape is opened.

## 9. Checks

**`npm run check`** (`shape-diagram.mjs selfcheck`) gains:
- ids `card-free`, `custom-tiles`, `total-sides-val` and the free toolbar buttons;
- `'free'` in `shapeNames` and exactly one static `data-shape="free"` tile;
- the `/* freestyle-geom:start */ … /* freestyle-geom:end */` markers are present.

**New `freestyle.check.mjs`** (node:assert, zero deps): it reads `viewer.html`, slices the geom block between the markers and runs it with `new Function(...)`. Expose `estLabelW` as a stub so the block has no other dependencies.

| Case | Expect |
|---|---|
| U: startDir 270, legs 300 / 800 / 300, bends 90 left | mm points (0,0) → (0,-300) → (800,-300) → (800,0); note y is flipped, so check the sign convention once and lock it |
| Z: 300 / 500 / 300 with bends 135 L, 135 R | the end leg parallel to the first, and its x offset |
| Closed rectangle, 3 legs 400 / 200 / 400 | the closing leg is 200 mm with 90° corners |
| 180° bend | `validateFree` gives an error with the exact message |
| 25 legs | no error; `freeLabel` gives L1…L25 |
| Insert at 2, then delete 4 | auto names stay L1…Ln in order; an override `"TOP"` survives |
| Import `{}`, `{version:2}`, `segments:"x"` | each rejected with "Not a shape file." |
| `schematicPx` | no leg shorter than `minPx`, every angle within 1e-9 of the mm angle |

Add a `"check:free": "node freestyle.check.mjs"` script.

**Manual, in the browser, before calling each phase done:**
- every preset still renders the same;
- a 12-leg free shape with dimension lines on;
- closed shape: no hooks offered;
- export PNG and SVG, then re-import that SVG and get the same shape;
- reload the page and the shape is still in Custom;
- no console errors;
- 390 px width: the table scrolls inside the card, no page overflow.

## 10. Build order (phase 1)

1. Geom block + `freestyle.check.mjs` (red, then green). This needs no UI.
2. 3.5 `labelText` split and 3.9 `alignedLabel` lift. Then re-check all presets: they must look identical.
3. 3.11 `exportSource()` refactor. Then re-check the three exports on two presets.
4. 3.1–3.4: Custom group, `'free'`, delegated tile clicks.
5. 3.6–3.8 + §4: `renderFree`, a hard-coded starter shape, visibility, hooks.
6. §5 Segments card: rows, add, insert, move, delete, auto names, closed toggle.
7. §6 stats, 3.10 metadata, 3.12 file names.
8. §7 localStorage, tiles with thumbnails, JSON import/export, SVG import.
9. §4.7 overlap note, linked highlight.
10. Selfcheck additions. Update the AGENTS.md shape-diagram row and its check count (it still says 65; the selfcheck prints 82 today).

Phase 2 (§8) is a separate pass, with its own manual checklist.

## 11. Risks

| Risk | Mitigation |
|---|---|
| Many legs means labels collide | auto side, the overlap note with one-click flip, and blank names. No full auto-layout in v1 |
| Schematic scale hides real proportions | true lengths are always in the labels and the table; the picture is a sketch, like the presets |
| Closed shape looks open-gapped after clamping | the closing leg is drawn px-to-px, so it is always closed in the picture; its label uses the mm value |
| localStorage lost (other port, cleared data) | JSON export is the durable copy, said in the hint text |
| A refactor (3.5, 3.9, 3.11) changes a preset | build order puts each refactor alone, with a preset re-check straight after |
