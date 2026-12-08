// VIEW, SHEET, OUT and APP requirements of SPEC.md. Test names start with the requirement id.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as G from '../src/geom.js';
import * as R from '../src/render.js';
import * as App from '../src/app.js';
import * as Out from '../src/out.js';
import { make } from '../fixtures/make.js';
import { build } from '../build.js';

const demo = App.load(fs.readFileSync(new URL('../fixtures/demo.gcode', import.meta.url), 'utf8'));
const cura = App.load(make('cura'));
const sheet = (o, job = demo) => App.sheet(job, { fileName: 'demo.gcode', title: 'Demo', ...o });
const tags = s => new Set(s.prims.map(p => p.tag));
const texts = s => s.prims.filter(p => p.k === 'text').map(p => p.s);

test('VIEW-1 lines behind or under a part are not drawn', () => {
  const grid = R.gridLines(demo.meta.bed, 10);
  const v = R.draw(demo.model, { grid }, 0.1, {});
  assert.ok(v.grid.length > grid.length * 4, 'grid lines are cut where parts cover them');
  for (let i = 0; i < v.grid.length; i += 4) assert.equal(v.covered((v.grid[i] + v.grid[i + 2]) / 2, (v.grid[i + 1] + v.grid[i + 3]) / 2), false);
  assert.ok(v.edge.length > 0 && v.outline.length >= 2);
});

test('VIEW-2 the small steps of a slope are not drawn, real steps are', () => {
  const ring = r => Array.from({ length: 48 }, (_, i) => [50 + r * Math.cos(i * Math.PI / 24), 50 + r * Math.sin(i * Math.PI / 24)]).flat();
  const stack = shrink => G.unpack({
    layers: 6, zTop: 1.8, bbox: [40, 40, 60, 60], typed: true, brim: [], skirt: [], parts: [{ id: 1, bb: [40, 40, 60, 60], z0: 0, z1: 1.8 }],
    slabs: [0, 1, 2, 3, 4, 5].map(k => ({ z0: k * 0.3, z1: (k + 1) * 0.3, layers: 1, c: [{ p: ring(10 - shrink * k), h: [], part: 1 }] }))
  });
  const length = m => { const e = R.draw(m, null, 0.05, {}).edge; let s = 0; for (let i = 0; i < e.length; i += 4) s += Math.hypot(e[i + 2] - e[i], e[i + 3] - e[i + 1]); return s; };
  assert.ok(length(stack(0.3)) < length(stack(1.5)) * 0.5);   // a 45 degree cone against a stack of terraces
});

test('SHEET-1 one A4 landscape sheet, everything inside it', () => {
  for (const view of ['close', 'bed']) {
    const s = sheet({ view });
    assert.deepEqual([s.w, s.h], [297, 210]);
    for (const p of s.prims) {
      const xy = p.k === 'text' ? [p.x, p.y] : p.a;
      for (let i = 0; i < xy.length; i += 2) assert.ok(xy[i] >= 7.9 && xy[i] <= 289.1 && xy[i + 1] >= 7.9 && xy[i + 1] <= 202.1, `${view} ${p.tag}`);
    }
  }
});

test('SHEET-2 the scale is a common drawing scale and is stated on the sheet', () => {
  const close = sheet({ view: 'close' }), bed = sheet({ view: 'bed' });
  assert.equal(close.scale, '1:1');
  assert.equal(bed.scale, '1:2');
  assert.ok(texts(close).includes('1:1'));
});

test('SHEET-3 Close-up is the default view, Whole bed shows the bed size', () => {
  assert.equal(sheet({}).scale, sheet({ view: 'close' }).scale);
  assert.ok(texts(sheet({})).includes('x 40'), 'the patch position is stated');
  assert.ok(texts(sheet({ view: 'bed' })).includes('200 mm'));
});

test('SHEET-4 nothing about the bed is drawn when the file does not state it', () => {
  const t = tags(sheet({}, cura));
  for (const tag of ['bed', 'grid', 'bednote', 'front']) assert.ok(!t.has(tag), tag);
  assert.ok(t.has('edge') && t.has('brim'));
});

