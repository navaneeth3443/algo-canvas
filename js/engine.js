/* ==========================================================================
   AlgoCanvas — playback engine
   --------------------------------------------------------------------------
   Owns DOM rendering and the playback clock. Algorithms stay pure: they yield
   step objects (see js/algorithms.js) and the engine paints them.
   ========================================================================== */

(function () {
  "use strict";

  const AlgoCanvas = window.AlgoCanvas;
  if (!AlgoCanvas || !AlgoCanvas.algorithms) {
    console.error("AlgoCanvas: algorithm registry failed to load.");
    return;
  }

  const BASE_STEP_DELAY = 900; // ms at 1.0x speed

  const els = {
    select: document.getElementById("algorithm-select"),
    play: document.getElementById("play-btn"),
    pause: document.getElementById("pause-btn"),
    step: document.getElementById("step-btn"),
    reset: document.getElementById("reset-btn"),
    speed: document.getElementById("speed-range"),
    speedValue: document.getElementById("speed-value"),
    counter: document.getElementById("step-counter"),
    note: document.getElementById("stage-note"),
    arrayStage: document.getElementById("array-stage"),
    pointerLayer: document.getElementById("pointer-layer"),
    codeBlock: document.getElementById("code-block"),
    codeFile: document.getElementById("code-file"),
  };

  const state = {
    key: null,
    algorithm: null,
    steps: [],
    index: 0,
    playing: false,
    speed: 1,
    timer: null,
  };

  /* ------------------------------------------------------------- helpers -- */

  function currentStep() {
    return state.steps[state.index] || null;
  }

  function prefersReducedMotion() {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  function clearTimer() {
    if (state.timer !== null) {
      window.clearTimeout(state.timer);
      state.timer = null;
    }
  }

  /* ------------------------------------------------------------ rendering -- */

  function renderArray(step) {
    els.arrayStage.replaceChildren();

    if (!step || !step.array || step.array.length === 0) {
      const empty = document.createElement("p");
      empty.className = "stage-empty";
      empty.textContent = "Nothing to visualize yet.";
      els.arrayStage.appendChild(empty);
      return;
    }

    const active = new Set(step.active || []);
    const compare = new Set(step.compare || []);
    const done = new Set(step.done || []);

    step.array.forEach((value, index) => {
      const cell = document.createElement("div");
      cell.className = "cell";
      cell.setAttribute("role", "listitem");
      cell.setAttribute("aria-label", `Index ${index}, value ${value}`);
      if (active.has(index)) cell.classList.add("is-active");
      if (compare.has(index)) cell.classList.add("is-compare");
      if (done.has(index)) cell.classList.add("is-done");

      const valueEl = document.createElement("span");
      valueEl.className = "cell-value";
      valueEl.textContent = String(value);

      const indexEl = document.createElement("span");
      indexEl.className = "cell-index";
      indexEl.textContent = String(index);

      cell.append(valueEl, indexEl);
      els.arrayStage.appendChild(cell);
    });
  }

  function renderPointers(step) {
    els.pointerLayer.replaceChildren();
    if (!step || !step.pointers || step.array.length === 0) return;

    const count = step.array.length;

    step.pointers.forEach((pointer) => {
      if (pointer.index < 0 || pointer.index >= count) return;

      const badge = document.createElement("div");
      badge.className = "pointer";
      badge.style.left = `${((pointer.index + 0.5) / count) * 100}%`;
      if (pointer.color) badge.style.setProperty("--pointer-color", pointer.color);

      const label = document.createElement("span");
      label.className = "pointer-label";
      label.textContent = `${pointer.label} · ${pointer.index}`;

      badge.appendChild(label);
      els.pointerLayer.appendChild(badge);
    });
  }

  function renderCode(activeLine) {
    const lines = (state.algorithm && state.algorithm.code) || [];
    els.codeBlock.replaceChildren();

    if (lines.length === 0) {
      els.codeBlock.textContent = "// No source available.";
      return;
    }

    lines.forEach((line, index) => {
      const row = document.createElement("span");
      row.className = "code-line";
      if (activeLine === index + 1) row.classList.add("is-active");
      row.textContent = line.length > 0 ? line : " ";
      els.codeBlock.appendChild(row);
    });
  }

  function render() {
    const step = currentStep();
    const total = state.steps.length;

    renderArray(step);
    renderPointers(step);
    renderCode(step ? step.codeLine : null);

    els.counter.textContent = total
      ? `Step ${state.index + 1} / ${total}`
      : "Step 0 / 0";

    if (step && step.note) {
      els.note.textContent = step.note;
    } else if (!total) {
      els.note.textContent = "No steps generated for this algorithm yet.";
    }

    els.codeFile.textContent =
      (state.algorithm && state.algorithm.file) || "Algorithm.java";

    syncControls();
  }

  function syncControls() {
    const hasSteps = state.steps.length > 0;
    const atEnd = !hasSteps || state.index >= state.steps.length - 1;

    els.play.disabled = !hasSteps || state.playing || atEnd;
    els.pause.disabled = !state.playing;
    els.step.disabled = !hasSteps || state.playing || atEnd;
    els.reset.disabled = !hasSteps || (state.index === 0 && !state.playing);
  }

  /* ------------------------------------------------------------- playback -- */

  function scheduleNext() {
    clearTimer();
    if (!state.playing) return;
    if (state.index >= state.steps.length - 1) {
      pause();
      return;
    }

    const delay = prefersReducedMotion()
      ? 0
      : BASE_STEP_DELAY / state.speed;

    state.timer = window.setTimeout(() => {
      if (!state.playing) return;
      advance();
      scheduleNext();
    }, delay);
  }

  function play() {
    if (state.steps.length === 0) return;
    if (state.index >= state.steps.length - 1) {
      state.index = 0;
      render();
    }
    state.playing = true;
    syncControls();
    scheduleNext();
  }

  function pause() {
    state.playing = false;
    clearTimer();
    syncControls();
  }

  function advance() {
    if (state.index >= state.steps.length - 1) return;
    state.index += 1;
    render();
    if (state.index >= state.steps.length - 1) pause();
  }

  function stepForward() {
    pause();
    advance();
  }

  function reset() {
    pause();
    state.index = 0;
    render();
  }

  /* -------------------------------------------------------------- loading -- */

  function loadAlgorithm(key) {
    const algorithm = AlgoCanvas.algorithms[key];
    if (!algorithm) return;

    pause();
    state.key = key;
    state.algorithm = algorithm;
    state.index = 0;

    try {
      const generated = algorithm.generate(AlgoCanvas.DEFAULT_ARRAY.slice());
      state.steps = Array.from(generated || []);
    } catch (error) {
      console.error(`AlgoCanvas: failed to build "${key}" steps.`, error);
      state.steps = [];
    }

    render();
  }

  function populateSelect() {
    Object.entries(AlgoCanvas.algorithms).forEach(([key, algorithm]) => {
      const option = document.createElement("option");
      option.value = key;
      option.textContent = algorithm.name;
      els.select.appendChild(option);
    });
  }

  function setSpeed(value) {
    state.speed = Number(value) || 1;
    els.speedValue.textContent = `${state.speed.toFixed(2).replace(/0$/, "")}×`;
    if (state.playing) scheduleNext();
  }

  /* ---------------------------------------------------------------- wiring -- */

  function bindEvents() {
    els.select.addEventListener("change", (event) => {
      loadAlgorithm(event.target.value);
    });

    els.play.addEventListener("click", play);
    els.pause.addEventListener("click", pause);
    els.step.addEventListener("click", stepForward);
    els.reset.addEventListener("click", reset);

    els.speed.addEventListener("input", (event) => {
      setSpeed(event.target.value);
    });

    document.addEventListener("keydown", (event) => {
      const tag = (event.target.tagName || "").toLowerCase();
      if (tag === "input" || tag === "select" || tag === "textarea") return;

      if (event.code === "Space") {
        event.preventDefault();
        if (state.playing) pause();
        else play();
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        stepForward();
      } else if (event.key === "r" || event.key === "R") {
        reset();
      }
    });

    window.addEventListener("beforeunload", clearTimer);
  }

  function init() {
    populateSelect();
    bindEvents();
    setSpeed(els.speed.value);
    loadAlgorithm(Object.keys(AlgoCanvas.algorithms)[0]);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
