/* plate-sheet: the A4 landscape sheet
 * Builds a flat list of drawing primitives in paper millimetres.
 * The same list is turned into the on-screen SVG and into the PDF.
 */
import * as G from './geom.js';
import * as R from './render.js';
import * as Meta from './meta.js';

// Helvetica advance widths (1/1000 em), characters 32 to 126
var HW = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
var PT = 25.4 / 72;
export function textW(s, size) { // mm
  var w = 0;
  for (var i = 0; i < s.length; i++) { var c = s.charCodeAt(i); w += (c >= 32 && c <= 126) ? HW[c - 32] : (c === 176 ? 400 : 584); }
  return w / 1000 * size * PT;
}
function wrap(s, size, maxW) {
  var out = [], line = '';
  // break after spaces and after _ - . , so file names wrap too
  var parts = s.match(/[^\s_\-.,]*[\s_\-.,]*/g).filter(function (p) { return p.length; });
  parts.forEach(function (p) {
    while (textW(p.replace(/\s+$/, ''), size) > maxW && p.length > 1) { // one piece longer than the line
      var k = p.length - 1;
      while (k > 1 && textW(line + p.slice(0, k), size) > maxW) k--;
      out.push((line + p.slice(0, k)).trim()); line = ''; p = p.slice(k);
    }
    if (line && textW((line + p).replace(/\s+$/, ''), size) > maxW) { out.push(line.trim()); line = p; }
    else line += p;
  });
  if (line.trim()) out.push(line.trim());
  return out;
}

var SCALES = [[10, 1], [5, 1], [4, 1], [3, 1], [2.5, 1], [2, 1], [1.5, 1], [1, 1], [1, 1.5], [1, 2], [1, 2.5], [1, 3], [1, 4], [1, 5], [1, 6], [1, 8], [1, 10], [1, 15], [1, 20], [1, 50]];

var PAGE = { w: 297, h: 210, m: 8, col: 56 };

