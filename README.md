# Plate Sheet

<!-- <p align="center">
  <img src="assets/app.png" alt="Plate Sheet: switches on the left, the A4 sheet with an isometric line drawing on the right" width="920">
</p> -->

###  🌐 View it here: [plate_sheet](https://dattasaurabh82.github.io/plate_sheet/)

---

One gcode file in, one technical sheet out: an isometric line drawing of the parts as they lie on the print bed, the print facts at the side, exported as an A4 PDF.

![dependencies](https://img.shields.io/badge/dependencies-none-black)
![single file](https://img.shields.io/badge/build-one%20HTML%20file-black)
![node](https://img.shields.io/badge/node-20%2B-black)
![tests](https://img.shields.io/badge/tests-node%3Atest-black)
![license](https://img.shields.io/badge/license-MIT-black)

https://github.com/user-attachments/assets/7a055d9c-61f4-4dcc-bdbf-d91f41bd7c42

---
## Contents

- [Plate Sheet](#plate-sheet)
    - [View it here: plate\_sheet 🌐](#view-it-here-plate_sheet-)
  - [Contents](#contents)
  - [At a glance](#at-a-glance)
  - [Use it](#use-it)
    - [What you can switch off](#what-you-can-switch-off)
  - [What it reads](#what-it-reads)
  - [Develop](#develop)
    - [How it works](#how-it-works)
    - [Repo](#repo)
    - [Spec driven work](#spec-driven-work)
  - [Host it on GitHub Pages](#host-it-on-github-pages)
  - [Limits](#limits)
  - [License](#license)
  - [Inspiration](#inspiration)

---

## At a glance

- **One file.** The whole app is a single HTML file. It runs offline. Nothing is uploaded.
- **Gcode only.** No STL, no slicer. The shape is rebuilt from the outer wall of every layer.
- **Nothing assumed.** Bed, front, sizes and settings appear only when the gcode states them.
- **Vector PDF.** A4 landscape, black and white with supports in blue, standard fonts.
- **No dependencies.** No packages, no bundler, no CDN.

<p align="center">
  <img src="assets/sheet.png" alt="An exported sheet: two parts on a patch of the bed, with sizes, brim, skirt and the print facts in a side block" width="820">
</p>

---

## Use it

1. **Open the page.** Build it with `npm run build` and open `dist/index.html`. An example plate shows.
2. **Drop a gcode file** on the page, or press Open gcode.
3. **Set it up.** Edit the title, pick the view, switch details on and off. Zoom in to read the small text.
4. **Export.** Press Export PDF.

> [!TIP]
> The built `dist/index.html` is the whole app. Copy that one file anywhere and it works without a network.

### What you can switch off

- **View**: Close-up (a patch of the bed around the parts, the default) or Whole bed.
- **Drawing**: bed outline, bed grid, bed size and position, front arrow, brim and skirt, supports, part sizes. Supports show as dashed blue boxes, and the switch is greyed out when the file has none.
- **Header**: title, file name.
- **Side block**: Print, Settings, Temperatures, Parts, File, Sheet. With all six off the side block is gone and the drawing gets the room.

Each group has a None / All button, and Reset brings every switch back. The page remembers the switches in the browser.

---

## What it reads

- **PrusaSlicer, SuperSlicer**: shape, holes, brim, skirt, parts, bed, all print facts. Checked by eye on PrusaSlicer 2.9.7 files.
- **OrcaSlicer, Bambu Studio**: the same labels and keys are read. Not checked on real files yet.
- **Cura**: shape, holes and parts. Cura does not write the bed into the gcode, so no bed is drawn.
- **Anything without wall labels**: outer shapes only, no holes.

> [!WARNING]
> Binary gcode (`.bgcode`) is not read. Export plain `.gcode` from the slicer.

---

## Develop

Node 20 or newer. There is nothing to install.

```bash
npm test
```

```text
# tests 25
# pass 25
# fail 0
```

```bash
npm run build
```

```text
dist/index.html 111 KB
```

### How it works

```mermaid
flowchart LR
  A["gcode<br/>file"] --> B["parse.js<br/>moves, comments"]
  B --> C["geom.js<br/>outlines, slabs"]
  B --> D["meta.js<br/>print facts"]
  C --> E["render.js<br/>hidden lines"]
  E --> F["sheet.js<br/>A4 layout"]
  D --> F
  F --> G["out.js<br/>SVG on screen"]
  F --> H["out.js<br/>PDF"]
```

The sheet is a flat list of **primitives** (lines, text) in paper millimetres. The SVG on screen and the PDF are written from the same list, so they cannot drift apart.

### Repo

```text
plate_sheet/
├── README.md
├── AGENTS.md          how to work here, for agents and people
├── SPEC.md            the contract, requirements with ids
├── TASKS.md           open and done
├── CONTEXT.md         why, and what was decided
├── LOG.md             what happened, by day
├── LICENSE            MIT
├── build.js           bundles src/ into dist/index.html
├── package.json       scripts only, no dependencies
├── src/               parse, geom, render, meta, sheet, out, app, ui, page.html
├── fixtures/          make.js and the made-up demo.gcode
├── test/              node:test, named by requirement id
├── assets/            images for this README
└── .github/workflows/ tests and GitHub Pages
```

### Spec driven work

Behaviour is written down in [SPEC.md](SPEC.md) as short requirements with ids such as `SHEET-5`. Each one has a test that starts with the same id, and [test/spec.test.js](test/spec.test.js) fails when one is missing.

Work is cut into small tasks in [TASKS.md](TASKS.md). [AGENTS.md](AGENTS.md) says how a planner hands a task to a worker and checks it.

---

## Host it on GitHub Pages

The workflow in [.github/workflows/pages.yml](.github/workflows/pages.yml) runs the tests on every push. On `main` it also builds the page and publishes it.

1. **Push** the repo to GitHub with `main` as the default branch.
2. **Switch Pages on.** Repo settings, Pages, Source: GitHub Actions.
3. **Push again** or run the workflow by hand. The page address shows in the run.

---

## Limits

- Round holes through a vertical wall and sloped edges show as fine steps.
- Part sizes are the bounding box of each part.
- On a crowded plate the size lines get busy. Switch Part sizes off.
- Files without wall labels show a brim as a thin flange under the part.
- A support box runs from where most of a clump of support starts to its highest point. It can be taller than the real support.

All of these are tasks in [TASKS.md](TASKS.md).

---

## License

MIT. See [LICENSE](LICENSE).

---

## Inspiration

The look of the sheet is inspired by the printable part sheets teenage engineering made for their [FREKVENS hacks](https://teenage.engineering/designs/frekvens-hacks).
