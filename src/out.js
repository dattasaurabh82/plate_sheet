/* plate-sheet: SVG for the screen, PDF for export. Both from the same primitives. */
var PT = 25.4 / 72;

function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function f(v) { return (Math.round(v * 1000) / 1000).toString(); }
// the colour of a line or a text: its own colour when it has one, else its grey
function strokeHex(p) {
  if (!p.c) return grayHex(p.g);
  return '#' + p.c.map(function (v) { var h = Math.round(v * 255).toString(16); return h.length < 2 ? '0' + h : h; }).join('');
}
function grayHex(g) { var v = Math.round(g * 255).toString(16); if (v.length < 2) v = '0' + v; return '#' + v + v + v; }

export function toSVG(sheet) {
  var s = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + sheet.w + ' ' + sheet.h + '" font-family="Helvetica, Arial, sans-serif">',
    '<rect width="' + sheet.w + '" height="' + sheet.h + '" fill="#fff"/>'];
  sheet.prims.forEach(function (p) {
    var i, d;
    if (p.k === 'segs') {
      d = [];
      for (i = 0; i < p.a.length; i += 4) d.push('M' + f(p.a[i]) + ' ' + f(p.a[i + 1]) + 'L' + f(p.a[i + 2]) + ' ' + f(p.a[i + 3]));
      s.push('<path d="' + d.join('') + '" fill="none" stroke="' + strokeHex(p) + '" stroke-width="' + p.w + '" stroke-linecap="round"' + (p.dash ? ' stroke-dasharray="' + p.dash.join(' ') + '"' : '') + '/>');
    } else if (p.k === 'poly') {
      d = [];
      for (i = 0; i < p.a.length; i += 2) d.push((i ? 'L' : 'M') + f(p.a[i]) + ' ' + f(p.a[i + 1]));
      s.push('<path d="' + d.join('') + '" fill="none" stroke="' + strokeHex(p) + '" stroke-width="' + p.w + '" stroke-linecap="round" stroke-linejoin="round"' + (p.dash ? ' stroke-dasharray="' + p.dash.join(' ') + '"' : '') + '/>');
    } else if (p.k === 'text') {
      var fs = p.size * PT;
      if (p.bg) {
        var x0 = p.anchor === 'middle' ? p.x - p.w / 2 : p.anchor === 'end' ? p.x - p.w : p.x;
        s.push('<rect x="' + f(x0 - 0.5) + '" y="' + f(p.y - fs * 0.86) + '" width="' + f(p.w + 1) + '" height="' + f(fs * 1.18) + '" fill="#fff"/>');
      }
      s.push('<text x="' + f(p.x) + '" y="' + f(p.y) + '" font-size="' + f(fs) + '"' + (p.bold ? ' font-weight="bold"' : '') +
        (p.anchor !== 'start' ? ' text-anchor="' + p.anchor + '"' : '') + ' fill="' + strokeHex(p) + '">' + esc(p.s) + '</text>');
    }
  });
  s.push('</svg>');
  return s.join('');
}

