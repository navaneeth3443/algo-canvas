# AlgoCanvas

An interactive, step-by-step array and algorithm visualizer built with **vanilla HTML, CSS, and JavaScript** — no frameworks, no build step.

AlgoCanvas turns array algorithms into something you can watch: press **Play** to run a visualization, **Step** through one operation at a time, adjust the speed, and follow along with synchronized Java source highlighting and live pointer badges.

## Status

This repository contains the layout shell, playback engine, algorithm registry, the Two-Pointer Array Reverse visualizer, and the Duplicate Elements Finder visualizer. More algorithms are being built milestone by milestone.

| # | Milestone | Status |
|---|-----------|--------|
| [#1](https://github.com/navaneeth3443/algo-canvas/issues/1) | Array stage UI & playback controls (Play, Pause, Step, Reset, Speed) | ✅ Done |
| [#2](https://github.com/navaneeth3443/algo-canvas/issues/2) | Two-Pointer Array Reverse visualizer with live pointer badges | ✅ Done |
| [#3](https://github.com/navaneeth3443/algo-canvas/issues/3) | Duplicate Elements Finder visualizer with synchronized Java code highlight | ✅ Done |
| [#4](https://github.com/navaneeth3443/algo-canvas/issues/4) | GitHub Actions workflow to auto-deploy to GitHub Pages on push to `main` | ⏳ Planned |

## Run it locally

No install required. Either open `index.html` directly in a browser, or serve the folder:

```bash
git clone https://github.com/navaneeth3443/algo-canvas.git
cd algo-canvas
python3 -m http.server 8000
```

Then visit <http://localhost:8000>.

## Project structure

```
algo-canvas/
├── index.html          # App shell: toolbar, stage, code panel
├── css/
│   └── style.css       # Dark workbench theme and layout
├── js/
│   ├── algorithms.js   # Algorithm registry + step generators
│   └── engine.js       # Playback clock and DOM rendering
├── .gitignore
└── README.md
```

## How it works

Algorithms are generators that yield immutable **step** objects. The engine only paints steps — it never mutates the source array.

```js
{
  array:     [42, 17, 93, 8],         // snapshot to render
  active:    [0],                     // highlighted cell indexes
  compare:   [],                      // optional secondary highlight
  swapped:   [],                      // cells whose values just swapped
  duplicate: [],                      // cells that matched an already-seen value
  done:      [],                      // settled cell indexes
  pointers:  [{ label: "left", index: 0, color: "#a3e635" }],
  tracks:    [{ label: "seen", values: [42], tone: "seen", fresh: true }],
  codeLine:  4,                       // 1-based line to highlight
  note:      "Swap a[left] with a[right].",
  finished:  false
}
```

`tracks` is optional: when present, the engine renders labelled value chips below the stage (the Duplicate Elements Finder uses it for the live `seen` set and the `duplicates` list) and hides the panel for algorithms that do not provide it.

To add an algorithm, register an entry with metadata (`name`, `file`, `code`) and a `generate(array)` generator in [`js/algorithms.js`](js/algorithms.js). The engine picks it up automatically.

## Keyboard shortcuts

| Key | Action |
|-----|--------|
| <kbd>Space</kbd> | Play / pause |
| <kbd>→</kbd> | Step forward |
| <kbd>R</kbd> | Reset |

## License

Not yet defined.
