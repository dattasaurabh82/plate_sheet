/* plate-sheet: isometric line view with hidden lines removed
 * View space is in mm at 1:1 along the three axes (isometric drawing), y pointing down.
 * The camera sits at the front left, above the bed.
 */
import * as G from './geom.js';

export var K = Math.sqrt(1.5);
var RX = Math.SQRT1_2 * K, RY = -Math.SQRT1_2 * K;              // screen right
var UX = K / Math.sqrt(6), UY = K / Math.sqrt(6), UZ = 2 * K / Math.sqrt(6); // screen up
var CX = -1 / Math.sqrt(3), CY = -1 / Math.sqrt(3), CZ = 1 / Math.sqrt(3);   // towards the camera

export function vx(x, y) { return x * RX + y * RY; }
export function vy(x, y, z) { return -(x * UX + y * UY + z * UZ); }
function vw(x, y, z) { return x * CX + y * CY + z * CZ; }

// view-space bounds of the model plus any extra points on the bed [x,y,...]
export function extent(model, extra) {
  var b = [Infinity, Infinity, -Infinity, -Infinity];
  function add(x, y, z) {
    var a = vx(x, y), c = vy(x, y, z);
    if (a < b[0]) b[0] = a; if (a > b[2]) b[2] = a; if (c < b[1]) b[1] = c; if (c > b[3]) b[3] = c;
  }
  function addLoops(loops, z0, z1) {
    for (var i = 0; i < loops.length; i++) for (var j = 0; j < loops[i].pts.length; j += 2) {
      add(loops[i].pts[j], loops[i].pts[j + 1], z0); add(loops[i].pts[j], loops[i].pts[j + 1], z1);
    }
  }
  model.slabs.forEach(function (s) { addLoops(s.contours, s.z0, s.z1); });
  addLoops(model.brim, 0, 0); addLoops(model.skirt, 0, 0);
  (model.supports || []).forEach(function (b) { addLoops([b], b.z0, b.z1); });
  if (extra) for (var i = 0; i < extra.length; i += 2) add(extra[i], extra[i + 1], 0);
  return { all: b };
}

