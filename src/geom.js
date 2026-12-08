/* plate-sheet: from toolpaths to stacked solids
 * The outer wall of every layer gives the outline of that layer.
 * Equal layers on top of each other are merged into one slab.
 */
function area2(p) { // twice the signed area
  var s = 0, n = p.length;
  for (var i = 0, j = n - 2; i < n; j = i, i += 2) s += p[j] * p[i + 1] - p[i] * p[j + 1];
  return s;
}
export function bboxOf(p) {
  var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (var i = 0; i < p.length; i += 2) {
    if (p[i] < x0) x0 = p[i]; if (p[i] > x1) x1 = p[i];
    if (p[i + 1] < y0) y0 = p[i + 1]; if (p[i + 1] > y1) y1 = p[i + 1];
  }
  return [x0, y0, x1, y1];
}
export function inPoly(x, y, p) {
  var c = false, n = p.length;
  for (var i = 0, j = n - 2; i < n; j = i, i += 2) {
    var yi = p[i + 1], yj = p[j + 1];
    if ((yi > y) !== (yj > y) && x < (p[j] - p[i]) * (y - yi) / (yj - yi) + p[i]) c = !c;
  }
  return c;
}
export function distSeg(px, py, ax, ay, bx, by) {
  var dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
  var t = l2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}

// closed loop from a chain, or null. Drops points that sit on a straight run.
function closeChain(c) {
  var p = c.pts, n = p.length / 2;
  if (n < 4) return null;
  var d = Math.hypot(p[0] - p[2 * n - 2], p[1] - p[2 * n - 1]);
  if (d > 0.9 || c.len < 4 * d || c.len < 1.2) return null;
  var q = [];
  for (var i = 0; i < n; i++) {
    var x = p[2 * i], y = p[2 * i + 1], m = q.length;
    if (m && Math.hypot(x - q[m - 2], y - q[m - 1]) < 1e-4) continue;
    q.push(x, y);
  }
  if (q.length >= 4 && Math.hypot(q[0] - q[q.length - 2], q[1] - q[q.length - 1]) < 0.02) q.length -= 2;
  // remove collinear points (also across the seam)
  var changed = true;
  while (changed && q.length >= 8) {
    changed = false;
    var out = [], m2 = q.length / 2;
    for (var k = 0; k < m2; k++) {
      var a = ((k - 1 + m2) % m2) * 2, b = k * 2, cc = ((k + 1) % m2) * 2;
      var pa = out.length ? [out[out.length - 2], out[out.length - 1]] : [q[a], q[a + 1]];
      if (distSeg(q[b], q[b + 1], pa[0], pa[1], q[cc], q[cc + 1]) < 0.004 &&
          (q[b] - pa[0]) * (q[cc] - q[b]) + (q[b + 1] - pa[1]) * (q[cc + 1] - q[b + 1]) > 0) { changed = true; continue; }
      out.push(q[b], q[b + 1]);
    }
    q = out;
  }
  if (q.length < 6) return null;
  return q;
}

// nesting: contours (even depth) with their holes (odd depth)
function nest(loops) {
  var n = loops.length, i, j;
  for (i = 0; i < n; i++) {
    var L = loops[i];
    L.a2 = area2(L.pts);
    if (L.a2 < 0) { // make counter-clockwise
      var r = [];
      for (j = L.pts.length - 2; j >= 0; j -= 2) r.push(L.pts[j], L.pts[j + 1]);
      L.pts = r; L.a2 = -L.a2;
    }
    L.bb = bboxOf(L.pts);
  }
  loops.sort(function (a, b) { return b.a2 - a.a2; });
  for (i = 0; i < n; i++) {
    var A = loops[i]; A.depth = 0; A.parent = null;
    var x = A.pts[0], y = A.pts[1];
    for (j = i - 1; j >= 0; j--) {
      var B = loops[j];
      if (x < B.bb[0] || x > B.bb[2] || y < B.bb[1] || y > B.bb[3]) continue;
      if (inPoly(x, y, B.pts)) { A.parent = B; A.depth = B.depth + 1; break; }
    }
  }
  var contours = [];
  for (i = 0; i < n; i++) {
    var C = loops[i];
    if (C.depth % 2 === 0) { C.holes = []; contours.push(C); }
    else if (C.parent && C.parent.holes) {
      var h = [];
      for (j = C.pts.length - 2; j >= 0; j -= 2) h.push(C.pts[j], C.pts[j + 1]); // holes run clockwise
      C.parent.holes.push({ pts: h, bb: C.bb });
    }
  }
  return contours;
}

