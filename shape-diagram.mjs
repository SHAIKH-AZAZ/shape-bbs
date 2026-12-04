#!/usr/bin/env node
/**
 * Rebar shape diagram generator — serves viewer.html and checks it.
 *
 *   node shape-diagram.mjs serve       # viewer on http://localhost:3060 (PORT overrides)
 *   node shape-diagram.mjs selfcheck   # node:assert checks on viewer.html's wiring
 *
 * Zero dependencies. All drawing happens in the browser (viewer.html); this file only serves it.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

const VIEWER = fileURLToPath(new URL('./viewer.html', import.meta.url));

async function serve(port = Number(process.env.PORT) || 3060) {
  const { createServer } = await import('node:http');
  createServer((req, res) => {
    if (req.method !== 'GET' || !['/', '/index.html', '/viewer.html'].includes(req.url.split('?')[0])) {
      res.writeHead(404).end('not found');
      return;
    }
    // Re-read on every request so edits to viewer.html show on refresh.
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(readFileSync(VIEWER));
  }).listen(port, '127.0.0.1', () => console.log(`Shape diagram → http://localhost:${port}`));
}

// The page is one file of vanilla JS wired to the markup by id and data-* attributes.
// A renamed id or a removed button breaks it silently at runtime, so check the wiring.
function selfcheck() {
  const html = readFileSync(VIEWER, 'utf8');
  let n = 0;
  const ok = (cond, msg) => { assert.ok(cond, msg); n++; };

  const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]));
  const usedIds = new Set([...html.matchAll(/getElementById\(['"]([^'"]+)['"]\)/g)].map(m => m[1]));
  ok(usedIds.size > 0, 'script looks up elements by id');
  for (const id of usedIds) ok(ids.has(id), `script uses #${id} but the markup has no such element`);

  const shapeNames = html.match(/const shapeNames = \{([\s\S]*?)\};/);
  ok(shapeNames, 'shapeNames table present');
  const shapeKeys = [...shapeNames[1].matchAll(/'([a-z0-9-]+)':/g)].map(m => m[1]);
  const shapeCards = [...html.matchAll(/data-shape="([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual([...shapeCards].sort(), [...shapeKeys].sort(), 'every shape has one card and one name'); n++;
  for (const s of shapeKeys) ok(html.includes(`'${s}'`), `renderer mentions shape ${s}`);

  const themeBlock = html.match(/const themeColors = \{([\s\S]*?)\n {4}\};/);
  ok(themeBlock, 'themeColors table present');
  const themes = [...themeBlock[1].matchAll(/^ {6}([a-z]+): \{/gm)].map(m => m[1]);
  const themeBtns = [...html.matchAll(/data-theme="([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual([...themeBtns].sort(), [...themes].sort(), 'every theme has one button and one colour set'); n++;

  const fmts = [...html.matchAll(/data-fmt="([^"]+)"/g)].map(m => m[1]).sort();
  assert.deepEqual(fmts, ['both', 'tag', 'val'], 'label formats tag / val / both'); n++;

  for (const btn of ['btn-copy-svg', 'btn-download-svg', 'btn-download-png']) ok(ids.has(btn), `export button #${btn}`);

  // Side inclination rows are looked up with template ids, so the scan above can't see them
  for (const [k, home] of [['l1', 90], ['l2', 0], ['l3', 90]]) {
    for (const id of [`row-angle-${k}`, `num-angle-${k}`, `range-angle-${k}`]) ok(ids.has(id), `inclination #${id}`);
    ok(html.includes(`data-leg="${k}" data-angle="${home}"`), `inclination presets for ${k}`);
  }

  // Custom (free) shapes: card, tile grid and status are wired by id; saved tiles are added at runtime with
  // data-custom, so the only static data-shape="free" is the New tile (freestyle.check.mjs tests the geometry)
  for (const id of ['card-free', 'custom-tiles', 'free-rows', 'free-closed', 'free-import', 'stat-sides', 'total-sides-val', 'field-names']) ok(ids.has(id), `custom shape #${id}`);
  ok(shapeCards.filter(s => s === 'free').length === 1, 'exactly one New shape tile');
  ok(/\/\* freestyle-geom:start \*\/[\s\S]+\/\* freestyle-geom:end \*\//.test(html), 'freestyle-geom block markers');

  console.log(`selfcheck ok (${n} checks)`);
}

const [cmd] = process.argv.slice(2);
const commands = { serve: () => serve(), selfcheck };
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!commands[cmd]) {
    console.log('usage: node shape-diagram.mjs serve | selfcheck');
    process.exit(1);
  }
  await commands[cmd]();
}