// flat: { bed: [[x0,y0,x1,y1],...], grid: [...] } lines lying on the bed
export function draw(model, flat, ps, opts) {
  opts = opts || {};
  var ext = extent(model, null).all;
  var pad = 4;
  var ox = ext[0] - pad * ps, oy = ext[1] - pad * ps;
  var W = Math.max(1, Math.ceil((ext[2] - ext[0]) / ps) + 2 * pad), H = Math.max(1, Math.ceil((ext[3] - ext[1]) / ps) + 2 * pad);
  var depth = new Float32Array(W * H).fill(-1e9);
  var tag = new Uint16Array(W * H);
  var BRIM = 65535;

  function PX(x, y) { return (vx(x, y) - ox) / ps; }
  function PY(x, y, z) { return (vy(x, y, z) - oy) / ps; }

  // ---- scanline fill with a depth plane w = A*px + B*py + C ----
  function fillPoly(loops, A, B, C, tg) {
    var edges = [], rowMin = H, rowMax = -1;
    for (var l = 0; l < loops.length; l++) {
      var p = loops[l], n = p.length;
      for (var i = 0, j = n - 2; i < n; j = i, i += 2) {
        var xa = p[j], ya = p[j + 1], xb = p[i], yb = p[i + 1];
        if (ya === yb) continue;
        if (ya > yb) { var t = xa; xa = xb; xb = t; t = ya; ya = yb; yb = t; }
        var r0 = Math.max(0, Math.ceil(ya - 0.5)), r1 = Math.min(H - 1, Math.ceil(yb - 0.5) - 1);
        if (r1 < r0) continue;
        var sl = (xb - xa) / (yb - ya);
        edges.push({ r0: r0, r1: r1, x: xa + (r0 + 0.5 - ya) * sl, sl: sl });
        if (r0 < rowMin) rowMin = r0; if (r1 > rowMax) rowMax = r1;
      }
    }
    if (rowMax < rowMin) return;
    edges.sort(function (a, b) { return a.r0 - b.r0; });
    var active = [], ei = 0, xs = [];
    for (var row = rowMin; row <= rowMax; row++) {
      while (ei < edges.length && edges[ei].r0 === row) active.push(edges[ei++]);
      xs.length = 0;
      for (var a = active.length - 1; a >= 0; a--) {
        var e = active[a];
        if (e.r1 < row) { active[a] = active[active.length - 1]; active.pop(); continue; }
        xs.push(e.x); e.x += e.sl;
      }
      xs.sort(function (m, q) { return m - q; });
      var base = row * W, wy = B * (row + 0.5) + C;
      for (var k = 0; k + 1 < xs.length; k += 2) {
        var c0 = Math.max(0, Math.ceil(xs[k] - 0.5)), c1 = Math.min(W - 1, Math.ceil(xs[k + 1] - 0.5) - 1);
        for (var col = c0; col <= c1; col++) {
          var w = A * (col + 0.5) + wy;
          if (w > depth[base + col]) { depth[base + col] = w; tag[base + col] = tg; }
        }
      }
    }
  }
  function planeFrom(p0, p1, p2) { // three points [px,py,w]
    var d = (p1[0] - p0[0]) * (p2[1] - p0[1]) - (p2[0] - p0[0]) * (p1[1] - p0[1]);
    if (Math.abs(d) < 1e-9) return null;
    var A = ((p1[2] - p0[2]) * (p2[1] - p0[1]) - (p2[2] - p0[2]) * (p1[1] - p0[1])) / d;
    var B = ((p2[2] - p0[2]) * (p1[0] - p0[0]) - (p1[2] - p0[2]) * (p2[0] - p0[0])) / d;
    return [A, B, p0[2] - A * p0[0] - B * p0[1]];
  }
  function loopPx(pts, z) {
    var r = new Float64Array(pts.length);
    for (var i = 0; i < pts.length; i += 2) { r[i] = PX(pts[i], pts[i + 1]); r[i + 1] = PY(pts[i], pts[i + 1], z); }
    return r;
  }
  function fillFlat(contour, z, tg) {
    var loops = [loopPx(contour.pts, z)];
    if (contour.holes) for (var h = 0; h < contour.holes.length; h++) loops.push(loopPx(contour.holes[h].pts, z));
    // w = z*sqrt3 + vy*sqrt2/K, with vy = oy + py*ps
    var B = Math.SQRT2 / K * ps, C = z * Math.sqrt(3) + Math.SQRT2 / K * oy;
    fillPoly(loops, 0, B, C, tg);
  }
  function fillWalls(pts, z0, z1, tg) {
    var n = pts.length;
    for (var i = 0, j = n - 2; i < n; j = i, i += 2) {
      var ax = pts[j], ay = pts[j + 1], bx = pts[i], by = pts[i + 1];
      var nx = by - ay, ny = -(bx - ax);            // outward of the material
      if (nx * CX + ny * CY <= 1e-9) continue;       // faces away
      var q = new Float64Array([PX(ax, ay), PY(ax, ay, z0), PX(bx, by), PY(bx, by, z0), PX(bx, by), PY(bx, by, z1), PX(ax, ay), PY(ax, ay, z1)]);
      var pl = planeFrom([q[0], q[1], vw(ax, ay, z0)], [q[2], q[3], vw(bx, by, z0)], [q[6], q[7], vw(ax, ay, z1)]);
      if (pl) fillPoly([q], pl[0], pl[1], pl[2], tg);
    }
  }

  // brim: a flat face on the bed, only to keep bed lines out of it
  if (opts.brim !== false) model.brim.forEach(function (b) { fillFlat({ pts: b.pts }, 0, BRIM); });
  model.slabs.forEach(function (s) {
    s.contours.forEach(function (c) {
      var tg = c.part ? c.part.id : 1;
      fillFlat(c, s.z1, tg);
      fillWalls(c.pts, s.z0, s.z1, tg);
      c.holes.forEach(function (h) { fillWalls(h.pts, s.z0, s.z1, tg); });
    });
  });

  // ---- candidate edges in 3D ----
  var segs = []; // ax,ay,az,bx,by,bz
  function seg(ax, ay, az, bx, by, bz) { segs.push(ax, ay, az, bx, by, bz); }

  function rim(slab, other, z) {
    var thin = other && (slab.layers <= 2 || other.layers <= 2);
    var hThin = 0;
    if (thin) hThin = Math.min(slab.layers <= 2 ? (slab.z1 - slab.z0) / slab.layers : 9, other.layers <= 2 ? (other.z1 - other.z0) / other.layers : 9);
    var slopeTol = thin ? Math.max(0.3, 2.5 * hThin) : 0.05;
    var ux = 0, uy = 0; // direction of the edge being tested
    function drawn(x, y) {
      var d = G.distToIndex(other.index, x, y, slopeTol + 0.2);
      if (d < 0.05) return false;          // flush with the other layer
      if (d >= slopeTol) return true;      // a real step
      // a small shift: part of a slope when it runs along the other outline, a jog when it runs across it
      var h = G.hit, hx = h.bx - h.ax, hy = h.by - h.ay, hl = Math.hypot(hx, hy);
      return hl > 1e-9 && Math.abs(ux * hx + uy * hy) / hl < 0.7;
    }
    for (var l = 0; l < slab.loops.length; l++) {
      var p = slab.loops[l].pts, n = p.length;
      for (var i = 0, j = n - 2; i < n; j = i, i += 2) {
        var ax = p[j], ay = p[j + 1], bx = p[i], by = p[i + 1];
        if (!other) { seg(ax, ay, z, bx, by, z); continue; }
        var len = Math.hypot(bx - ax, by - ay), m = Math.max(1, Math.ceil(len / 0.4));
        if (len < 1e-9) continue;
        ux = (bx - ax) / len; uy = (by - ay) / len;
        var cls = new Array(m), k;
        for (k = 0; k < m; k++) { var t = (k + 0.5) / m; cls[k] = drawn(ax + (bx - ax) * t, ay + (by - ay) * t); }
        var start = 0;
        for (k = 1; k <= m; k++) {
          if (k < m && cls[k] === cls[k - 1]) continue;
          var tb = 1;
          if (k < m) { // refine the change between sample k-1 and k
            var lo = (k - 0.5) / m, hi = (k + 0.5) / m;
            for (var it = 0; it < 7; it++) {
              var mid = (lo + hi) / 2;
              if (drawn(ax + (bx - ax) * mid, ay + (by - ay) * mid) === cls[k - 1]) lo = mid; else hi = mid;
            }
            tb = (lo + hi) / 2;
          }
          if (cls[k - 1]) seg(ax + (bx - ax) * start, ay + (by - ay) * start, z, ax + (bx - ax) * tb, ay + (by - ay) * tb, z);
          start = tb;
        }
      }
    }
  }
  var COS_SHARP = Math.cos(38 * Math.PI / 180);
  function verticals(slab) {
    for (var l = 0; l < slab.loops.length; l++) {
      var p = slab.loops[l].pts, n = p.length / 2;
      for (var i = 0; i < n; i++) {
        var a = ((i - 1 + n) % n) * 2, b = i * 2, c = ((i + 1) % n) * 2;
        var e1x = p[b] - p[a], e1y = p[b + 1] - p[a + 1], e2x = p[c] - p[b], e2y = p[c + 1] - p[b + 1];
        var l1 = Math.hypot(e1x, e1y), l2 = Math.hypot(e2x, e2y);
        if (l1 < 1e-9 || l2 < 1e-9) continue;
        var sharp = (e1x * e2x + e1y * e2y) / (l1 * l2) < COS_SHARP;
        var f1 = (e1y * CX - e1x * CY) > 0, f2 = (e2y * CX - e2x * CY) > 0;
        if (sharp || f1 !== f2) seg(p[b], p[b + 1], slab.z0, p[b], p[b + 1], slab.z1);
      }
    }
  }
  for (var si = 0; si < model.slabs.length; si++) {
    var s = model.slabs[si];
    var below = si > 0 && Math.abs(model.slabs[si - 1].z1 - s.z0) < 1e-6 ? model.slabs[si - 1] : null;
    var above = si + 1 < model.slabs.length && Math.abs(model.slabs[si + 1].z0 - s.z1) < 1e-6 ? model.slabs[si + 1] : null;
    rim(s, above, s.z1);
    rim(s, below, s.z0);
    verticals(s);
  }

  // ---- visibility by sampling against the depth image ----
  var bias = 2.5 * ps * Math.SQRT2 / K + 0.02;
  function visibleDepth(px, py, w) {
    var cx = Math.floor(px), cy = Math.floor(py);
    if (cx < 1 || cy < 1 || cx >= W - 1 || cy >= H - 1) return true;
    var mn = Infinity;
    for (var dy = -1; dy <= 1; dy++) { var r = (cy + dy) * W + cx; for (var dx = -1; dx <= 1; dx++) { var v = depth[r + dx]; if (v < mn) mn = v; } }
    return w + bias >= mn;
  }
  function visibleCover(px, py, mode) {
    var cx = Math.floor(px), cy = Math.floor(py);
    if (cx < 0 || cy < 0 || cx >= W || cy >= H) return true;
    var t = tag[cy * W + cx];
    return mode === 1 ? t === 0 : (t === 0 || t === BRIM);
  }
  // mode 0: depth test, 1: hidden under anything, 2: hidden under parts only
  function clip(ax, ay, az, bx, by, bz, mode, out) {
    var x0 = PX(ax, ay), y0 = PY(ax, ay, az), x1 = PX(bx, by), y1 = PY(bx, by, bz);
    var w0 = vw(ax, ay, az), w1 = vw(bx, by, bz);
    var len = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.ceil(len / 0.75));
    var run = -1;
    for (var i = 0; i <= n; i++) {
      var vis = false;
      if (i < n) {
        var t = (i + 0.5) / n, px = x0 + (x1 - x0) * t, py = y0 + (y1 - y0) * t;
        vis = mode === 0 ? visibleDepth(px, py, w0 + (w1 - w0) * t) : visibleCover(px, py, mode);
      }
      if (vis && run < 0) run = i;
      if (!vis && run >= 0) {
        var ta = run / n, tb = i / n;
        out.push(ox + (x0 + (x1 - x0) * ta) * ps, oy + (y0 + (y1 - y0) * ta) * ps, ox + (x0 + (x1 - x0) * tb) * ps, oy + (y0 + (y1 - y0) * tb) * ps);
        run = -1;
      }
    }
  }

  var res = { edge: [], outline: [], bed: [], grid: [], brim: [], skirt: [] };
  // is this spot of the view (view mm) taken by a part?
  res.covered = function (x, y) {
    var cx = Math.floor((x - ox) / ps), cy = Math.floor((y - oy) / ps);
    if (cx < 0 || cy < 0 || cx >= W || cy >= H) return false;
    var t = tag[cy * W + cx];
    return t !== 0 && t !== BRIM;
  };
  for (var q = 0; q < segs.length; q += 6) clip(segs[q], segs[q + 1], segs[q + 2], segs[q + 3], segs[q + 4], segs[q + 5], 0, res.edge);

  function flatLoop(pts, mode, out) {
    for (var i = 0, j = pts.length - 2; i < pts.length; j = i, i += 2) clip(pts[j], pts[j + 1], 0, pts[i], pts[i + 1], 0, mode, out);
  }
  if (opts.brim !== false) {
    model.brim.forEach(function (b) { flatLoop(b.pts, 2, res.brim); });
    model.skirt.forEach(function (b) { flatLoop(b.pts, 2, res.skirt); });
  }
  if (flat) {
    (flat.bed || []).forEach(function (g) { clip(g[0], g[1], 0, g[2], g[3], 0, 1, res.bed); });
    (flat.grid || []).forEach(function (g) { clip(g[0], g[1], 0, g[2], g[3], 0, 1, res.grid); });
  }

  // ---- thick outline: border of every part in the image ----
  res.outline = traceOutlines(tag, W, H, BRIM).map(function (pl) {
    for (var i = 0; i < pl.length; i += 2) { pl[i] = ox + pl[i] * ps; pl[i + 1] = oy + pl[i + 1] * ps; }
    return pl;
  });
  return res;
}

