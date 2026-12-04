# Freestyle shape: plan

Status: design agreed (see §12). Written 2026-12-02 against `viewer.html` as it is now (21 preset shapes).

## 1. Goal

Let the user draw a bar shape that is not in the library, such as a double crank, a Z bar, a hooked chair or an odd-angle ring. Then label its legs L1…Ln and export it as PNG/SVG for Admin → Shapes, the same way as a preset shape.

The output stays a **picture plus leg names**. Formulas, cutting length rules and bend deductions remain in Admin → Shapes. This tool does not compute them.

## 2. What the user sees

```
┌ Shapes ──────────┬ Custom shape 1 ─────────── [Draw][Move][Undo][Redo][Close] ┬ Settings ─────────────────┐
│ Open bars ...    │                                                            │ Segments                  │
│ Continuous ...   │            L2                                              │  #  Length  Bend   Side   │
│ Rings ...        │        ┌────────┐                                          │  1  [300]   start  [auto] │
│ Custom           │   L1   │        │  L3                                      │  2  [800]   90° ↱  [auto] │
│ [+ New]          │  ──────┘        └──────  L4                                │  3  [300]   90° ↳  [auto] │
│ [Custom 1]       │                                                            │  4  [400]   90° ↱  [auto] │
│ [Z bar]          │                                                            │  [+ Add segment]          │
│                  │ Total 1800 mm · 3 bends (90°, 90°, 90°) · 4 sides          │ End hooks · Labels · Colour│
└──────────────────┴────────────────────────────────────────────────────────────┴───────────────────────────┘
```

- **Shapes pane:** a new **Custom** group holds a "+ New" tile plus one tile per saved custom shape. Each tile has a small thumbnail of the shape.
- **Settings pane:** when a custom shape is open, a **Segments** table replaces Leg lengths and Side inclination. End hooks, Labels and Drawing colour stay as they are.
- **Drawing toolbar:** shows only for a custom shape.

## 3. Two ways in, one source of truth

The **segment list** is the shape. The table and the canvas both edit it, so there is never a second copy to keep in sync.

**A. Table entry (exact, ships first).** Each row is one straight leg:

| Field | Meaning | Default |
|---|---|---|
| Length | mm, 10 to 12000 | 300 |
| Bend | Deflection at the start of this leg, using the same convention as Side inclination today: 0° = straight on, 90° = square, 135° = folds back. Direction is ↱ left or ↳ right. Row 1 has no bend; it has a **start direction** instead (→ ↑ ← ↓ or an angle). | 90° ↱ |
| Name | The label text, auto `L1…Ln` in order. It can be edited, or left blank to hide the label (for example on a short hook). | `L{n}` |
| Side | Which side of the leg the label sits on: auto, left or right. | auto |

- Rows can be added, deleted, and moved up or down.
- Bend presets: 45°, 90°, 135°.

**B. Draw on canvas (freestyle, second).**
- **Draw:** click to drop points. Angles snap to 15° and lengths to 10 mm (Shift turns snapping off). Clicking the first point closes the shape. Enter or a double-click finishes; Esc cancels.
- **Move:** drag a point to change the two legs it joins. The table updates live.
- **Lengths you type win.** Dragging rounds to the snap. To set an exact length, type it in the table.
- **Keys:** Ctrl+Z / Ctrl+Shift+Z for undo/redo, Delete to remove the selected point.

**C. Start from a preset (later).** "Edit as custom" on a polyline preset (U, L, crank, long L, straight) copies it into a custom shape, so the user can start from a U and add a crank.

## 4. Data model

```json
{
  "version": 1,
  "id": "c_mi3k2",
  "name": "Z bar",
  "closed": false,
  "startDir": 0,
  "segments": [
    { "len": 300, "bend": 0,  "turn": "left",  "name": "L1", "side": "auto" },
    { "len": 800, "bend": 90, "turn": "left",  "name": "L2", "side": "auto" },
    { "len": 300, "bend": 90, "turn": "right", "name": "L3", "side": "auto" }
  ],
  "hooks": { "type": 0, "flip": false },
  "scale": "schematic"
}
```

- Angles are stored, not points. Points are derived, so a typed 90° stays exactly 90° after any edit.
- **Closed shapes** (rings, ties): the closing leg's length and bend are computed from the others and shown read-only. If the open legs already meet, nothing is added.
- The drawing style (font size, colours, bar thickness, bend radius, label format) stays in the existing `state` and is not saved per shape. This matches how presets work today.

## 5. Drawing it

