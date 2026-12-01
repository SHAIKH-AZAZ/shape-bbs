# Shape Diagram (prototype)

Draws a clean rebar shape picture: a U, L or straight bar with `L1` / `L2` / `L3` labels. You export it as PNG or SVG and upload it as a shape image in **Admin → Master → Shapes** (`ShapeForm`: main image, reference image, or the left / right / straight / single bar slots).

It is one HTML file of vanilla JS. Nothing is uploaded anywhere: the drawing happens in the browser. Nothing in bbs-web or bbs-api imports it.

## Run

```bash
cd prototypes/shape-diagram
npm start          # http://localhost:3060  (PORT=… to change)
npm run check      # selfcheck: node:assert checks that the script's ids / shapes / themes match the markup
```

There are no dependencies, so no `yarn` step is needed. Node 20 (the fnm default) is fine. You can also open `viewer.html` straight from disk. The server only re-reads the file on every request, so a refresh picks up edits.

**Needs internet:** Tailwind comes from `cdn.tailwindcss.com` and the Inter / JetBrains Mono fonts from Google Fonts. Offline, the page loses its styling. PNG export still works but falls back to a system font for the labels.

## Shapes

| Key | Shape | Legs | Total length | Bends |
|---|---|---|---|---|
| `u-up` | U, legs up | L1 left leg, L2 base, L3 right leg | L1 + L2 + L3 | 2 × 90° |
| `u-down` | U inverted, legs down | L1 left leg, L2 top, L3 right leg | L1 + L2 + L3 | 2 × 90° |
| `l-up-left` | L, vertical leg on the left going up | L1 vertical, L2 horizontal | L1 + L2 | 1 × 90° |
| `l-down-left` | L, vertical leg on the left going down | L1 vertical, L2 horizontal | L1 + L2 | 1 × 90° |
| `l-up-right` | L, vertical leg on the right going up | L1 vertical, L2 horizontal | L1 + L2 | 1 × 90° |
| `l-down-right` | L, vertical leg on the right going down | L1 vertical, L2 horizontal | L1 + L2 | 1 × 90° |
| `straight` | straight bar | L1 only | L1 | 0 |
| `cont-top` | continuous beam, top bars | Bar-1 … Bar-m over columns C1 … Cn+1 | — | 90° hook at each end |
| `cont-bottom` | continuous beam, bottom bars | Bar-1 … Bar-m over columns C1 … Cn+1 | — | 90° hook at each end |
| `straight-3` | straight bar, names at both ends | L2 over the bar; L1 and L3 printed under the left and right ends | L2 | 0 |
| `lx-right` | long L, leg down at the right end | L2 horizontal, L3 leg; L1 printed under the free end | L2 + L3 | 1 × 90° |
| `lx-left` | long L, leg down at the left end | as `lx-right`, mirrored | L2 + L3 | 1 × 90° |
| `stirrup` | outer ring: closed ring with two 135° hooks at a top corner | L2 top / L4 bottom (width), L3 right / L5 left (height), L1 and L6 hooks | 2·(L2 + L3) + 2·L1 | 4 corners + 2 × 135° |
| `stirrup-tall` | inner ring along Y: tall ring, hooks at the top-right corner, `L1 - L6` label | as `stirrup`; always drawn at least 1.9 × as tall as wide | 2·(L2 + L3) + 2·L1 | 4 corners + 2 × 135° |
| `stirrup-wide` | inner ring along X: wide ring, hooks at the top-left corner, `L1 - L6` label | as `stirrup`; always drawn at least 2.3 × as wide as tall | 2·(L2 + L3) + 2·L1 | 4 corners + 2 × 135° |
| `tri-tie` | triangular tie round three corner bars, apex left, both ends hooked back into the triangle | L1 top side, L2 bottom side, L3 vertical side, L4 / L5 above / below the depth arrow, `e` from the top corner down to the apex level | — | — |
| `trap-tie` | trapezoid tie, short side left, hooks at the top-left corner | L1 right (long) side, L2 top, L3 left (short) side, L4 bottom, L5 / L6 hooks | — | — |
| `circ-tie` | circular tie in a round column, six main bars, hooks at upper-left | `d` tie diameter, `CD` column diameter | — | — |
| `link` | single leg with a 135° hook at each end, both curling right | L1 leg | L1 | 2 × 135° |
| `span-break` | beam line through a column, column cut by break marks top and bottom | labels `span 1`, `span 2` | — | — |

