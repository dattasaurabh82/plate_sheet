// Keeps SPEC.md and the tests in step: every requirement has a test with its id, or is marked (manual).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const spec = fs.readFileSync(new URL('../SPEC.md', import.meta.url), 'utf8');
const tests = fs.readdirSync(new URL('.', import.meta.url)).filter(f => f.endsWith('.test.js'))
  .map(f => fs.readFileSync(new URL(f, import.meta.url), 'utf8')).join('\n');
const tested = new Set([...tests.matchAll(/test\('([A-Z]+-\d+) /g)].map(m => m[1]));
const reqs = [...spec.matchAll(/^- \*\*([A-Z]+-\d+)\*\*(.*)$/gm)].map(m => ({ id: m[1], manual: m[2].includes('(manual)') }));

test('every requirement in SPEC.md has a test or is marked manual', () => {
  assert.ok(reqs.length > 10, 'requirements found in SPEC.md');
  for (const r of reqs) assert.ok(r.manual || tested.has(r.id), `${r.id} has no test`);
});

test('every test id exists in SPEC.md', () => {
  const ids = new Set(reqs.map(r => r.id));
  for (const id of tested) assert.ok(ids.has(id), `${id} is not in SPEC.md`);
});
