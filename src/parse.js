/* plate-sheet: gcode reader
 * Reads toolpaths and slicer comments. Nothing about the printer is assumed:
 * a value that is not in the file stays undefined.
 */
// ---- feature type names of the common slicers, mapped to one small set ----
export function kindOf(name) {
  var s = name.toLowerCase().trim();
  if (s.indexOf('overhang') >= 0) return 'over';
  if (s === 'external perimeter' || s === 'wall-outer' || s === 'outer wall' ||
      s === 'outer perimeter' || s === 'outer-wall') return 'ext';
  if (s === 'perimeter' || s === 'wall-inner' || s === 'inner wall' ||
      s === 'inner perimeter' || s === 'inner-wall') return 'inner';
  if (s.indexOf('brim') >= 0 || s.indexOf('skirt') >= 0) return 'skirt';
  if (s.indexOf('support') >= 0) return 'support';
  if (s.indexOf('tower') >= 0 || s.indexOf('prime') >= 0) return 'tower';
  if (s.indexOf('iron') >= 0) return 'iron';
  if (s === 'custom' || s === 'travel' || s === 'wipe') return 'custom';
  return 'fill';
}

export function parse(text) {
  var kv = Object.create(null);     // slicer "key = value" / "key: value" comments, lower-cased keys
  var chains = [];                  // continuous extrusions
  var first = text.slice(0, 4000);
  var typed = 0;

  var x = 0, y = 0, z = 0, e = 0;
  var absPos = true, absE = true;
  var kind = 'none', obj = null;
  var cur = null, broken = true;
  var temps = { nozzle: [], bed: [] };
  var totalE = 0, sawExtrude = false;
  var inThumb = false;
  var objNames = Object.create(null), objOrder = [];
  var m486Names = Object.create(null);

  function noteObj(name) {
    if (name == null) return;
    if (!(name in objNames)) { objNames[name] = true; objOrder.push(name); }
  }

  function extrudeTo(nx, ny, de) {
    var k = kind;
    if (cur && !broken && cur.z === z && cur.obj === obj) {
      // an overhang stretch inside a wall loop stays in that loop
      var a = cur.kind, same = (a === k) ||
        (k === 'over' && (a === 'ext' || a === 'inner')) ||
        (a === 'over' && (k === 'ext' || k === 'inner'));
      if (same) {
        if (a === 'over' && k !== 'over') cur.kind = k;
        if (k === 'over') cur.over = true;
        cur.pts.push(nx, ny);
        cur.len += Math.hypot(nx - x, ny - y);
        cur.e += de;
        return;
      }
    }
    cur = { kind: k, over: k === 'over', obj: obj, z: z, pts: [x, y, nx, ny], len: Math.hypot(nx - x, ny - y), e: de };
    chains.push(cur);
    broken = false;
  }

  var pos = 0, n = text.length, line, nl;
  var reTok = /([A-Za-z])\s*(-?\d*\.?\d+)/g;
  var reKV = /^;\s*([A-Za-z][^=:]{0,60}?)\s*[=:]\s*(.*)$/;

  while (pos < n) {
    nl = text.indexOf('\n', pos);
    if (nl < 0) nl = n;
    line = text.slice(pos, nl);
    pos = nl + 1;
    if (line.charCodeAt(line.length - 1) === 13) line = line.slice(0, -1);
    if (!line) continue;
    var c0 = line.charCodeAt(0);

    if (c0 === 59) { // ';' comment
      if (inThumb) { if (/^;\s*thumbnail\w*\s+end/i.test(line)) inThumb = false; continue; }
      if (/^;\s*thumbnail\w*\s+begin/i.test(line)) { inThumb = true; continue; }
      var m;
      if (line.lastIndexOf(';TYPE:', 0) === 0) { kind = kindOf(line.slice(6)); typed++; continue; }
      if ((m = /^;\s*FEATURE:\s*(.+)$/.exec(line)) || (m = /^;\s*feature\s+(.+)$/.exec(line))) {
        kind = kindOf(m[1]); typed++; continue;
      }
      if (line.lastIndexOf(';WIDTH:', 0) === 0 || line.lastIndexOf(';HEIGHT:', 0) === 0 ||
          line.lastIndexOf(';Z:', 0) === 0 || line.lastIndexOf(';LAYER_CHANGE', 0) === 0) continue;
      if ((m = /^;\s*printing object\s+(.+?)(?:\s+id:.*)?$/.exec(line))) { obj = m[1]; noteObj(obj); broken = true; continue; }
      if (/^;\s*stop printing object/.test(line)) { obj = null; broken = true; continue; }
      if (line.lastIndexOf(';MESH:', 0) === 0) {
        var mn = line.slice(6).trim();
        obj = (mn === 'NONMESH') ? null : mn; noteObj(obj); broken = true; continue;
      }
      if ((m = reKV.exec(line))) {
        var key = m[1].toLowerCase();
        if (!(key in kv)) kv[key] = m[2].trim();
      }
      continue;
    }

    var sc = line.indexOf(';');
    var body = sc >= 0 ? line.slice(0, sc) : line;
    if (!body) continue;
    var up = body.charCodeAt(0);

    if (up === 71 || up === 103) { // G
      var gm = /^[Gg]\s*(\d+)/.exec(body);
      if (!gm) continue;
      var g = +gm[1];
      if (g === 0 || g === 1 || g === 2 || g === 3) {
        var nx = x, ny = y, nz = z, ne = e, hasE = false, I = 0, J = 0, hasIJ = false, t;
        reTok.lastIndex = gm[0].length;
        while ((t = reTok.exec(body))) {
          var v = +t[2];
          switch (t[1]) {
            case 'X': case 'x': nx = absPos ? v : x + v; break;
            case 'Y': case 'y': ny = absPos ? v : y + v; break;
            case 'Z': case 'z': nz = absPos ? v : z + v; break;
            case 'E': case 'e': ne = absE ? v : e + v; hasE = true; break;
            case 'I': case 'i': I = v; hasIJ = true; break;
            case 'J': case 'j': J = v; hasIJ = true; break;
          }
        }
        var de = hasE ? ne - e : 0;
        if (nz !== z) { z = nz; broken = true; }
        var moved = (nx !== x || ny !== y);
        if (de > 1e-9 && moved) {
          sawExtrude = true; totalE += de;
          if ((g === 2 || g === 3) && hasIJ) {
            var cx = x + I, cy = y + J, r = Math.hypot(I, J);
            var a0 = Math.atan2(y - cy, x - cx), a1 = Math.atan2(ny - cy, nx - cx);
            var da = a1 - a0;
            if (g === 2) { while (da >= 0) da -= 2 * Math.PI; } else { while (da <= 0) da += 2 * Math.PI; }
            var steps = Math.max(2, Math.ceil(Math.abs(da) / (2 * Math.acos(Math.max(0, 1 - 0.01 / Math.max(r, 0.02))))));
            for (var s = 1; s <= steps; s++) {
              var aa = a0 + da * s / steps;
              var px = s === steps ? nx : cx + r * Math.cos(aa), py = s === steps ? ny : cy + r * Math.sin(aa);
              extrudeTo(px, py, de / steps);
              x = px; y = py;
            }
          } else {
            extrudeTo(nx, ny, de);
          }
        } else {
          if (moved) broken = true;   // travel or wipe
          totalE += de;               // retract and unretract cancel out
        }
        x = nx; y = ny; e = ne;
      } else if (g === 90) { absPos = true; }
      else if (g === 91) { absPos = false; }
      else if (g === 92) {
        reTok.lastIndex = gm[0].length; var t2;
        while ((t2 = reTok.exec(body))) {
          var v2 = +t2[2];
          if (t2[1] === 'E' || t2[1] === 'e') e = v2;
          else if (t2[1] === 'X') x = v2; else if (t2[1] === 'Y') y = v2; else if (t2[1] === 'Z') z = v2;
        }
        broken = true;
      }
    } else if (up === 77 || up === 109) { // M
      var mm = /^[Mm]\s*(\d+)/.exec(body);
      if (!mm) continue;
      var mc = +mm[1];
      if (mc === 82) absE = true;
      else if (mc === 83) absE = false;
      else if (mc === 104 || mc === 109 || mc === 140 || mc === 190) {
        var sm = /[SR]\s*(-?\d+\.?\d*)/.exec(body.slice(mm[0].length));
        if (sm && +sm[1] > 0) (mc === 104 || mc === 109 ? temps.nozzle : temps.bed).push({ t: +sm[1], printing: sawExtrude && typed > 0 ? kind !== 'custom' : sawExtrude });
      } else if (mc === 486) {
        var rest = body.slice(mm[0].length);
        var am = /A(.+)$/.exec(rest), sm2 = /S\s*(-?\d+)/.exec(rest);
        if (sm2) {
          var idx = +sm2[1];
          obj = idx < 0 ? null : 'obj' + idx; if (obj) noteObj(obj);
          broken = true;
        } else if (am && obj) { m486Names[obj] = am[1].trim(); }
      }
    } else if (body.lastIndexOf('EXCLUDE_OBJECT_START', 0) === 0) {
      var em = /NAME=(\S+)/.exec(body); obj = em ? em[1] : null; noteObj(obj); broken = true;
    } else if (body.lastIndexOf('EXCLUDE_OBJECT_END', 0) === 0) {
      obj = null; broken = true;
    }
  }

  return { kv: kv, chains: chains, typed: typed > 0, temps: temps, totalE: totalE,
           objects: objOrder, objectNames: m486Names, head: first };
}
