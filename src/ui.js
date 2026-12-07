/* plate-sheet: the page. Open or drop a gcode, pick what to show, export the PDF. */
import * as Out from './out.js';
import * as App from './app.js';

var $ = function (id) { return document.getElementById(id); };
var STORE = 'plate-sheet.options';
var st = { job: null, fileName: '', cache: {}, sheet: null };
var switches = Array.prototype.slice.call(document.querySelectorAll('input[data-show]'));

function note(msg, warn) { var n = $('note'); n.textContent = msg || ''; n.className = 'note' + (warn ? ' warn' : ''); }

function options() {
  var show = {};
  switches.forEach(function (el) { show[el.dataset.show] = el.checked; });
  return { fileName: st.fileName, title: $('title').value, view: $('view-bed').checked ? 'bed' : 'close', show: show, cache: st.cache };
}
function remember() {
  var o = options();
  try { localStorage.setItem(STORE, JSON.stringify({ view: o.view, show: o.show })); } catch (e) { /* storage is optional */ }
}
function recall() {
  try {
    var o = JSON.parse(localStorage.getItem(STORE) || 'null');
    if (!o) return;
    $(o.view === 'bed' ? 'view-bed' : 'view-close').checked = true;
    switches.forEach(function (el) { if (o.show && el.dataset.show in o.show) el.checked = o.show[el.dataset.show] !== false; });
  } catch (e) { /* start with the defaults */ }
}

function draw() {
  if (!st.job) return;
  st.sheet = App.sheet(st.job, options());
  $('sheet').innerHTML = Out.toSVG(st.sheet);
}
function show(job, name, isExample) {
  st.job = job; st.fileName = name; st.cache = {};
  $('title').value = App.titleFrom(name);
  // bed switches only work when the file states the bed
  switches.forEach(function (el) { if (el.dataset.needs === 'bed') el.disabled = !job.meta.bed; });
  draw();
  var miss = [];
  if (!job.meta.bed) miss.push('the bed, so no bed is drawn');
  if (!job.model.typed) miss.push('which lines are walls, so holes are not drawn');
  note(isExample ? 'Example plate. Open a gcode file or drop one on this page.'
    : miss.length ? 'This file does not state ' + miss.join(' and ') + '.' : '');
}

function readFile(file) {
  if (!file) return;
  note('Reading ' + file.name + ' ...');
  file.arrayBuffer().then(function (buf) {
    if (App.isBinaryGcode(new Uint8Array(buf, 0, Math.min(4, buf.byteLength)))) {
      note('This is binary gcode (.bgcode). Export plain .gcode from the slicer and open that.', true); return;
    }
    var text = new TextDecoder('utf-8').decode(buf);
    setTimeout(function () {   // let the "Reading" line paint first
      try {
        var job = App.load(text);
        if (!job.model.slabs.length) { note('No printed parts found in ' + file.name + '. Is it a sliced gcode file?', true); return; }
        show(job, file.name, false);
      } catch (e) { note('Could not read ' + file.name + ': ' + (e && e.message ? e.message : e), true); }
    }, 30);
  }, function () { note('Could not open ' + file.name + '.', true); });
}

// a plain browser download. A host page can take over by defining window.plateSheetSave(name, bytes).
function browserSave(name, bytes) {
  var url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
  var a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(function () { URL.revokeObjectURL(url); }, 20000);
}
function exportPdf() {
  if (!st.sheet) return;
  var title = $('title').value.trim();
  var name = (title || st.fileName.replace(/\.[^.]+$/, '') || 'plate').replace(/[^\w .\-]+/g, '_').trim() + ' plate sheet.pdf';
  $('export').disabled = true;
  Out.toPDF(st.sheet, title || st.fileName)
    .then(function (bytes) { return (window.plateSheetSave || browserSave)(name, bytes); })
    .then(function (msg) { $('export').disabled = false; if (typeof msg === 'string') note(msg); },
      function (e) { $('export').disabled = false; note('Could not export the PDF: ' + (e && e.message ? e.message : e), true); });
}

// ---- wiring ----
$('open').addEventListener('click', function () { $('file').click(); });
$('file').addEventListener('change', function () { readFile(this.files[0]); this.value = ''; });
$('export').addEventListener('click', exportPdf);
var typing = null;
$('title').addEventListener('input', function () { clearTimeout(typing); typing = setTimeout(draw, 120); });
recall();
switches.concat([$('view-close'), $('view-bed')]).forEach(function (el) {
  el.addEventListener('change', function () { remember(); draw(); });
});

var depth = 0;
window.addEventListener('dragenter', function (e) { e.preventDefault(); depth++; document.body.classList.add('over'); });
window.addEventListener('dragleave', function () { depth = Math.max(0, depth - 1); if (!depth) document.body.classList.remove('over'); });
window.addEventListener('dragover', function (e) { e.preventDefault(); });
window.addEventListener('drop', function (e) {
  e.preventDefault(); depth = 0; document.body.classList.remove('over');
  if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) readFile(e.dataTransfer.files[0]);
});

// open with the example so the page is never an empty shell
try { var ex = JSON.parse($('example').textContent); show(App.unpack(ex.job), ex.name, true); }
catch (e) { note('Open a gcode file or drop one on this page.'); }