// ---- vertex lookup for "same outline" tests ----
function vertexGrid(pts) {
  var g = new Map();
  for (var i = 0; i < pts.length; i += 2) {
    var k = Math.round(pts[i] * 10) * 100003 + Math.round(pts[i + 1] * 10);
    var a = g.get(k); if (!a) g.set(k, a = []); a.push(pts[i], pts[i + 1]);
  }
  return g;
}
function hasVertexNear(g, x, y, tol) {
  var cx = Math.round(x * 10), cy = Math.round(y * 10);
  for (var dx = -1; dx <= 1; dx++) for (var dy = -1; dy <= 1; dy++) {
    var a = g.get((cx + dx) * 100003 + cy + dy);
    if (!a) continue;
    for (var i = 0; i < a.length; i += 2) if (Math.abs(a[i] - x) <= tol && Math.abs(a[i + 1] - y) <= tol) return true;
  }
  return false;
}
// same outline within a small tolerance, whatever points the slicer used for it
function within(A, B, tol) {
  if (!A.ix) A.ix = segIndex([A]);
  for (var k = 0; k < B.pts.length; k += 2) if (distToIndex(A.ix, B.pts[k], B.pts[k + 1], tol) > tol) return false;
  return true;
}
function sameLoop(A, B) {
  for (var i = 0; i < 4; i++) if (Math.abs(A.bb[i] - B.bb[i]) > 0.04) return false;
  return within(A, B, 0.03) && within(B, A, 0.03);
}
function allLoops(contours) {
  var r = [];
  for (var i = 0; i < contours.length; i++) {
    r.push(contours[i]);
    for (var j = 0; j < contours[i].holes.length; j++) r.push(contours[i].holes[j]);
  }
  return r;
}
function sameRegion(A, B) {
  if (A.length !== B.length) return false;
  var used = new Array(A.length).fill(false);
  for (var i = 0; i < B.length; i++) {
    var ok = false;
    for (var j = 0; j < A.length; j++) {
      if (!used[j] && sameLoop(A[j], B[i])) { used[j] = true; ok = true; break; }
    }
    if (!ok) return false;
  }
  return true;
}

// segment lookup: distance from a point to the outline of a slab
export function segIndex(loops) {
  var cell = 1.0, g = new Map();
  for (var l = 0; l < loops.length; l++) {
    var p = loops[l].pts, n = p.length;
    for (var i = 0, j = n - 2; i < n; j = i, i += 2) {
      var ax = p[j], ay = p[j + 1], bx = p[i], by = p[i + 1];
      var x0 = Math.floor(Math.min(ax, bx) / cell), x1 = Math.floor(Math.max(ax, bx) / cell);
      var y0 = Math.floor(Math.min(ay, by) / cell), y1 = Math.floor(Math.max(ay, by) / cell);
      for (var cx = x0; cx <= x1; cx++) for (var cy = y0; cy <= y1; cy++) {
        var k = cx * 100003 + cy, a = g.get(k);
        if (!a) g.set(k, a = []);
        a.push(ax, ay, bx, by);
      }
    }
  }
  return { g: g, cell: cell };
}
export var hit = { ax: 0, ay: 0, bx: 0, by: 0 }; // nearest segment of the last distToIndex call
export function distToIndex(ix, x, y, maxR) {
  var c = ix.cell, r = Math.ceil(maxR / c), cx = Math.floor(x / c), cy = Math.floor(y / c), best = Infinity;
  for (var dx = -r; dx <= r; dx++) for (var dy = -r; dy <= r; dy++) {
    var a = ix.g.get((cx + dx) * 100003 + cy + dy);
    if (!a) continue;
    for (var i = 0; i < a.length; i += 4) {
      var d = distSeg(x, y, a[i], a[i + 1], a[i + 2], a[i + 3]);
      if (d < best) { best = d; hit.ax = a[i]; hit.ay = a[i + 1]; hit.bx = a[i + 2]; hit.by = a[i + 3]; }
    }
  }
  return best;
}