1. **Geometry.** Turtle walk: `startDir`, then for each leg turn by ±bend and step `len`, which gives the point list. Keep this a pure function `segmentsToPoints(shape)` with no DOM, so it can be checked in Node.
2. **Scale.**
   - **Schematic** (default, same idea as the presets): a common factor, with each leg clamped to 40–400 px so a 75 mm hook beside a 6 m leg is still visible. Angles are always exact; only lengths are distorted.
   - **Proportional**: true ratios, which can make a hook a hairline.
3. **Path.** Reuse `filletPath(pts, bendRadius)`; it already rounds any polyline. Closed shapes add the closing corner.
4. **Labels.** Each name sits at its leg's midpoint, pushed out along the leg's normal.
   - **Auto side:** for a closed shape, away from the centroid. For an open shape, the side with less of the bar near it (sample both and count crossings).
   - With "Show dimension lines" on, use the same aligned dimension as sloped legs use now. Lift the `aligned()` helper out of `renderBentBar` so both share one copy.
5. **Hooks, fit and export.** These are reused unchanged:
   - `addEndHooks()` reads the rendered path, so it works for open custom shapes.
   - `cropToContent()` fits the viewBox.
   - Copy SVG, Save SVG and Export PNG need no change.
6. **Overlap warning.** If two label boxes overlap, or a label sits on the bar, show a small "Labels overlap on L3, L5" note with a one-click flip. No auto-layout beyond that.

## 6. Status bar

- **Total length:** the plain sum of legs, the same as presets ("not a cutting length").
- **Bends:** the count plus the list of angles.
- **Sides:** the segment count. This is the `numberOfSides` value Admin → Shapes asks for (`bbs-api/src/models/shapes.model.ts`), so the admin can copy it straight in.

## 7. Saving

| Where | What | Phase |
|---|---|---|
| localStorage `shape-diagram.custom.v1` | the list of custom shapes; this is what the Custom tiles show | 1 |
| Save / Open JSON file | share a shape with a colleague or keep it in git | 1 |
| Inside the exported SVG, in `<metadata>` | "Open SVG" re-loads the shape for editing | 1 |
| Inside the exported PNG, in a `tEXt` chunk | re-open from the PNG too | later |
| Admin → Shapes API (upload + `numberOfSides`) | one-click publish | later, needs auth; out of the prototype |

## 8. Validation (inline, plain messages)

- Length outside 10–12000 mm: "Length must be 10 to 12000 mm."
- Bend of 180°: "A 180° bend folds the bar onto itself; use 175° or a hook."
- Fewer than 2 legs with Close on: "A closed shape needs at least 3 legs."
- The path crosses itself: a warning only, not blocked ("Legs L2 and L5 cross."). Some real bars do cross.

## 9. Phases

| Phase | Ships | Size |
|---|---|---|
| **1 MVP** | Segments table, geometry + render, auto labels, dimension lines, both-end hooks, close, localStorage + JSON + SVG metadata, Custom group in the library | medium |
| **2 Freestyle** | Draw and Move on the canvas, snapping, undo/redo, overlap warning with flip | medium |
| **3 Extras** | Edit a preset as custom, per-end hook type, curved legs (arcs), PNG metadata, publish to Admin → Shapes | later; pick per need |

## 10. Checks (house rule: one zero-dependency check)

- `npm run check` (`shape-diagram.mjs selfcheck`) gains the new ids: the segments table, toolbar buttons, and the Custom group.
- New `freestyle.check.mjs`:
  - pull `segmentsToPoints` and the closing-leg math out of `viewer.html` (or keep them in a tiny `freestyle-geom.js` that the page loads)
  - assert that a square U, a Z bar and a closed 4-leg ring give the expected points
  - assert the closing-leg length and that a 180° bend is rejected

## 11. Not in scope

- Helical or 3-D bars, such as spirals and helices.
- Cutting length, bend deductions and formulas. Admin → Shapes owns these.
- Multi-bar layouts like Cont. Top/Bottom. Those stay presets.

## 12. Decisions (2026-12-02)

1. **Bend convention:** deflection. 0° = straight on, 90° = square, the same as Side inclination.
2. **Scale:** schematic.
3. **Hooks:** never named. A hook is the End hooks setting, not a segment, so it is not counted in Sides.
4. **Sharing:** this browser only (localStorage plus JSON file). No server.
5. **No limit on L sides.** A shape can have any number of legs, L1…Ln, and each one can be edited on its own: length, bend, turn, name and label side, plus insert, move and delete.

Implementation: [`FREESTYLE-IMPLEMENTATION.md`](FREESTYLE-IMPLEMENTATION.md).
