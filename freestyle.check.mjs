#!/usr/bin/env node
/**
 * Checks the custom ("free") shape geometry in viewer.html: the block between
 * freestyle-geom:start and freestyle-geom:end, run in Node with no DOM.
 *
 *   node freestyle.check.mjs
 */
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const html = readFileSync(new URL('./viewer.html', import.meta.url), 'utf8');
const block = html.match(/\/\* freestyle-geom:start \*\/([\s\S]*?)\/\* freestyle-geom:end \*\//);
assert.ok(block, 'freestyle-geom block present in viewer.html');
const g = new Function(`${block[1]}; return { freeLabel, segmentsToMm, closingLeg, freeBends, schematicPx, labelNormal, freeCrossings, validateFree };`)();

let n = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); n++; };
const near = (a, b, msg, eps = 1e-6) => { assert.ok(Math.abs(a - b) < eps, `${msg}: ${a} ≠ ${b}`); n++; };
const leg = (len, bend = 90, turn = 'left', name = null, side = 'auto') => ({ len, bend, turn, name, side });
const shape = (segments, extra = {}) => ({ version: 1, title: 't', closed: false, startDir: 0, closeName: null, segments, ...extra });

// U, legs up: start at the top-left going down, then two left turns (y is up in mm space)
const U = shape([leg(300, 0), leg(800), leg(300)], { startDir: 270 });
assert.deepEqual(g.segmentsToMm(U).pts, [[0, 0], [0, -300], [800, -300], [800, 0]]); n++;
ok(g.freeCrossings(U).length === 0, 'U does not cross itself');
assert.deepEqual(g.freeBends(U), [90, 90]); n++;

// Z: 135° left then 135° right leaves the last leg parallel to the first
const Z = shape([leg(300, 0), leg(500, 135, 'left'), leg(300, 135, 'right')]);
const z = g.segmentsToMm(Z);
near(z.heads[2], z.heads[0], 'Z end leg parallel to the first');
near(z.pts[3][0], 600 - 500 * Math.SQRT1_2, 'Z end x');
near(z.pts[3][1], 500 * Math.SQRT1_2, 'Z end y');

// Closed: three legs of a rectangle, the fourth (closing) leg is computed
const box = shape([leg(400, 0), leg(200), leg(400)], { closed: true });
const c = g.closingLeg(box);
near(c.len, 200, 'closing leg length');
ok(c.bend === 90 && c.turn === 'left' && c.startBend === 90 && c.startTurn === 'left', 'closing corners square, turning left');
assert.deepEqual(g.freeBends(box), [90, 90, 90, 90]); n++;
ok(g.freeLabel(box, 3) === 'L4', 'closing leg auto-named after the last leg');
ok(g.closingLeg(shape([leg(100, 0), leg(100, 120), leg(100, 120)], { closed: true })) === null, 'legs that already meet need no closing leg');

// Validation messages (the UI shows these as written)
ok(g.validateFree(shape([leg(300, 0), leg(300, 180)])).errors[0].includes('180° bend folds the bar onto itself'), '180° bend rejected');
ok(g.validateFree(shape([leg(5, 0)])).errors[0] === 'L1: length must be 10 to 12000 mm.', 'too-short leg rejected');
ok(g.validateFree(shape([leg(300, 0), leg(300)], { closed: true })).errors.includes('A closed shape needs at least 3 legs.'), 'closed needs 3 legs');
for (const bad of [{}, { version: 2 }, { version: 1, segments: 'x' }, null, shape([{ len: '300', bend: 0, turn: 'left', name: null, side: 'auto' }])]) {
  assert.deepEqual(g.validateFree(bad).errors, ['Not a shape file.']); n++;
}

// The closing leg follows the typed-leg rules: a fold-back corner and a too-short leg are both reported
const fold = g.validateFree(shape([leg(400, 0), leg(100), leg(100), leg(100)], { closed: true }));
ok(fold.errors.some(e => e.startsWith('Closing leg L5 folds back')), 'closing leg fold-back rejected');
const stub = g.validateFree(shape([leg(400, 0), leg(100), leg(400), leg(95)], { closed: true }));
ok(stub.errors.some(e => e === 'Closing leg L5 is 5 mm; it must be 10 to 12000 mm.'), 'closing leg too short rejected');
ok(g.validateFree(box).ok, 'square closing leg passes');

// No limit on legs: 25-leg zigzag is valid and auto-named L1…L25
const zig = shape(Array.from({ length: 25 }, (_, i) => leg(200, i ? 60 : 0, i % 2 ? 'left' : 'right')));
ok(g.validateFree(zig).ok, '25 legs is valid');
ok(g.freeLabel(zig, 24) === 'L25', 'auto name L25');

// Auto names follow position; an override survives insert and delete
const named = shape([leg(300, 0), leg(300, 90, 'left', 'TOP'), leg(300), leg(300)]);
named.segments.splice(2, 0, leg(150));   // insert at 2
named.segments.splice(4, 1);             // delete 4
assert.deepEqual(named.segments.map((_, i) => g.freeLabel(named, i)), ['L1', 'TOP', 'L3', 'L4']); n++;
named.segments[2].name = '';
ok(g.freeLabel(named, 2) === '', 'blank name means no label');

// Schematic: angles exact, no leg under minPx, longest leg at maxPx
const mixed = shape([leg(6000, 0), leg(75, 135), leg(1200, 90, 'right')]);
const { pts } = g.schematicPx(mixed, 60, 420);
const mm = g.segmentsToMm(mixed).pts;
for (let i = 0; i < 3; i++) {
  const [a, b] = [pts[i], pts[i + 1]], [p, q] = [mm[i], mm[i + 1]];
  const pxLen = Math.hypot(b[0] - a[0], b[1] - a[1]);
  ok(pxLen >= 60 - 1e-9 && pxLen <= 420 + 1e-9, `leg ${i + 1} within 60–420 px`);
  near(Math.atan2(-(b[1] - a[1]), b[0] - a[0]), Math.atan2(q[1] - p[1], q[0] - p[0]), `leg ${i + 1} angle kept`, 1e-9);
}
near(Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]), 420, 'longest leg at maxPx');

// Crossing legs are reported
const loop = shape([leg(400, 0), leg(200), leg(200), leg(300)]);
assert.deepEqual(g.freeCrossings(loop), [[0, 3]]); n++;

// Label side: on a U (screen space, legs up), auto puts L1 outside (left of the drawing) and L2 below
const Upx = g.schematicPx(U, 60).pts;
const legsOf = p => p.slice(1).map((Q, i) => [p[i], Q]);
const centre = [Upx.reduce((s, p) => s + p[0], 0) / Upx.length, Upx.reduce((s, p) => s + p[1], 0) / Upx.length];
const others = i => legsOf(Upx).filter((_, j) => j !== i);
assert.deepEqual(g.labelNormal(Upx[0], Upx[1], 'auto', others(0), centre, 40).map(v => Math.round(v) + 0), [-1, 0]); n++;
assert.deepEqual(g.labelNormal(Upx[1], Upx[2], 'auto', others(1), centre, 40).map(v => Math.round(v) + 0), [0, 1]); n++;
assert.deepEqual(g.labelNormal(Upx[0], Upx[1], 'left', [], centre, 40).map(v => Math.round(v) + 0), [1, 0]); n++;

console.log(`freestyle check ok (${n} checks)`);