// grid lines at multiples of step, cut to the bed shape and, if given, to a rectangle
export function gridLines(poly, step, rect) {
  var bb = G.bboxOf(poly), out = [];
  function cut(fixed, horizontal) {
    var xs = [];
    for (var i = 0, j = poly.length - 2; i < poly.length; j = i, i += 2) {
      var a0 = horizontal ? poly[j + 1] : poly[j], a1 = horizontal ? poly[i + 1] : poly[i];
      var b0 = horizontal ? poly[j] : poly[j + 1], b1 = horizontal ? poly[i] : poly[i + 1];
      if ((a0 > fixed) !== (a1 > fixed)) xs.push(b0 + (b1 - b0) * (fixed - a0) / (a1 - a0));
    }
    xs.sort(function (m, n) { return m - n; });
    for (var k = 0; k + 1 < xs.length; k += 2) {
      var lo = xs[k], hi = xs[k + 1];
      if (rect) { lo = Math.max(lo, horizontal ? rect[0] : rect[1]); hi = Math.min(hi, horizontal ? rect[2] : rect[3]); }
      if (hi - lo > 1e-6) out.push(horizontal ? [lo, fixed, hi, fixed] : [fixed, lo, fixed, hi]);
    }
  }
  var eps = 1e-6;
  var x0 = bb[0], x1 = bb[2], y0 = bb[1], y1 = bb[3];
  if (rect) { x0 = Math.max(x0, rect[0] - eps * 2); x1 = Math.min(x1, rect[2] + eps * 2); y0 = Math.max(y0, rect[1] - eps * 2); y1 = Math.min(y1, rect[3] + eps * 2); }
  for (var x = Math.ceil((x0 + eps) / step) * step; x < x1 - eps; x += step) cut(x, false);
  for (var y = Math.ceil((y0 + eps) / step) * step; y < y1 - eps; y += step) cut(y, true);
  return out;
}
// the edges of a polygon, optionally cut to a rectangle
export function polyEdges(poly, rect) {
  var out = [];
  for (var i = 0, j = poly.length - 2; i < poly.length; j = i, i += 2) {
    var ax = poly[j], ay = poly[j + 1], bx = poly[i], by = poly[i + 1];
    if (!rect) { out.push([ax, ay, bx, by]); continue; }
    var t0 = 0, t1 = 1, dx = bx - ax, dy = by - ay, ok = true;
    [[-dx, ax - rect[0]], [dx, rect[2] - ax], [-dy, ay - rect[1]], [dy, rect[3] - ay]].forEach(function (pq) {
      if (!ok) return;
      if (Math.abs(pq[0]) < 1e-12) { if (pq[1] < 0) ok = false; return; }
      var r = pq[1] / pq[0];
      if (pq[0] < 0) { if (r > t1) ok = false; else if (r > t0) t0 = r; }
      else { if (r < t0) ok = false; else if (r < t1) t1 = r; }
    });
    if (ok && t1 - t0 > 1e-9) out.push([ax + dx * t0, ay + dy * t0, ax + dx * t1, ay + dy * t1]);
  }
  return out;
}