// outer shells of a layer without wall labels. A loop that stands clear of everything inside it
// (more than 1 mm) is a skirt: it is set aside (into `skirts`, if given) and the loops inside take its place.
function shells(loops, skirts) {
  var out = [];
  function visit(r) {
    var kids = skirts ? loops.filter(function (l) { return l.parent === r; }) : [];
    if (kids.length) {
      var ix = segIndex([r]), dmin = Infinity;
      kids.forEach(function (k) {
        for (var i = 0; i < k.pts.length && dmin > 1; i += 2) dmin = Math.min(dmin, distToIndex(ix, k.pts[i], k.pts[i + 1], 1.2));
      });
      if (dmin > 1) { skirts.push(r); kids.forEach(visit); return; }
    }
    out.push(r);
  }
  loops.filter(function (l) { return l.depth === 0; }).forEach(visit);
  return out;
}

// ---- supports ----
// Support paths are open zigzag lines, there is no wall to follow. Every layer is painted onto a grid,
// lines that lie close grow together, and each connected area over all layers is one block.
function simplifyLoop(p, tol) { // closed loop [x,y,...], Douglas-Peucker between its two farthest points
  var n = p.length / 2, far = 0, fd = -1, i;
  for (i = 1; i < n; i++) { var d0 = Math.hypot(p[2 * i] - p[0], p[2 * i + 1] - p[1]); if (d0 > fd) { fd = d0; far = i; } }
  var keep = new Uint8Array(n); keep[0] = keep[far] = 1;
  var todo = [[0, far], [far, n]];
  while (todo.length) {
    var seg = todo.pop(), a = seg[0], b = seg[1], m = -1, md = tol;
    var ax = p[2 * (a % n)], ay = p[2 * (a % n) + 1], bx = p[2 * (b % n)], by = p[2 * (b % n) + 1], l = Math.hypot(bx - ax, by - ay) || 1;
    for (i = a + 1; i < b; i++) {
      var d = Math.abs((p[2 * (i % n)] - ax) * (by - ay) - (p[2 * (i % n) + 1] - ay) * (bx - ax)) / l;
      if (d > md) { md = d; m = i; }
    }
    if (m >= 0) { keep[m % n] = 1; todo.push([a, m], [m, b]); }
  }
  var o = []; for (i = 0; i < n; i++) if (keep[i]) o.push(p[2 * i], p[2 * i + 1]);
  return o;
}
function supportBlocks(chains) {
  var byZ = new Map(), i, j, k, o, p;
  var bb = [Infinity, Infinity, -Infinity, -Infinity];
  for (i = 0; i < chains.length; i++) {
    var c = chains[i];
    if (c.kind !== 'support' || c.z <= 0 || c.pts.length < 4) continue;
    var zk = Math.round(c.z * 1000), list = byZ.get(zk);
    if (!list) byZ.set(zk, list = []);
    list.push(c);
    for (j = 0, p = c.pts; j < p.length; j += 2) { bb[0] = Math.min(bb[0], p[j]); bb[1] = Math.min(bb[1], p[j + 1]); bb[2] = Math.max(bb[2], p[j]); bb[3] = Math.max(bb[3], p[j + 1]); }
  }
  if (!byZ.size) return [];
  // the grid: 0.4 mm cells, coarser only when the supports cover a very large area
  var cell = Math.max(0.4, Math.sqrt((bb[2] - bb[0] + 4) * (bb[3] - bb[1] + 4) / 3e6));
  var R = Math.max(1, Math.round(1.2 / cell)), E = R - 1, M = R + 2;   // grow by R cells, then shrink by E
  var W = Math.ceil((bb[2] - bb[0]) / cell) + 2 * M + 1, H = Math.ceil((bb[3] - bb[1]) / cell) + 2 * M + 1;
  function disc(r) { var d = []; for (var y = -r; y <= r; y++) for (var x = -r; x <= r; x++) if (x * x + y * y <= r * r + 1) d.push(y * W + x); return d; }
  var DR = disc(R), DE = disc(E);
  var g = new Uint8Array(W * H), zmin = new Float32Array(W * H).fill(1e9), zmax = new Float32Array(W * H);
  var zs = Array.from(byZ.keys()).sort(function (a, b) { return a - b; });
  // the usual step between two support layers
  var steps = new Map(), dz = 0.2, best = 0;
  for (i = 1; i < zs.length; i++) { var st = zs[i] - zs[i - 1], cnt = (steps.get(st) || 0) + 1; steps.set(st, cnt); if (cnt > best) { best = cnt; dz = st / 1000; } }
  for (i = 0; i < zs.length; i++) {
    var z = zs[i] / 1000, cs = byZ.get(zs[i]), x0 = W, x1 = -1, y0 = H, y1 = -1;
    for (j = 0; j < cs.length; j++) {
      p = cs[j].pts;
      for (k = 2; k < p.length; k += 2) {
        var len = Math.hypot(p[k] - p[k - 2], p[k + 1] - p[k - 1]), n = Math.max(1, Math.ceil(len / (cell * 0.5)));
        for (var s = 0; s <= n; s++) {
          var cx = Math.round((p[k - 2] + (p[k] - p[k - 2]) * s / n - bb[0]) / cell) + M, cy = Math.round((p[k - 1] + (p[k + 1] - p[k - 1]) * s / n - bb[1]) / cell) + M;
          var at = cy * W + cx;
          for (o = 0; o < DR.length; o++) g[at + DR[o]] = 1;
          if (cx < x0) x0 = cx; if (cx > x1) x1 = cx; if (cy < y0) y0 = cy; if (cy > y1) y1 = cy;
        }
      }
    }
    if (x1 < 0) continue;
    x0 -= R; x1 += R; y0 -= R; y1 += R;
    for (var yy = y0; yy <= y1; yy++) for (var xx = x0; xx <= x1; xx++) {
      var q = yy * W + xx;
      if (!g[q]) continue;
      var full = true;
      for (o = 0; o < DE.length; o++) if (!g[q + DE[o]]) { full = false; break; }
      if (full) { if (z < zmin[q]) zmin[q] = z; if (z > zmax[q]) zmax[q] = z; }
    }
    for (yy = y0; yy <= y1; yy++) g.fill(0, yy * W + x0, yy * W + x1 + 1);
  }
  // connected areas
  var lab = new Int32Array(W * H).fill(-1), out = [], id = 0;
  for (i = 0; i < lab.length; i++) {
    if (zmax[i] <= 0 || lab[i] >= 0) continue;
    var stack = [i], cells = [], top = 0, hist = new Map();
    lab[i] = id;
    while (stack.length) {
      var cc = stack.pop(); cells.push(cc);
      if (zmax[cc] > top) top = zmax[cc];
      var hb = Math.round(zmin[cc] * 5); hist.set(hb, (hist.get(hb) || 0) + 1);
      var nb = [cc - 1, cc + 1, cc - W, cc + W];
      for (j = 0; j < 4; j++) if (zmax[nb[j]] > 0 && lab[nb[j]] < 0) { lab[nb[j]] = id; stack.push(nb[j]); }
    }
    var mine = id++;
    if (cells.length * cell * cell < 2.5) continue;      // a crumb, not worth a box
    // the bottom is the level most of the area starts at, not its single lowest cell
    var mode = 0, mc = -1;
    hist.forEach(function (cnt2, b) { if (cnt2 > mc) { mc = cnt2; mode = b; } });
    var zb = Math.max(0, mode / 5 - dz);
    // walk the border of the area, cell edge by cell edge
    var next = new Map();
    function edge(a, b) { var l = next.get(a); if (l) l.push(b); else next.set(a, [b]); }
    for (j = 0; j < cells.length; j++) {
      var ck = cells[j], ex = ck % W, ey = (ck - ex) / W, V = W + 1;
      if (lab[ck - W] !== mine) edge(ey * V + ex, ey * V + ex + 1);
      if (lab[ck + 1] !== mine) edge(ey * V + ex + 1, (ey + 1) * V + ex + 1);
      if (lab[ck + W] !== mine) edge((ey + 1) * V + ex + 1, (ey + 1) * V + ex);
      if (lab[ck - 1] !== mine) edge((ey + 1) * V + ex, ey * V + ex);
    }
    while (next.size) {
      var start = next.keys().next().value, a = start, pts = [];
      do {
        var ends = next.get(a), b2 = ends.pop();
        if (!ends.length) next.delete(a);
        var vx = a % (W + 1), vy = (a - vx) / (W + 1);
        pts.push(bb[0] + (vx - M - 0.5) * cell, bb[1] + (vy - M - 0.5) * cell);
        a = b2;
      } while (a !== start && next.has(a));
      if (pts.length < 8) continue;
      pts = simplifyLoop(pts, cell * 1.05);
      if (pts.length >= 6) out.push({ pts: pts, bb: bboxOf(pts), z0: zb, z1: top });
    }
  }
  return out;
}

