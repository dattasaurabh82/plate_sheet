// READ and SHAPE requirements of SPEC.md. Test names start with the requirement id.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as Parse from '../src/parse.js';
import * as App from '../src/app.js';
import * as Meta from '../src/meta.js';
import { make } from '../fixtures/make.js';

const demo = App.load(fs.readFileSync(new URL('../fixtures/demo.gcode', import.meta.url), 'utf8'));
const cura = App.load(make('cura'));
const plain = App.load(make('plain'));
const rowNames = job => Meta.rows(job.meta, { fileName: 'x.gcode', scale: '1:1' }).flatMap(g => g.rows.map(r => r[0]));

test('READ-1 moves with absolute and relative extrusion and arcs become chains', () => {
  const abs = Parse.parse('M82\nG1 Z0.2\nG1 X0 Y0\nG1 X10 Y0 E1\nG1 X10 Y10 E2\nG1 X0 Y10 E3\nG1 X0 Y0 E4\n');
  assert.equal(abs.chains.length, 1);
  assert.equal(abs.chains[0].pts.length, 10);
  const rel = Parse.parse('M83\nG1 Z0.2\nG1 X0 Y0\nG1 X10 Y0 E1\nG1 X10 Y10 E1\n');
  assert.equal(rel.chains[0].pts.length, 6);
  const arc = Parse.parse('M83\nG1 Z0.2\nG1 X10 Y0\nG3 X-10 Y0 I-10 J0 E3\n');   // half circle, radius 10
  const p = arc.chains[0].pts;
  assert.ok(p.length > 20, 'the arc is cut into short lines');
  for (let i = 0; i < p.length; i += 2) assert.ok(Math.abs(Math.hypot(p[i], p[i + 1]) - 10) < 0.02);
});

test('READ-2 feature labels of the common slicers map to one set', () => {
  for (const [name, kind] of [['External perimeter', 'ext'], ['WALL-OUTER', 'ext'], ['Outer wall', 'ext'], ['outer perimeter', 'ext'],
    ['Perimeter', 'inner'], ['WALL-INNER', 'inner'], ['Inner wall', 'inner'], ['Overhang perimeter', 'over'], ['Skirt/Brim', 'skirt'],
    ['SKIRT', 'skirt'], ['Brim', 'skirt'], ['Support material', 'support'], ['SUPPORT-INTERFACE', 'support'], ['Wipe tower', 'tower'],
    ['Solid infill', 'fill'], ['FILL', 'fill'], ['Custom', 'custom']]) assert.equal(Parse.kindOf(name), kind, name);
});

test('READ-3 a fact is read from the file or left out', () => {
  assert.equal(demo.meta.printer, 'Demo printer 200');
  assert.deepEqual(demo.meta.bed, [0, 0, 200, 0, 200, 200, 0, 200]);
  assert.equal(demo.meta.time, '42m 10s');
  assert.equal(cura.meta.slicer, 'Cura 5.6.0');
  assert.equal(cura.meta.bed, undefined);
  assert.equal(plain.meta.printer, undefined);
  assert.equal(plain.meta.time, undefined);
  for (const missing of ['Printer', 'Max height', 'Print time', 'Slicer', 'Infill']) assert.ok(!rowNames(plain).includes(missing), missing);
  assert.ok(rowNames(plain).includes('Layers'), 'facts of the toolpaths stay');
});

test('READ-4 temperatures come from slicer keys, else from the heating commands', () => {
  assert.deepEqual([demo.meta.tNozzleFirst, demo.meta.tNozzle, demo.meta.tBedFirst], [210, 205, 60]);
  assert.deepEqual([cura.meta.tNozzleFirst, cura.meta.tNozzle, cura.meta.tBedFirst], [210, 205, 60]);
});

test('READ-5 binary gcode is recognised', () => {
  assert.equal(App.isBinaryGcode(new Uint8Array([71, 67, 68, 69])), true);
  assert.equal(App.isBinaryGcode(new TextEncoder().encode('; generated')), false);
});

test('SHAPE-1 the outer walls give the outline of a layer, holes included', () => {
  const base = demo.model.slabs[0].contours;
  assert.deepEqual(base.map(c => c.holes.length).sort(), [1, 2]);   // knob ring, bracket base
});

test('SHAPE-2 equal layers merge into one slab', () => {
  assert.equal(demo.model.layers, 50);
  assert.equal(demo.model.slabs[0].layers, 10);                      // the 3 mm base at 0.3 mm layers
  assert.ok(demo.model.slabs.length < demo.model.layers);
});

test('SHAPE-3 parts come from object labels, else from what touches what', () => {
  for (const job of [demo, cura, plain]) assert.equal(job.model.parts.length, 2);
  const size = p => [p.bb[2] - p.bb[0] + 0.45, p.bb[3] - p.bb[1] + 0.45, p.z1].map(v => +v.toFixed(2));
  assert.deepEqual(demo.model.parts.map(size), [[40, 24, 15], [16, 16, 6]]);
});

test('SHAPE-4 brim and skirt are told apart', () => {
  assert.equal(demo.model.brim.length, 2);     // one outline per part
  assert.equal(demo.model.skirt.length, 1);
});

test('SHAPE-5 without wall labels only outer shells are drawn and the skirt is set aside', () => {
  assert.equal(plain.model.typed, false);
  assert.ok(plain.model.slabs.every(s => s.contours.every(c => c.holes.length === 0)));
  assert.equal(plain.model.skirt.length, 1);
  assert.equal(plain.model.slabs[0].contours.length, 2);
});