test('SHEET-5 every switch removes its own detail and nothing else', () => {
  const all = tags(sheet({}));
  const owns = { bed: ['bed'], grid: ['grid'], bedNotes: ['bednote'], front: ['front'], brim: ['brim', 'skirt'], dims: ['dim'], title: ['title'], fileTab: ['tab'] };
  for (const [key, gone] of Object.entries(owns)) {
    const t = tags(sheet({ show: { [key]: false } }));
    for (const tag of all) assert.equal(t.has(tag), !gone.includes(tag), `${key} off, ${tag}`);
  }
  for (const [key, title] of Object.entries({ print: 'Print', settings: 'Settings', temperatures: 'Temperatures', parts: 'Parts', file: 'File', sheet: 'Sheet' })) {
    const tx = texts(sheet({ show: { [key]: false } }));
    assert.ok(!tx.includes(title), key);
    assert.ok(tx.includes(key === 'print' ? 'Settings' : 'Print'));
  }
  const none = sheet({ show: { print: false, settings: false, temperatures: false, parts: false, file: false, sheet: false } });
  assert.ok(!tags(none).has('side'), 'no side block at all');
});

test('SHEET-6 a plate without supports is black, white and grey', () => {
  const s = sheet({});
  for (const p of s.prims) assert.ok(p.g >= 0 && p.g <= 1);
  for (const c of Out.toSVG(s).match(/#[0-9a-f]{6}/g)) assert.ok(c.slice(1, 3) === c.slice(3, 5) && c.slice(3, 5) === c.slice(5, 7), c);
});

test('OUT-1 the PDF is one valid A4 landscape page with standard fonts', async () => {
  const pdf = Buffer.from(await Out.toPDF(sheet({}), 'Demo')).toString('latin1');
  assert.ok(pdf.startsWith('%PDF-1.4'));
  assert.ok(pdf.includes('/MediaBox [0 0 841.89 595.28]'));
  assert.equal(pdf.match(/\/Type \/Page\b/g).length, 1);
  assert.ok(pdf.includes('/BaseFont /Helvetica ') && !pdf.includes('/FontFile'));
  const xref = +/startxref\n(\d+)/.exec(pdf)[1];
  assert.ok(pdf.startsWith('xref', xref));
  [...pdf.slice(xref).matchAll(/(\d{10}) 00000 n /g)].forEach((m, i) => assert.ok(pdf.startsWith(`${i + 1} 0 obj`, +m[1]), `object ${i + 1}`));
});

test('OUT-2 text from the file cannot break the SVG or the PDF', () => {
  const s = sheet({ title: '<b>&"x" (1)\\', fileName: 'a<b>.gcode' });
  const svg = Out.toSVG(s);
  assert.ok(svg.includes('&lt;b&gt;&amp;&quot;x&quot;') && !svg.includes('<b>'));
  assert.ok(Out.content(s).includes('\\(1\\)\\\\'));
});

test('APP-1 the built page is one file that loads nothing from the network', () => {
  const html = build();
  assert.ok(html.startsWith('<!DOCTYPE html>'));
  for (const bad of [/<script[^>]+src=/, /<link\b/, /@import/, /\bfetch\(/, /XMLHttpRequest/, /<img\b/]) assert.ok(!bad.test(html), String(bad));
  assert.ok(!html.includes('/*SCRIPTS*/') && !html.includes('/*EXAMPLE*/'));
});

test('APP-3 the title is taken from the file name without the slicer tail', () => {
  assert.equal(App.titleFrom('IR_Harness_0.1mm_PLA_MINI_36m.gcode'), 'IR Harness');
  assert.equal(App.titleFrom('bracket.gcode'), 'bracket');
});

test('APP-7 the defaults are Close-up with every switch on', () => {
  const spec = fs.readFileSync(new URL('../SPEC.md', import.meta.url), 'utf8');
  const block = spec.split('## Details and their switches')[1].match(/```json\n([\s\S]*?)\n```/)[1];
  const keys = Object.keys(JSON.parse(block));
  const d = App.defaults();
  assert.equal(d.view, 'close');
  assert.deepEqual(Object.keys(d.show).sort(), keys.sort());
  assert.ok(Object.values(d.show).every(v => v === true));
  assert.notEqual(App.defaults().show, d.show);
});