export function build(parsed, model, M, o) {
  o = o || {};
  var P = [], TAG = '';
  var show = o.show || {};
  function on(k) { return show[k] !== false; }          // every detail is on unless switched off
  function push(p) { p.tag = TAG; P.push(p); }           // each primitive carries the name of its detail
  var sideOn = Meta.GROUP_KEYS.some(on);
  var fx0 = PAGE.m, fy0 = PAGE.m, fx1 = PAGE.w - PAGE.m, fy1 = PAGE.h - PAGE.m;
  var colX = sideOn ? fx1 - PAGE.col : fx1;
  var bed = M.bed || null;

  // ---- what part of the bed is shown ----
  // 'close' (default): a patch of the bed around the parts. 'bed': the whole bed.
  var close = o.view !== 'bed';
  var step = 10, bedBB = null, patch = null, flat = null, extra = null;
  var wb = model.bbox.slice();
  if (on('brim')) model.brim.concat(model.skirt).forEach(function (l) {
    wb[0] = Math.min(wb[0], l.bb[0]); wb[1] = Math.min(wb[1], l.bb[1]); wb[2] = Math.max(wb[2], l.bb[2]); wb[3] = Math.max(wb[3], l.bb[3]);
  });
  if (bed) {
    bedBB = G.bboxOf(bed);
    var big = Math.max(bedBB[2] - bedBB[0], bedBB[3] - bedBB[1]);
    step = big > 600 ? 50 : big > 320 ? 20 : 10;
    if (close && isFinite(wb[0])) {
      patch = [Math.max(bedBB[0], Math.floor((wb[0] - step * 0.6) / step) * step), Math.max(bedBB[1], Math.floor((wb[1] - step * 0.6) / step) * step),
               Math.min(bedBB[2], Math.ceil((wb[2] + step * 0.6) / step) * step), Math.min(bedBB[3], Math.ceil((wb[3] + step * 0.6) / step) * step)];
      extra = [patch[0], patch[1], patch[2], patch[1], patch[2], patch[3], patch[0], patch[3]];
    } else extra = bed;
    flat = { bed: on('bed') ? R.polyEdges(bed, patch) : [], grid: on('grid') ? R.gridLines(bed, step, patch) : [] };
  }
  var ref = patch || bedBB;   // the rectangle the bed notes hang on

  // ---- scale: the largest common drawing scale that fits ----
  var ext = R.extent(model, extra).all;
  if (!isFinite(ext[0])) ext = [0, 0, 1, 1];
  var pad = !bed ? 16 : close ? 17 : 6;
  var availW = colX - fx0 - 2 * pad, availH = fy1 - fy0 - 2 * pad - (bed && !close ? 10 : 6);
  var S = 0.02, label = '1:50';
  for (var i = 0; i < SCALES.length; i++) {
    var s = SCALES[i][0] / SCALES[i][1];
    if ((ext[2] - ext[0]) * s <= availW && (ext[3] - ext[1]) * s <= availH) { S = s; label = SCALES[i][0] + ':' + SCALES[i][1]; break; }
  }
  var cx = (fx0 + colX) / 2, cy = (fy0 + fy1) / 2 + 3;
  var tx = cx - (ext[0] + ext[2]) / 2 * S, ty = cy - (ext[1] + ext[3]) / 2 * S;
  function pp(x, y, z) { return [tx + R.vx(x, y) * S, ty + R.vy(x, y, z || 0) * S]; }

  // ---- the plate view ----
  var cext = R.extent(model, null).all, ps = 0.035 / S;
  if (isFinite(cext[0])) ps = Math.max(ps, Math.sqrt(((cext[2] - cext[0]) * (cext[3] - cext[1])) / 9e6));
  // the view is the slow part: keep it while only the title changes
  var key = [close, on('bed'), on('grid'), on('brim'), S, ps].join('|'), V;
  if (o.cache && o.cache.key === key) V = o.cache.V;
  else { V = R.draw(model, flat, ps, { brim: on('brim') }); if (o.cache) { o.cache.key = key; o.cache.V = V; } }
  function toPaper(a) { var r = new Array(a.length); for (var k = 0; k < a.length; k += 2) { r[k] = tx + a[k] * S; r[k + 1] = ty + a[k + 1] * S; } return r; }

  var lw = S >= 1 ? 1.25 : 1;   // a touch heavier when the parts are drawn large
  TAG = 'grid'; if (V.grid.length) push({ k: 'segs', a: toPaper(V.grid), w: 0.08, g: 0.62 });
  TAG = 'bed'; if (V.bed.length) push({ k: 'segs', a: toPaper(V.bed), w: 0.25, g: 0 });
  TAG = 'skirt'; if (V.skirt.length) push({ k: 'segs', a: toPaper(V.skirt), w: 0.1, g: 0, dash: [0.7, 0.5] });
  TAG = 'brim'; if (V.brim.length) push({ k: 'segs', a: toPaper(V.brim), w: 0.1, g: 0 });
  TAG = 'edge'; if (V.edge.length) push({ k: 'segs', a: toPaper(V.edge), w: 0.15 * lw, g: 0 });
  // support boxes: dashed and in the one accent colour, drawn through the parts. They hide nothing and nothing hides them.
  TAG = 'support';
  var SUP = { w: 0.13, g: 0, c: [0.16, 0.42, 0.86], dash: [0.55, 0.35] }, supDrawn = false;
  if (on('supports')) (model.supports || []).forEach(function (b) {
    var l = b.pts, n = l.length / 2, i;
    function ring(z) { var a = []; for (var k = 0; k <= n; k++) { var q = pp(l[2 * (k % n)], l[2 * (k % n) + 1], z); a.push(q[0], q[1]); } return a; }
    push({ k: 'poly', a: ring(b.z1), w: SUP.w, g: SUP.g, c: SUP.c, dash: SUP.dash });
    if (b.z1 - b.z0 > 0.6) {
      push({ k: 'poly', a: ring(b.z0), w: SUP.w, g: SUP.g, c: SUP.c, dash: SUP.dash });
      // the two side lines: where the box is widest as seen in the view
      var lo = 0, hi = 0;
      for (i = 1; i < n; i++) {
        if (R.vx(l[2 * i], l[2 * i + 1]) < R.vx(l[2 * lo], l[2 * lo + 1])) lo = i;
        if (R.vx(l[2 * i], l[2 * i + 1]) > R.vx(l[2 * hi], l[2 * hi + 1])) hi = i;
      }
      var a0 = pp(l[2 * lo], l[2 * lo + 1], b.z0), a1 = pp(l[2 * lo], l[2 * lo + 1], b.z1), b0 = pp(l[2 * hi], l[2 * hi + 1], b.z0), b1 = pp(l[2 * hi], l[2 * hi + 1], b.z1);
      push({ k: 'segs', a: [a0[0], a0[1], a1[0], a1[1], b0[0], b0[1], b1[0], b1[1]], w: SUP.w, g: SUP.g, c: SUP.c, dash: SUP.dash });
    }
    supDrawn = true;
  });
  TAG = 'outline'; V.outline.forEach(function (pl) { push({ k: 'poly', a: toPaper(pl), w: 0.34 * lw, g: 0 }); });

  var DIM = { w: 0.1, g: 0 }, TS = 5.5;
  function line(a, b, st) { push({ k: 'segs', a: [a[0], a[1], b[0], b[1]], w: (st || DIM).w, g: (st || DIM).g }); }
  function text(x, y, s, opt) {
    opt = opt || {};
    var t = { k: 'text', x: x, y: y, s: s, size: opt.size || TS, bold: !!opt.bold, g: opt.g || 0, anchor: opt.anchor || 'start', bg: !!opt.bg, w: textW(s, opt.size || TS) };
    if (opt.c) t.c = opt.c;
    push(t);
  }
  function unit(a, b) { var dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l]; }

  // ---- dimensions: planned first, so the clearest of several places can be chosen ----
  var placed = [];   // label boxes already on the sheet
  function busy(x, y) { return V.covered((x - tx) / S, (y - ty) / S); }
  function boxScore(bx) {
    var n = 0, pts = [[bx[0], bx[1]], [bx[2], bx[1]], [bx[0], bx[3]], [bx[2], bx[3]], [(bx[0] + bx[2]) / 2, (bx[1] + bx[3]) / 2]];
    pts.forEach(function (q) { if (busy(q[0], q[1])) n += 2; });
    placed.forEach(function (q) { if (bx[0] < q[2] && bx[2] > q[0] && bx[1] < q[3] && bx[3] > q[1]) n += 6; });
    return n;
  }
  function lineScore(a, b) { var n = 0; for (var k = 0; k <= 6; k++) if (busy(a[0] + (b[0] - a[0]) * k / 6, a[1] + (b[1] - a[1]) * k / 6)) n++; return n; }
  // a dimension along one bed axis at height z
  //   axis 'x': from (a,c) to (b,c), pushed to the side by off (world mm, sign gives the side)
  function planFlat(axis, a, b, c, off, z, txt) {
    var sg = off < 0 ? -1 : 1, over = 0.9 / S * sg, near = sg * 0.6 / S;
    var p0, p1, e0a, e0b, e1a, e1b;
    if (axis === 'x') {
      p0 = pp(a, c + off, z); p1 = pp(b, c + off, z);
      e0a = pp(a, c + near, z); e0b = pp(a, c + off + over, z); e1a = pp(b, c + near, z); e1b = pp(b, c + off + over, z);
    } else {
      p0 = pp(c + off, a, z); p1 = pp(c + off, b, z);
      e0a = pp(c + near, a, z); e0b = pp(c + off + over, a, z); e1a = pp(c + near, b, z); e1b = pp(c + off + over, b, z);
    }
    // the label sits beside the line, clear of it whatever the line's angle
    var d = unit(p0, p1), nx = -d[1], ny = d[0], out = unit(e0a, e0b);
    if (nx * out[0] + ny * out[1] < 0) { nx = -nx; ny = -ny; }
    var hw = textW(txt, TS) / 2 + 0.5, hh = TS * PT * 0.6;
    var reach = 0.9 + Math.abs(nx) * hw + Math.abs(ny) * hh;
    var mx = (p0[0] + p1[0]) / 2 + nx * reach, my = (p0[1] + p1[1]) / 2 + ny * reach;
    var box = [mx - hw, my - hh, mx + hw, my + hh];
    return { lines: [[p0, p1], [e0a, e0b], [e1a, e1b]], tx: mx, ty: my + TS * PT * 0.35, anchor: 'middle', txt: txt, box: box,
             score: boxScore(box) + lineScore(p0, p1) };
  }
  // a height, upright beside a corner; side +1 puts it to the right, -1 to the left
  function planUp(x, y, h, side, txt) {
    var z0 = pp(x, y, 0), z1 = pp(x, y, h), dx = 2.6 * side, w = textW(txt, TS);
    var a = [z0[0] + dx, z0[1]], b = [z1[0] + dx, z1[1]];
    var txx = z0[0] + dx + 1.5 * side, tyy = (z0[1] + z1[1]) / 2;
    var box = side > 0 ? [txx - 0.3, tyy - 1.3, txx + w + 0.3, tyy + 1.3] : [txx - w - 0.3, tyy - 1.3, txx + 0.3, tyy + 1.3];
    return { lines: [[a, b], [[z0[0] + 0.5 * side, z0[1]], [z0[0] + dx + 0.8 * side, z0[1]]], [[z1[0] + 0.5 * side, z1[1]], [z1[0] + dx + 0.8 * side, z1[1]]]],
             tx: txx, ty: tyy + TS * PT * 0.35, anchor: side > 0 ? 'start' : 'end', txt: txt, box: box, score: boxScore(box) + lineScore(a, b) };
  }
  function commit(pl) {
    pl.lines.forEach(function (l) { line(l[0], l[1]); });
    text(pl.tx, pl.ty, pl.txt, { anchor: pl.anchor, bg: true });
    placed.push(pl.box);
  }
  function best() { var b0 = arguments[0]; for (var k = 1; k < arguments.length; k++) if (arguments[k].score < b0.score) b0 = arguments[k]; return b0; }

  // ---- bed notes, only when the file states the bed ----
  if (bed && on('bedNotes')) {
    TAG = 'bednote';
    var offB = 4.5 / S;
    if (!close) {
      commit(planFlat('x', bedBB[0], bedBB[2], bedBB[1], -offB, 0, Meta.trimNum(bedBB[2] - bedBB[0], 1) + ' mm'));
      commit(planFlat('y', bedBB[1], bedBB[3], bedBB[0], -offB, 0, Meta.trimNum(bedBB[3] - bedBB[1], 1) + ' mm'));
      if (Math.abs(bedBB[0]) < 1e-6 && Math.abs(bedBB[1]) < 1e-6) {
        var og = pp(0, 0);
        text(og[0], og[1] + 4.2, '0, 0', { anchor: 'middle', size: 5 });
      }
    } else {
      // where the patch sits on the bed, in bed coordinates
      var c1 = pp(ref[0], ref[1]), c2 = pp(ref[2], ref[1]), c4 = pp(ref[0], ref[3]);
      text(c1[0] + 1.6, c1[1] + 3.2, 'x ' + Meta.trimNum(ref[0], 1), { size: 5 });
      text(c2[0] + 1.6, c2[1] + 3.2, 'x ' + Meta.trimNum(ref[2], 1), { size: 5 });
      text(c1[0] - 1.6, c1[1] + 3.2, 'y ' + Meta.trimNum(ref[1], 1), { size: 5, anchor: 'end' });
      text(c4[0] - 1.6, c4[1] + 3.2, 'y ' + Meta.trimNum(ref[3], 1), { size: 5, anchor: 'end' });
    }
  }
  if (bed && on('front')) {
    // front marker: an arrow lying on the bed plane, pointing at the front edge
    TAG = 'front';
    var ax = (ref[0] + ref[2]) / 2 + (ref[2] - ref[0]) * (close ? 0.1 : 0.27), ay = ref[1] - (close ? 11 : 13) / S, u = 1 / S;
    var arrow = [[0, 6.5], [3.2, 3.2], [1.3, 3.2], [1.3, 0], [-1.3, 0], [-1.3, 3.2], [-3.2, 3.2]];
    var ap = [];
    arrow.forEach(function (q) { var w = pp(ax + q[0] * u, ay + q[1] * u); ap.push(w[0], w[1]); });
    ap.push(ap[0], ap[1]);
    push({ k: 'poly', a: ap, w: 0.18, g: 0 });
    var at = pp(ax, ay);
    text(at[0] + 2.2, at[1] + 4.4, 'front', { size: 6.5 });
  }

  // ---- part sizes ----
  if (on('dims') && model.parts.length) {
    TAG = 'dim';
    var half = (M.extW || 0) / 2;       // toolpath centre to the real surface
    var off = 3.4 / S;
    model.parts.forEach(function (p) {
      var q = [p.bb[0] - half, p.bb[1] - half, p.bb[2] + half, p.bb[3] + half], h = p.z1;
      var wx = Meta.trimNum(q[2] - q[0], 1), wy = Meta.trimNum(q[3] - q[1], 1), wz = Meta.trimNum(h, 2);
      // in front on the bed, or behind at the top of the part, near or a step further out: whichever is clearest
      var far = off * 2.5;
      function pick(axis, a, b, lo, hi, txt) {
        var c = [planFlat(axis, a, b, lo, -off, 0, txt), planFlat(axis, a, b, hi, off, h, txt), planFlat(axis, a, b, lo, -far, 0, txt), planFlat(axis, a, b, hi, far, h, txt)];
        c[1].score += 0.5; c[2].score += 0.75; c[3].score += 1;
        return best.apply(null, c);
      }
      commit(pick('x', q[0], q[2], q[1], q[3], wx));
      commit(pick('y', q[1], q[3], q[0], q[2], wy));
      commit(best(planUp(q[2], q[1], h, 1, wz), planUp(q[0], q[3], h, -1, wz)));
    });
  }

  // ---- frame, title, file tab ----
  var FR = { w: 0.2, g: 0 };
  TAG = 'frame';
  push({ k: 'poly', a: [fx0, fy0, fx1, fy0, fx1, fy1, fx0, fy1, fx0, fy0], w: FR.w, g: 0 });
  if (sideOn) line([colX, fy0], [colX, fy1], FR);
  var title = (o.title || '').trim();
  TAG = 'title';
  if (title && on('title')) wrap(title, 15, 80).slice(0, 3).forEach(function (ln, k) { text(fx0 + 6, fy0 + 11 + k * 6.2, ln, { size: 15 }); });
  TAG = 'tab';
  if (o.fileName && on('fileTab')) {
    var fn = o.fileName, fw = Math.min(textW(fn, 6) + 5, colX - fx0 - 95);
    while (textW(fn, 6) + 5 > fw + 0.01 && fn.length > 8) fn = fn.slice(0, -2);
    if (fn !== o.fileName) fn = fn.slice(0, -1) + '...';
    push({ k: 'poly', a: [colX - fw, fy0, colX - fw, fy0 + 6, colX, fy0 + 6], w: FR.w, g: 0 });
    text(colX - fw + 2.5, fy0 + 4.1, fn, { size: 6 });
  }

  // ---- side block ----
  TAG = 'side';
  var groups = sideOn ? Meta.rows(M, { fileName: o.fileName, scale: label, supportsDrawn: supDrawn }).filter(function (gr) { return on(gr.key); }) : [];
  var x = colX + 4, vxp = colX + 21, y = fy0 + 8, lh = 3.5, vs = 6.2, valW = fx1 - 3 - vxp;
  groups.forEach(function (gr, gi) {
    if (gi) { y += 1.6; line([colX, y - 0.2], [fx1, y - 0.2], { w: 0.1, g: 0 }); y += 5.2; }
    text(x, y, gr.title, { size: 6.2, bold: true });
    y += lh + 0.9;
    gr.rows.forEach(function (r) {
      var acc = r[2] === 'accent' ? SUP.c : null;   // the Supports row is the key to the blue boxes
      text(x, y, r[0], { size: vs, g: 0.42, c: acc });
      wrap(String(r[1]), vs, valW).forEach(function (ln, k) { if (k) y += lh - 0.5; text(vxp, y, ln, { size: vs, c: acc }); });
      y += lh;
    });
  });

  return { prims: P, scale: label, w: PAGE.w, h: PAGE.h };
}