// border between a part and anything else, as simplified polylines in pixel units
function traceOutlines(tag, W, H, BRIM) {
  var adj = new Map(), VW = W + 1;
  function isPart(t) { return t !== 0 && t !== BRIM; }
  function link(a, b) {
    var x = adj.get(a); if (!x) adj.set(a, x = []); x.push(b);
    x = adj.get(b); if (!x) adj.set(b, x = []); x.push(a);
  }
  // background that reaches the image border; holes you can see through do not count
  var outside = new Uint8Array(W * H), stack = [];
  function seed(i) { if (!outside[i] && !isPart(tag[i])) { outside[i] = 1; stack.push(i); } }
  for (var bx = 0; bx < W; bx++) { seed(bx); seed((H - 1) * W + bx); }
  for (var by = 0; by < H; by++) { seed(by * W); seed(by * W + W - 1); }
  while (stack.length) {
    var s0 = stack.pop(), sx = s0 % W, sy = (s0 - sx) / W;
    if (sx > 0) seed(s0 - 1); if (sx < W - 1) seed(s0 + 1);
    if (sy > 0) seed(s0 - W); if (sy < H - 1) seed(s0 + W);
  }
  function border(i, j) { // i, j: neighbouring pixels (j may be -1 for off image)
    var a = tag[i], b = j < 0 ? 0 : tag[j], pa = isPart(a), pb = isPart(b);
    if (pa && pb) return a !== b;
    if (pa) return j < 0 || outside[j] === 1;
    if (pb) return outside[i] === 1;
    return false;
  }
  for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) {
    var i0 = y * W + x;
    if (border(i0, x + 1 < W ? i0 + 1 : -1)) link((x + 1) + y * VW, (x + 1) + (y + 1) * VW);
    if (border(i0, y + 1 < H ? i0 + W : -1)) link(x + (y + 1) * VW, (x + 1) + (y + 1) * VW);
  }
  var used = new Set(), lines = [];
  function ek(a, b) { return a < b ? a * 67108864 + b : b * 67108864 + a; }
  function walk(start, next) {
    var pl = [start % VW, Math.floor(start / VW)], prev = start, cur = next;
    used.add(ek(prev, cur));
    for (;;) {
      pl.push(cur % VW, Math.floor(cur / VW));
      var nb = adj.get(cur);
      if (nb.length !== 2) break;
      var nx = nb[0] === prev ? nb[1] : nb[0];
      if (used.has(ek(cur, nx))) break;
      used.add(ek(cur, nx)); prev = cur; cur = nx;
    }
    return pl;
  }
  adj.forEach(function (nb, k) { if (nb.length !== 2) nb.forEach(function (n2) { if (!used.has(ek(k, n2))) lines.push(walk(k, n2)); }); });
  adj.forEach(function (nb, k) { if (nb.length === 2) nb.forEach(function (n2) { if (!used.has(ek(k, n2))) lines.push(walk(k, n2)); }); });
  return lines.map(function (pl) { return simplify(pl, 0.85); });
}

