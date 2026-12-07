// Builds dist/index.html: the whole app in one file, no network needed.
// Run: npm run build
//
// The modules in src/ are plain ES modules that import each other as namespaces
// (import * as G from './geom.js'). Here each one is wrapped into a function that
// returns its exports, in dependency order, so the page needs no module loader.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as App from './src/app.js';

const root = path.dirname(fileURLToPath(import.meta.url));
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

// module file, the one name every importer must use for it
const MODULES = [['parse', 'Parse'], ['geom', 'G'], ['render', 'R'], ['meta', 'Meta'], ['sheet', 'Sheet'], ['out', 'Out'], ['app', 'App'], ['ui', null]];
const nameOf = Object.fromEntries(MODULES);

export function bundle() {
  return MODULES.map(([file, ns]) => {
    const names = [];
    const body = read(`src/${file}.js`)
      .replace(/^import \* as (\w+) from '\.\/(\w+)\.js';\n/gm, (m, alias, mod) => {
        if (nameOf[mod] !== alias) throw new Error(`src/${file}.js must import ${mod}.js as ${nameOf[mod]}, not ${alias}`);
        return '';
      })
      .replace(/^export (function|var|const|let) (\w+)/gm, (m, kw, name) => { names.push(name); return `${kw} ${name}`; });
    if (/^\s*(import|export)\s/m.test(body)) throw new Error(`src/${file}.js uses an import or export form the build does not handle`);
    return ns ? `const ${ns} = (() => {\n${body}\nreturn { ${names.join(', ')} };\n})();` : `(() => {\n${body}\n})();`;
  }).join('\n\n');
}

// the example shown when the page opens: the demo plate, already read
export function example() {
  const job = App.load(read('fixtures/demo.gcode'));
  return JSON.stringify({ name: 'demo.gcode', job: App.pack(job) }).replace(/</g, '\\u003c');
}

export function build() {
  return read('src/page.html').replace('/*EXAMPLE*/', () => example()).replace('/*SCRIPTS*/', () => "'use strict';\n" + bundle());
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const html = build();
  fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
  fs.writeFileSync(path.join(root, 'dist', 'index.html'), html);
  console.log('dist/index.html', Math.round(html.length / 1024) + ' KB');
}