// ---- a small PDF writer: lines, white boxes, Helvetica text ----
function pdfStr(s) {
  var o = '';
  for (var i = 0; i < s.length; i++) {
    var c = s.charCodeAt(i);
    if (c === 40 || c === 41 || c === 92) o += '\\' + s[i];
    else if (c >= 32 && c <= 126) o += s[i];
    else if (c >= 160 && c <= 255) o += '\\' + c.toString(8);
    else o += '?';
  }
  return '(' + o + ')';
}
export function content(sheet) {
  var H = sheet.h, o = ['1 J 1 j'];
  function X(v) { return (Math.round(v / PT * 100) / 100).toString(); }
  function Y(v) { return (Math.round((H - v) / PT * 100) / 100).toString(); }
  sheet.prims.forEach(function (p) {
    var i;
    if (p.k === 'segs' || p.k === 'poly') {
      o.push(X(p.w) + ' w ' + (p.c ? p.c.join(' ') + ' RG ' : p.g + ' G ') + (p.dash ? '[' + p.dash.map(X).join(' ') + '] 0 d' : '[] 0 d'));
      var parts = [];
      if (p.k === 'segs') for (i = 0; i < p.a.length; i += 4) parts.push(X(p.a[i]) + ' ' + Y(p.a[i + 1]) + ' m ' + X(p.a[i + 2]) + ' ' + Y(p.a[i + 3]) + ' l');
      else for (i = 0; i < p.a.length; i += 2) parts.push(X(p.a[i]) + ' ' + Y(p.a[i + 1]) + (i ? ' l' : ' m'));
      o.push(parts.join('\n') + '\nS');
    } else if (p.k === 'text') {
      var fs = p.size * PT;
      var x0 = p.anchor === 'middle' ? p.x - p.w / 2 : p.anchor === 'end' ? p.x - p.w : p.x;
      if (p.bg) o.push('1 g ' + X(x0 - 0.5) + ' ' + Y(p.y + fs * 0.32) + ' ' + X(p.w + 1) + ' ' + X(fs * 1.18) + ' re f');
      o.push('BT ' + (p.c ? p.c.join(' ') + ' rg' : p.g + ' g') + ' /' + (p.bold ? 'F2' : 'F1') + ' ' + p.size + ' Tf ' + X(x0) + ' ' + Y(p.y) + ' Td ' + pdfStr(p.s) + ' Tj ET');
    }
  });
  return o.join('\n');
}
function bytes(str) { var u = new Uint8Array(str.length); for (var i = 0; i < str.length; i++) u[i] = str.charCodeAt(i) & 255; return u; }

// stream: Uint8Array of the page content, deflated or not
function assemble(sheet, stream, deflated, title) {
  var W = (sheet.w / PT).toFixed(2), H = (sheet.h / PT).toFixed(2);
  var objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + W + ' ' + H + '] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> >>',
    null,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
    '<< /Title ' + pdfStr(title || 'Plate sheet') + ' /Creator (plate-sheet) >>'
  ];
  var chunks = [], off = 0, xref = [];
  function push(u) { chunks.push(u); off += u.length; }
  push(bytes('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n'));
  for (var i = 0; i < objs.length; i++) {
    xref.push(off);
    if (i === 3) {
      push(bytes('4 0 obj\n<< /Length ' + stream.length + (deflated ? ' /Filter /FlateDecode' : '') + ' >>\nstream\n'));
      push(stream);
      push(bytes('\nendstream\nendobj\n'));
    } else push(bytes((i + 1) + ' 0 obj\n' + objs[i] + '\nendobj\n'));
  }
  var xo = off, x = 'xref\n0 ' + (objs.length + 1) + '\n0000000000 65535 f \n';
  xref.forEach(function (v) { x += ('0000000000' + v).slice(-10) + ' 00000 n \n'; });
  x += 'trailer\n<< /Size ' + (objs.length + 1) + ' /Root 1 0 R /Info 7 0 R >>\nstartxref\n' + xo + '\n%%EOF\n';
  push(bytes(x));
  var total = new Uint8Array(off), p = 0;
  chunks.forEach(function (c) { total.set(c, p); p += c.length; });
  return total;
}

// returns a Promise of the PDF bytes; compresses when the browser can
export function toPDF(sheet, title) {
  var raw = bytes(content(sheet));
  if (typeof CompressionStream === 'undefined' || typeof Response === 'undefined') return Promise.resolve(assemble(sheet, raw, false, title));
  try {
    var cs = new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate'));
    return new Response(cs).arrayBuffer().then(function (ab) { return assemble(sheet, new Uint8Array(ab), true, title); },
      function () { return assemble(sheet, raw, false, title); });
  } catch (e) { return Promise.resolve(assemble(sheet, raw, false, title)); }
}