### Continuous beam shapes (`cont-top`, `cont-bottom`)

These draw the **main image** for the continuous beam top / bottom bar shapes: the whole beam with every bar, not one bar. (The per-position pictures, left / right / straight / single, are the separate `top-*.svg` / `bottom-*.svg` set.) Layout, left to right:

```
 ┌──────────────────────────────────────────────── beam outline
 │ ┌Bar-1──────────┐            ┌Bar-3┐          top: hooks down, laps at mid-span
 │ │        ══════Bar-2═══════════    │          bottom: hooks up, laps at the column face
 │   ┌──────┐   ┌──────┐   ┌──────┐   ┌──────┐   span brackets
 │   Beam-B1a   Beam-B1b   Beam-B1c   Beam-B1d
 C1        C2         C3         C4         C5
```

- **Spans** (1–8): number of beam spans; columns are spans + 1.
- **Bars** (1–8, capped at Spans): number of stock bars. Laps = bars − 1, spread evenly: lap *k* goes in span `round(k · spans / bars)`, kept off the first span. With 4 spans and 3 bars that is span b and span d, as in the reference drawing.
- **Beam ID**: spans are named `Beam-<ID>a`, `Beam-<ID>b`, …
- Consecutive bars sit on two levels a little apart, so each lap shows as two parallel lines. Bar-1 is on the outer level: nearest the top for `cont-top`, nearest the beams for `cont-bottom`.
- Bars use the bar colour and thickness; the beam outline and span brackets use the line colour. Label size is 0.6 × the label font slider. The leg-length card, label names and dimension lines don't apply here.

This is a schematic. Where the laps really fall comes from the continuous-beam walk (`continuousBeamBars.ts`), not from this picture.

### Long L options (`lx-right`, `lx-left`)

**Name on the vertical leg** picks which name the leg carries: `L3` (default; `L1` goes under the free end of L2) or `L1` (`L3` goes under the free end). The leg's height comes from that name's slider. The name under the free end is a label only. It has no dimension line and isn't added to the total.

**Flip** mirrors the shape top-to-bottom: the leg points up, `L2` goes below the horizontal and the free-end name goes above it. Long L-Right / Long L-Left × leg name L3 / L1 × flip gives all eight variants.

### Tie shapes (`tri-tie`, `trap-tie`, `circ-tie`)

Fixed-proportion pictures: no length sliders, the labels carry the meaning. Main bars are drawn as circles in the line colour (filled for the triangle, hollow for the circle). The arrows (L4 / L5 depth and `e` on the triangle, `d` and `CD` on the circle) appear only with **Show dimension lines**; the labels are always there. Renamed label names apply (L1 → `A`, …); `e`, `d` and `CD` are fixed.

### Stirrup options (`stirrup`, `stirrup-tall`, `stirrup-wide`)

The three cards draw the three reference stirrups. Picking a card sets its hook corner and hook label; the selects below can still change them.

| Card | Ring | Hook corner | Hook labels |
|---|---|---|---|
| Outer Ring | near-square (width ≤ 1.35 × height), large round corners, hooks leave the corner arc | top-left | `L1` and `L6` apart |
| Inner Ring Y (inner ring along Y) | portrait | top-right | `L1 - L6` |
| Inner Ring X (inner ring along X) | landscape | top-left | `L1 - L6` |