export function build(parsed) {
  var chains = parsed.chains, typed = parsed.typed, i, j;
  var byZ = new Map();
  var skirtChains = [];
  var extW = [], extWn = 0;

  for (i = 0; i < chains.length; i++) {
    var c = chains[i];
    if (c.kind === 'custom' || c.kind === 'none' || c.kind === 'support' || c.kind === 'tower' || c.kind === 'iron') {
      if (typed) continue;
    }
    var zk = Math.round(c.z * 1000);
    if (zk <= 0) continue;
    var L = byZ.get(zk);
    if (!L) byZ.set(zk, L = { z: zk / 1000, wall: [], skirt: [], n: 0 });
    L.n++;
    if (c.kind === 'skirt') { L.skirt.push(c); continue; }
    if (typed ? c.kind === 'ext' : true) {
      var pts = closeChain(c);
      if (pts) L.wall.push({ pts: pts, obj: c.obj });
    }
  }
  var zs = Array.from(byZ.keys()).sort(function (a, b) { return a - b; });
  // layers that hold nothing but skirt lines at odd heights are kept out
  var layers = [], plainSkirt = [];
  var zPrev = 0;
  for (i = 0; i < zs.length; i++) {
    var Ly = byZ.get(zs[i]);
    var contours = nest(Ly.wall);
    if (!typed) { // without wall labels only the outermost loops are trusted
      var found = [];
      contours = shells(Ly.wall, layers.length < 4 ? found : null);
      contours.forEach(function (cc) { cc.holes = []; });
      if (!layers.length) plainSkirt = found;
    }
    if (!contours.length) { if (Ly.n) zPrev = Ly.z; continue; }
    layers.push({ z0: zPrev, z1: Ly.z, contours: contours, skirt: Ly.skirt });
    zPrev = Ly.z;
  }

  // ---- merge equal layers into slabs ----
  var slabs = [];
  for (i = 0; i < layers.length; i++) {
    var ly = layers[i], loops = allLoops(ly.contours), last = slabs[slabs.length - 1];
    if (last && Math.abs(last.z1 - ly.z0) < 1e-6 && sameRegion(last.loops, loops)) { last.z1 = ly.z1; last.layers++; }
    else slabs.push({ z0: ly.z0, z1: ly.z1, contours: ly.contours, loops: loops, layers: 1 });
  }
  for (i = 0; i < slabs.length; i++) slabs[i].index = segIndex(slabs[i].loops);

  // ---- brim and skirt from the first layer ----
  var brim = [], skirt = [];
  if (layers.length) {
    var firstZ = layers[0].z1, sk = [];
    byZ.forEach(function (Lz) { if (Math.abs(Lz.z - firstZ) < 1e-6) sk = Lz.skirt; });
    var cand = [];
    var ix0 = segIndex(allLoops(layers[0].contours));
    for (i = 0; i < sk.length; i++) {
      var sp = closeChain(sk[i]);
      if (!sp) continue;
      var dmin = Infinity;
      for (j = 0; j < sp.length; j += 2) {
        var d = distToIndex(ix0, sp[j], sp[j + 1], 3);
        if (d < dmin) dmin = d;
      }
      if (dmin === Infinity) { // far from every part: measure coarsely
        dmin = 1e6;
      }
      cand.push({ pts: sp, d: dmin });
    }
    cand.sort(function (a, b) { return a.d - b.d; });
    var prev = 0, isBrim = true;
    for (i = 0; i < cand.length; i++) {
      if (isBrim && (cand[i].d - prev > 0.95 || (i === 0 && cand[i].d > 1.2))) isBrim = false;
      if (isBrim) { brim.push(cand[i]); prev = cand[i].d; } else skirt.push(cand[i]);
    }
    // only the outermost brim loops are the brim outline
    brim = nest(brim.map(function (b) { return { pts: b.pts }; })).filter(function (b) { return b.depth === 0; });
    skirt = nest(skirt.map(function (b) { return { pts: b.pts }; }));
    // of several skirt loops keep the outermost
    var sAll = [];
    skirt.forEach(function (s) { sAll.push(s); });
    skirt = sAll.filter(function (s) { return s.depth === 0; });
  }

  if (!typed) skirt = plainSkirt.map(function (l) { return { pts: l.pts, bb: l.bb }; });

  // ---- parts: by slicer object label, else by what touches what ----
  var parts = [];
  var labelled = layers.length > 0 && layers.every(function (l) { return l.contours.every(function (cc) { return cc.obj != null; }); });
  var map = new Map();
  function partFor(key) {
    var p = map.get(key);
    if (!p) { p = { key: key, bb: [Infinity, Infinity, -Infinity, -Infinity], z0: Infinity, z1: -Infinity }; map.set(key, p); parts.push(p); }
    return p;
  }
  function grow(p, cc, z0, z1) {
    if (cc.bb[0] < p.bb[0]) p.bb[0] = cc.bb[0]; if (cc.bb[1] < p.bb[1]) p.bb[1] = cc.bb[1];
    if (cc.bb[2] > p.bb[2]) p.bb[2] = cc.bb[2]; if (cc.bb[3] > p.bb[3]) p.bb[3] = cc.bb[3];
    if (z0 < p.z0) p.z0 = z0; if (z1 > p.z1) p.z1 = z1;
  }
  if (labelled) {
    for (i = 0; i < layers.length; i++) layers[i].contours.forEach(function (cc) {
      var p = partFor(cc.obj); cc.part = p; grow(p, cc, layers[i].z0, layers[i].z1);
    });
  } else {
    var uid = 0, par = [];
    var find = function (a) { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
    for (i = 0; i < layers.length; i++) {
      layers[i].contours.forEach(function (cc) { cc.uid = uid; par[uid] = uid; uid++; });
      if (i === 0 || Math.abs(layers[i - 1].z1 - layers[i].z0) > 1e-6) continue;
      var below = layers[i - 1].contours;
      layers[i].contours.forEach(function (cc) {
        for (var b = 0; b < below.length; b++) {
          var bc = below[b];
          if (cc.bb[0] > bc.bb[2] || cc.bb[2] < bc.bb[0] || cc.bb[1] > bc.bb[3] || cc.bb[3] < bc.bb[1]) continue;
          var hit = false;
          for (var q = 0; q < cc.pts.length && !hit; q += 2) hit = inPoly(cc.pts[q], cc.pts[q + 1], bc.pts);
          for (var q2 = 0; q2 < bc.pts.length && !hit; q2 += 2) hit = inPoly(bc.pts[q2], bc.pts[q2 + 1], cc.pts);
          if (hit) par[find(cc.uid)] = find(bc.uid);
        }
      });
    }
    for (i = 0; i < layers.length; i++) layers[i].contours.forEach(function (cc) {
      var p = partFor(find(cc.uid)); cc.part = p; grow(p, cc, layers[i].z0, layers[i].z1);
    });
  }
  parts.sort(function (a, b) { return (a.bb[0] + a.bb[1]) - (b.bb[0] + b.bb[1]); });
  parts.forEach(function (p, k) { p.id = k + 1; });

  var bb = [Infinity, Infinity, -Infinity, -Infinity], zTop = 0;
  parts.forEach(function (p) {
    bb[0] = Math.min(bb[0], p.bb[0]); bb[1] = Math.min(bb[1], p.bb[1]);
    bb[2] = Math.max(bb[2], p.bb[2]); bb[3] = Math.max(bb[3], p.bb[3]); zTop = Math.max(zTop, p.z1);
  });

  return { slabs: slabs, layers: layers.length, brim: brim, skirt: skirt, parts: parts, bbox: bb, zTop: zTop, typed: typed,
    supports: typed ? supportBlocks(chains) : [] };
}

// ---- a compact copy of a model, for the built-in example ----
function r3(p) { var o = new Array(p.length); for (var i = 0; i < p.length; i++) o[i] = Math.round(p[i] * 1000) / 1000; return o; }
export function pack(m) {
  return {
    layers: m.layers, zTop: m.zTop, bbox: m.bbox, typed: m.typed,
    parts: m.parts.map(function (p) { return { id: p.id, bb: p.bb, z0: p.z0, z1: p.z1 }; }),
    slabs: m.slabs.map(function (s) {
      return { z0: s.z0, z1: s.z1, layers: s.layers, c: s.contours.map(function (c) { return { p: r3(c.pts), h: c.holes.map(function (h) { return r3(h.pts); }), part: c.part ? c.part.id : 0 }; }) };
    }),
    brim: m.brim.map(function (b) { return r3(b.pts); }), skirt: m.skirt.map(function (b) { return r3(b.pts); }),
    supports: (m.supports || []).map(function (b) { return { z0: b.z0, z1: b.z1, p: r3(b.pts) }; })
  };
}
export function unpack(o) {
  var parts = o.parts.map(function (p) { return { id: p.id, bb: p.bb, z0: p.z0, z1: p.z1 }; });
  var slabs = o.slabs.map(function (s) {
    var contours = s.c.map(function (c) {
      return { pts: c.p, bb: bboxOf(c.p), part: parts[c.part - 1] || null, holes: c.h.map(function (h) { return { pts: h, bb: bboxOf(h) }; }) };
    });
    var loops = allLoops(contours);
    return { z0: s.z0, z1: s.z1, layers: s.layers, contours: contours, loops: loops, index: segIndex(loops) };
  });
  function flat(a) { return a.map(function (p) { return { pts: p, bb: bboxOf(p) }; }); }
  return { slabs: slabs, layers: o.layers, brim: flat(o.brim), skirt: flat(o.skirt), parts: parts, bbox: o.bbox, zTop: o.zTop, typed: o.typed,
    supports: (o.supports || []).map(function (b) { return { pts: b.p, bb: bboxOf(b.p), z0: b.z0, z1: b.z1 }; }) };
}