function simplify(pl, tol) { // Douglas-Peucker on a flat [x,y,...] polyline
  var n = pl.length / 2;
  if (n < 3) return pl;
  var keep = new Uint8Array(n); keep[0] = keep[n - 1] = 1;
  var closed = pl[0] === pl[2 * n - 2] && pl[1] === pl[2 * n - 1];
  var stack = [];
  if (closed) { // split a closed line at its farthest point first
    var far = 0, fd = -1;
    for (var i = 1; i < n - 1; i++) { var dd = Math.hypot(pl[2 * i] - pl[0], pl[2 * i + 1] - pl[1]); if (dd > fd) { fd = dd; far = i; } }
    keep[far] = 1; stack.push([0, far], [far, n - 1]);
  } else stack.push([0, n - 1]);
  while (stack.length) {
    var s = stack.pop(), a = s[0], b = s[1], best = -1, bd = tol;
    for (var k = a + 1; k < b; k++) {
      var d = G.distSeg(pl[2 * k], pl[2 * k + 1], pl[2 * a], pl[2 * a + 1], pl[2 * b], pl[2 * b + 1]);
      if (d > bd) { bd = d; best = k; }
    }
    if (best > 0) { keep[best] = 1; stack.push([a, best], [best, b]); }
  }
  var out = [];
  for (var q = 0; q < n; q++) if (keep[q]) out.push(pl[2 * q], pl[2 * q + 1]);
  return out;
}
