# Working in this repo

For any agent, or person, who picks this up. Read this first. It is short on purpose.

---

## What this is

**Plate Sheet** turns one gcode file into a one page technical sheet (isometric line drawing, print facts, A4 PDF). One HTML file, no dependencies, no server.

## Read in this order

1. [CONTEXT.md](CONTEXT.md): why it exists and what was decided.
2. [SPEC.md](SPEC.md): the contract. Requirement ids live here.
3. [TASKS.md](TASKS.md): what is open, what is done.
4. The last entries of [LOG.md](LOG.md): where the work stopped.

## Commands

```bash
npm test          # all tests, node:test, no install needed
npm run build     # writes dist/index.html
npm run fixtures  # rewrites fixtures/demo.gcode from fixtures/make.js
```

Node 20 or newer. There is no `npm install` step.

---

## Rules that do not bend

1. **Nothing is assumed about the printer.** A fact that is not in the gcode is left out. No defaults for bed, front, sizes or settings.
2. **No dependencies.** No packages, no CDN, no bundler. The page must work offline from one file.
3. **Spec first.** A change in behaviour is a change in [SPEC.md](SPEC.md), then a test named with the requirement id, then code.
4. **Every requirement has a test**, or is marked (manual) in the spec. [test/spec.test.js](test/spec.test.js) enforces it.
5. **Modules stay plain.** Files in `src/` import each other only as `import * as Name from './file.js'`, with the one name [build.js](build.js) lists for that file. Exports are top level `export function` or `export var`.
6. **Words.** Plain short sentences. No em dashes and no middle dots, in code, comments, docs and on the sheet.
7. **Commits.** No tool or AI attribution lines in commits or pull requests.
8. **Private files stay out.** Only the made-up plate in `fixtures/` is committed. No real project gcode.
9. **README.** No status or note box at the top of the README.

---

## Planner and worker

The work is split so that a strong model plans and reviews, and a cheaper trusted model builds.

### Planner

1. Turn the wish into a change in [SPEC.md](SPEC.md): a new or edited requirement with an id.
2. Add one task per requirement to [TASKS.md](TASKS.md), in the format below. Keep a task small enough for one sitting.
3. Hand over the task id. Nothing else is needed, the docs carry the context.
4. Review: read the diff, run `npm test` and `npm run build`. For a change to the view or the page, open `dist/index.html` once and do the manual checks in the spec.

### Worker

1. Take one open task. Read the requirements it names.
2. Write the test first, named with the requirement id. See it fail.
3. Change only the files the task lists. Make the test pass. Run the whole suite.
4. Tick the task, move it under Done, add one line to [LOG.md](LOG.md).
5. Stop and report instead of guessing when the task needs a spec change, a new file outside its list, or a dependency.

### Task format

```markdown
- [ ] **T-12** Short title
  - Spec: SHEET-5, VIEW-1
  - Files: src/sheet.js, test/sheet.test.js
  - Done when: `npm test` passes with a new test `SHEET-5 ...` that covers the new switch
  - Notes: anything the worker cannot find in the spec
```

---

## Where things live

- [src/parse.js](src/parse.js): gcode text to chains and slicer comments.
- [src/geom.js](src/geom.js): chains to layer outlines, slabs, parts, brim, skirt.
- [src/render.js](src/render.js): isometric projection, depth image, hidden line removal, outline tracing.
- [src/meta.js](src/meta.js): print facts and the rows of the side block.
- [src/sheet.js](src/sheet.js): page layout, scale, dimensions, switches. Returns primitives.
- [src/out.js](src/out.js): primitives to SVG and to PDF.
- [src/app.js](src/app.js): the few calls the page and the tests use.
- [src/ui.js](src/ui.js) and [src/page.html](src/page.html): the page. The only browser-only code.
- [build.js](build.js): bundles `src/` and the example into `dist/index.html`.
- [fixtures/make.js](fixtures/make.js): writes the made-up demo plate in three comment styles.
