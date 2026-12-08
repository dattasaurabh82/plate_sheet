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
// put a {view, show} pair onto the controls. A missing key counts as on.
function apply(o) {
  $(o.view === 'bed' ? 'view-bed' : 'view-close').checked = true;
  switches.forEach(function (el) { el.checked = !o.show || o.show[el.dataset.show] !== false; });
  syncTitle(); syncGroups();
}
function recall() {
  var o = App.defaults();
  try {
    var saved = JSON.parse(localStorage.getItem(STORE) || 'null');
    if (saved) o = { view: saved.view, show: saved.show };
  } catch (e) { /* start with the defaults */ }
  apply(o);
}
function syncTitle() { $('title').disabled = !$('show-title').checked; }

// All or none per group. The label is the action a click does. Disabled switches are left alone.
function groupSwitches(g) { return switches.filter(function (el) { return el.dataset.group === g && !el.disabled; }); }
function syncGroups() {
  Array.prototype.forEach.call(document.querySelectorAll('button.grp'), function (b) {
    var list = groupSwitches(b.dataset.group);
    b.disabled = !list.length;
    b.textContent = list.some(function (el) { return el.checked; }) ? 'None' : 'All';
  });
}

// zoom: Fit shows the whole sheet. The steps are shares of true paper width (297 mm).
var STEPS = [1, 1.5, 2, 3];
var PX_PER_MM = 96 / 25.4;
var zoom = -1;   // -1 is Fit, else an index into STEPS
function fitWidth() {
  var sc = $('scroll'), cs = getComputedStyle(sc);
  var w = sc.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  var h = sc.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
  return window.matchMedia('(max-width:760px)').matches ? w : Math.min(w, h * 297 / 210);
}
function stepWidth(i) { return 297 * PX_PER_MM * STEPS[i]; }
function zoomTo(i) {
  zoom = i;
  var sheet = $('sheet');
  $('desk').classList.toggle('fit', i < 0);
  sheet.style.width = i < 0 ? '' : 'calc(297mm * ' + STEPS[i] + ')';
  $('zoom-level').textContent = i < 0 ? 'Fit' : Math.round(STEPS[i] * 100) + ' %';
  $('zoom-out').disabled = i < 0;
  $('zoom-in').disabled = i >= STEPS.length - 1 || (i < 0 && firstWider() < 0);
}
function firstWider() {
  var fit = fitWidth();
  for (var i = 0; i < STEPS.length; i++) if (stepWidth(i) > fit + 1) return i;
  return -1;
}
function zoomIn() { if (zoom < 0) { var f = firstWider(); if (f >= 0) zoomTo(f); } else zoomTo(Math.min(zoom + 1, STEPS.length - 1)); }
function zoomOut() {
  if (zoom < 0) return;
  zoomTo(zoom > 0 && stepWidth(zoom - 1) > fitWidth() + 1 ? zoom - 1 : -1);
}

function draw() {
  if (!st.job) return;
  st.sheet = App.sheet(st.job, options());
  $('sheet').innerHTML = Out.toSVG(st.sheet);
}
function show(job, name, isExample) {
  st.job = job; st.fileName = name; st.cache = {};
  $('title').value = App.titleFrom(name);
  $('fname').textContent = name;
  if (isExample) { var tag = document.createElement('span'); tag.className = 'tag'; tag.textContent = 'Example'; $('fname').appendChild(tag); }
  // bed switches only work when the file states the bed
  switches.forEach(function (el) { if (el.dataset.needs === 'bed') el.disabled = !job.meta.bed; });
  // the supports switch only works when the file has supports
  switches.forEach(function (el) { if (el.dataset.needs === 'supports') el.disabled = !(job.model.supports && job.model.supports.length); });
  syncGroups();
  zoomTo(-1);
  draw();
  var miss = [];
  if (!job.meta.bed) miss.push('the bed, so no bed is drawn');
  if (!job.model.typed) miss.push('which lines are walls, so holes are not drawn');
  note(isExample ? 'Open a gcode file or drop one on this page.'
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
  el.addEventListener('change', function () { syncTitle(); syncGroups(); remember(); draw(); });
});
Array.prototype.forEach.call(document.querySelectorAll('button.grp'), function (b) {
  b.addEventListener('click', function () {
    var list = groupSwitches(b.dataset.group), on = b.textContent === 'All';
    list.forEach(function (el) { el.checked = on; });
    syncGroups(); remember(); draw();
  });
});
$('reset').addEventListener('click', function () { apply(App.defaults()); remember(); draw(); });
$('zoom-in').addEventListener('click', zoomIn);
$('zoom-out').addEventListener('click', zoomOut);
$('zoom-fit').addEventListener('click', function () { zoomTo(-1); });
window.addEventListener('resize', function () {
  if (zoom >= 0 && stepWidth(zoom) <= fitWidth() + 1) zoomTo(-1); else zoomTo(zoom);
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
catch (e) { note('Open a gcode file or drop one on this page.'); zoomTo(-1); }