- **Hook corner:** top-left (default) or top-right.
- **Hook labels:** `L1` and `L6` printed apart, one beside each hook, or together as `L1 - L6`.
- Sliders: L1 is the hook length (used for both L1 and L6), L2 is the width (printed L2 on top, L4 at the bottom), and L3 is the height (printed L3 on the right, L5 on the left). The width-to-height ratio follows L2 : L3, with each side at least 140 px.
- The corners stay visibly round, at least 10 px, whatever the bend radius slider says.

The total shown under the drawing is a plain sum of the legs. It does not deduct for bends, so it is **not** a cutting length. Cutting length comes from the shape's formula in the Shapes master, not from this picture.

## Controls

| Control | What it does |
|---|---|
| Shape cards | Pick one of the twenty shapes above |
| L1 / L2 / L3 (number + slider) | Leg lengths in mm. Only the legs the shape has are shown. The slider goes to 1200 mm for bent legs and to 12000 mm (one stock bar) for `straight`. |
| Label Text Format | `tag` → `L1` · `val` → `300` · `both` → `L1 = 300` |
| Custom Label Names | Rename L1 / L2 / L3, e.g. `A`, `B`, `Hook`. They are escaped before going into the SVG. |
| Label Font Size | Label size; the canvas leaves room on the sides so big labels stay inside |
| Show dimension lines | Off (default): labels only. On: dimension lines with end ticks and arrowheads. |
| Colour scheme | `blue` / `red` / `black` (Monochrome, **default**) / `green` presets, plus separate pickers for bar, label and line colours |
| Bar thickness / Bend radius | Stroke width of the bar (default 5 px) and radius of each bend (default 4 px). The radius is clamped to 2–50 and to half the shortest leg. |
| Aspect ratio | 2:1, 16:9 or Wide working canvas |

## Export

| Button | Output |
|---|---|
| **Download PNG** | `rebar-<shape>-<L1>-<L2>.png` (continuous: `rebar-<shape>-<spans>span-<bars>bar.png`), at 2× the cropped drawing size |
| **Download SVG** | `rebar-<shape>-schedule.svg` with the Inter 800 label font embedded, so it looks the same on other machines |
| **Copy SVG** | The same SVG markup to the clipboard |

Before export, the drawing is cropped to its content plus a small margin, so the image has no empty border.

**Upload the PNG, not the SVG, to the Shapes master.** The BBS Excel export puts shape images in with ExcelJS `workbook.addImage` (`bbs-api/src/services/import-dwg/utils/getImageOfShape.ts`), which takes PNG / JPEG / GIF only, and only PNGs get trimmed (`trimPng`). An SVG shows on screen in bbs-web but will not land in the Excel sheet.

## How the drawing scales

- Each leg is scaled **on its own** against a fixed 1200 mm reference (the slider max), and is clamped to a minimum on-screen size of 40 px for legs and 200 px for the base. So changing L1 never resizes L3. An older version divided both legs by `max(L1, L3)`, which coupled them.
- Proportions are only roughly right. A 50 mm leg and a 100 mm leg both hit the 40 px minimum. This is a schedule picture, not a scale drawing.
- `straight` is always drawn full width; its label carries the length.

## History

Built outside the repo and kept in `~/Downloads/multi_shape_rebar_diagram_generator.html`. In sessions on 2026-11-03 and 2026-11-04 its dimension arrows were lengthened to reach the labels and end ticks, shapes 2–7 were matched to a reference drawing, and the L1-resizes-L3 bug was fixed. Copied here on 2026-11-16 as `viewer.html`; the same day the defaults were changed to Monochrome, 5 px bar, 4 px bend (were Classic Blue, 11 px, 24 px).

## Files

| File | What |
|---|---|
| `viewer.html` | The whole app: markup, Tailwind classes, and the script (`state`, `renderDiagram`, `makeVerticalDimension` / `makeHorizontalDimension`, `cropToContent`, export handlers) |
| `shape-diagram.mjs` | `serve` (static server on 3060) and `selfcheck` |
| `package.json` | `npm start` / `npm run check`, no dependencies |
