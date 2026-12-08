/* plate-sheet: one call from gcode text to a finished sheet */
import * as Parse from './parse.js';
import * as G from './geom.js';
import * as Meta from './meta.js';
import * as Sheet from './sheet.js';

// a readable title from the file name: drop the extension and the slicer's settings tail
export function titleFrom(name) {
  var s = name.replace(/\.(gcode|gco|g|bgcode)$/i, '');
  s = s.replace(/[_ ]\d+(\.\d+)?n?_\d+(\.\d+)?mm_.*$/i, '').replace(/[_ ]\d+(\.\d+)?mm_.*$/i, '');
  s = s.replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim();
  return s || name;
}
// binary gcode (.bgcode) starts with the letters GCDE; it has to be exported as text from the slicer
export function isBinaryGcode(bytes) {
  return bytes.length >= 4 && bytes[0] === 71 && bytes[1] === 67 && bytes[2] === 68 && bytes[3] === 69;
}
export function load(text) {
  var parsed = Parse.parse(text);
  var model = G.build(parsed);
  var meta = Meta.read(parsed, model);
  return { parsed: parsed, model: model, meta: meta };
}
export function sheet(job, opts) { return Sheet.build(job.parsed, job.model, job.meta, opts); }
// the built-in example: a finished job without the gcode text
export function pack(job) { return { model: G.pack(job.model), meta: job.meta }; }
export function unpack(o) { return { parsed: null, model: G.unpack(o.model), meta: o.meta }; }
// the starting options: Close-up, every detail on. The page uses this for start and for Reset.
export function defaults() {
  var show = {};
  ['bed', 'grid', 'bedNotes', 'front', 'brim', 'supports', 'dims', 'title', 'fileTab', 'print', 'settings', 'temperatures', 'parts', 'file', 'sheet']
    .forEach(function (k) { show[k] = true; });
  return { view: 'close', show: show };
}
