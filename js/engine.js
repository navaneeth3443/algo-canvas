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
  const MIN_SPEED = 0.25;
  const MAX_SPEED = 3;

  const ARRAY_LIMITS = {
    minLength: 1,
    maxLength: 32,
    minValue: -9999,
    maxValue: 9999,
  };

  const els = {
    select: document.getElementById("algorithm-select"),
    play: document.getElementById("play-btn"),
    pause: document.getElementById("pause-btn"),
    step: document.getElementById("step-btn"),
    reset: document.getElementById("reset-btn"),
    speed: document.getElementById("speed-range"),
    speedValue: document.getElementById("speed-value"),
    arrayInput: document.getElementById("array-input"),
    applyArray: document.getElementById("apply-array-btn"),
    arrayError: document.getElementById("array-error"),
    counter: document.getElementById("step-counter"),
    note: document.getElementById("stage-note"),
    arrayStage: document.getElementById("array-stage"),
    pointerLayer: document.getElementById("pointer-layer"),
    statePanel: document.getElementById("state-panel"),
    stageScroll: document.getElementById("stage-scroll"),
    progress: document.getElementById("playback-progress"),
    progressBar: document.getElementById("progress-bar"),
    codeBlock: document.getElementById("code-block"),
    codeFile: document.getElementById("code-file"),
  };

  const state = {
    key: null,
    algorithm: null,
    array: AlgoCanvas.DEFAULT_ARRAY.slice(),
    steps: [],
    index: 0,
    playing: false,
    speed: 1,
    timer: null,
    error: null,
  };

  // Pointer badges persist between renders so CSS can animate their movement.
  const pointerBadges = new Map();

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

  function formatSpeed(speed) {
    const rounded = Number.isInteger(speed)
      ? String(speed)
      : speed.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
    return `${rounded}×`;
  }

  function summarizeTokens(tokens) {
    const shown = tokens.slice(0, 3).map((token) => `"${token}"`);
    const extra = tokens.length - shown.length;
    return extra > 0
      ? `${shown.join(", ")} and ${extra} more`
      : shown.join(", ");
  }

  /* -------------------------------------------------------- array input -- */

  function showArrayError(message) {
    els.arrayError.textContent = message;
    els.arrayError.hidden = false;
    els.arrayInput.setAttribute("aria-invalid", "true");
    els.arrayInput.classList.add("is-invalid");
  }

  function clearArrayError() {
    els.arrayError.textContent = "";
    els.arrayError.hidden = true;
    els.arrayInput.removeAttribute("aria-invalid");
    els.arrayInput.classList.remove("is-invalid");
  }

  function parseArrayInput(raw) {
    const trimmed = String(raw == null ? "" : raw).trim();
    if (trimmed.length === 0) {
      return { error: "Enter at least one number before applying." };
    }

    const tokens = trimmed.split(/[\s,;]+/).filter(Boolean);

    if (tokens.length > ARRAY_LIMITS.maxLength) {
      return {
        error: `Too many values: ${tokens.length}. The limit is ${ARRAY_LIMITS.maxLength}.`,
      };
    }

    const values = [];
    const invalid = [];
    const outOfRange = [];

    tokens.forEach((token) => {
      if (!/^[+-]?\d+$/.test(token)) {
        invalid.push(token);
        return;
      }

      const value = Number(token);
      if (
        !Number.isSafeInteger(value) ||
        value < ARRAY_LIMITS.minValue ||
        value > ARRAY_LIMITS.maxValue
      ) {
        outOfRange.push(token);
        return;
      }

      values.push(value);
    });

    if (invalid.length > 0) {
      return {
        error: `Use whole numbers only. Check: ${summarizeTokens(invalid)}.`,
      };
    }

    if (outOfRange.length > 0) {
      return {
        error: `Values must be between ${ARRAY_LIMITS.minValue} and ${ARRAY_LIMITS.maxValue}. Check: ${summarizeTokens(outOfRange)}.`,
      };
    }

    if (values.length < ARRAY_LIMITS.minLength) {
      return { error: "Enter at least one number before applying." };
    }

    return { values };
  }

  function applyArrayInput() {
    const result = parseArrayInput(els.arrayInput.value);

    if (result.error) {
      showArrayError(result.error);
      els.arrayInput.focus();
      return;
    }

    clearArrayError();
    state.array = result.values;
    els.arrayInput.value = result.values.join(", ");
    loadAlgorithm(state.key || Object.keys(AlgoCanvas.algorithms)[0]);
  }

  /* ------------------------------------------------------------ rendering -- */

  function ensureVisible(cell) {
    if (!cell || !els.stageScroll) return;

    const pad = 28;
    const cellRect = cell.getBoundingClientRect();
    const scrollRect = els.stageScroll.getBoundingClientRect();
    let delta = 0;

    if (cellRect.left < scrollRect.left + pad) {
      delta = cellRect.left - (scrollRect.left + pad);
    } else if (cellRect.right > scrollRect.right - pad) {
      delta = cellRect.right - (scrollRect.right - pad);
    }

    if (delta === 0) return;

    els.stageScroll.scrollTo({
      left: els.stageScroll.scrollLeft + delta,
      behavior: prefersReducedMotion() ? "auto" : "smooth",
    });
  }

  function clearPointers() {
    pointerBadges.forEach((badge) => badge.remove());
    pointerBadges.clear();
  }

  function renderPointers(step) {
    if (!step || !step.array || step.array.length === 0) {
      clearPointers();
      return;
    }

    const cells = els.arrayStage.querySelectorAll(".cell");
    const validPointers = (step.pointers || []).filter(
      (pointer) =>
        pointer &&
        Number.isInteger(pointer.index) &&
        pointer.index >= 0 &&
        pointer.index < step.array.length
    );

    if (validPointers.length === 0) {
      clearPointers();
      return;
    }

    const pointersByIndex = new Map();
    validPointers.forEach((pointer) => {
      const list = pointersByIndex.get(pointer.index) || [];
      list.push(pointer);
      pointersByIndex.set(pointer.index, list);
    });

    const used = new Set();
    const layerRect = els.pointerLayer.getBoundingClientRect();

    validPointers.forEach((pointer) => {
      const cell = cells[pointer.index];
      if (!cell) return;

      const key = pointer.label || `pointer-${pointer.index}`;
      used.add(key);

      const group = pointersByIndex.get(pointer.index) || [];
      const position = group.indexOf(pointer);
      const offset =
        group.length > 1
          ? (position - (group.length - 1) / 2) * 26
          : 0;

      const cellRect = cell.getBoundingClientRect();
      const left =
        cellRect.left - layerRect.left + cellRect.width / 2 + offset;

      let badge = pointerBadges.get(key);
      const isNew = !badge;

      if (isNew) {
        badge = document.createElement("div");
        badge.className = "pointer";
        badge.dataset.pointerLabel = key;

        const label = document.createElement("span");
        label.className = "pointer-label";
        badge.appendChild(label);

        pointerBadges.set(key, badge);
      }

      const label = badge.querySelector(".pointer-label");
      label.textContent = `${pointer.label || "pointer"} · ${pointer.index}`;
      badge.style.left = `${left}px`;

      if (pointer.color) {
        badge.style.setProperty("--pointer-color", pointer.color);
      } else {
        badge.style.removeProperty("--pointer-color");
      }

      if (isNew) els.pointerLayer.appendChild(badge);
    });

    pointerBadges.forEach((badge, key) => {
      if (!used.has(key)) {
        badge.remove();
        pointerBadges.delete(key);
      }
    });
  }

  function renderArray(step) {
    const hasArray = Boolean(step && step.array && step.array.length > 0);

    els.arrayStage.classList.toggle("is-dense", hasArray && step.array.length > 10);
    els.arrayStage.classList.toggle(
      "is-compact",
      hasArray && step.array.length > 18
    );
    els.arrayStage.replaceChildren();

    if (!hasArray) {
      clearPointers();
      const empty = document.createElement("p");
      empty.className = "stage-empty";
      empty.setAttribute("role", "listitem");
      empty.textContent = "Nothing to visualize yet.";
      els.arrayStage.appendChild(empty);
      return;
    }

    const active = new Set(step.active || []);
    const compare = new Set(step.compare || []);
    const done = new Set(step.done || []);
    const swapped = new Set(step.swapped || []);
    const duplicate = new Set(step.duplicate || []);

    step.array.forEach((value, index) => {
      const cell = document.createElement("div");
      cell.className = "cell";
      cell.setAttribute("role", "listitem");

      const cellStates = [];
      if (active.has(index)) cellStates.push("active");
      if (compare.has(index)) cellStates.push("compare");
      if (swapped.has(index)) cellStates.push("swapped");
      if (duplicate.has(index)) cellStates.push("duplicate");
      if (done.has(index)) cellStates.push("settled");

      const pointers = (step.pointers || []).filter(
        (pointer) => pointer && pointer.index === index
      );
      const pointerNames = pointers.map((pointer) => pointer.label);

      let label = `Index ${index}, value ${value}`;
      if (cellStates.length > 0) label += `, ${cellStates.join(", ")}`;
      if (pointerNames.length > 0) {
        label += `, pointer ${pointerNames.join(" and ")}`;
      }
      cell.setAttribute("aria-label", label);

      if (active.has(index)) cell.classList.add("is-active");
      if (compare.has(index)) cell.classList.add("is-compare");
      if (swapped.has(index)) cell.classList.add("is-swapped");
      if (duplicate.has(index)) cell.classList.add("is-duplicate");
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

    renderPointers(step);

    active.forEach((index) => {
      const cell = els.arrayStage.children[index];
      if (cell) ensureVisible(cell);
    });
  }

  function renderTracks(step) {
    const tracks = step && Array.isArray(step.tracks) ? step.tracks : [];

    if (tracks.length === 0) {
      els.statePanel.hidden = true;
      els.statePanel.replaceChildren();
      return;
    }

    els.statePanel.replaceChildren();
    els.statePanel.hidden = false;

    tracks.forEach((track) => {
      const values = Array.isArray(track.values) ? track.values : [];

      const row = document.createElement("div");
      row.className = "track";
      row.dataset.tone = track.tone || "seen";

      const head = document.createElement("div");
      head.className = "track-head";

      const label = document.createElement("span");
      label.className = "track-label";
      label.textContent = track.label || "state";

      const count = document.createElement("span");
      count.className = "track-count";
      count.textContent = String(values.length);

      head.append(label, count);
      row.appendChild(head);

      if (values.length === 0) {
        const empty = document.createElement("span");
        empty.className = "track-empty";
        empty.textContent = "empty";
        row.appendChild(empty);
      } else {
        const list = document.createElement("ul");
        list.className = "chips";
        list.setAttribute("aria-label", `${track.label || "state"} values`);

        values.forEach((value, index) => {
          const chip = document.createElement("li");
          chip.className = "chip";
          if (track.fresh && index === values.length - 1) {
            chip.classList.add("is-fresh");
          }
          chip.textContent = String(value);
          list.appendChild(chip);
        });

        row.appendChild(list);
      }

      els.statePanel.appendChild(row);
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
    const current = total > 0 ? state.index + 1 : 0;

    renderArray(step);
    renderTracks(step);
    renderCode(step ? step.codeLine : null);

    els.counter.textContent = total
      ? `Step ${current} / ${total}`
      : "Step 0 / 0";

    els.progressBar.style.width = total ? `${(current / total) * 100}%` : "0%";
    els.progress.setAttribute("aria-valuemax", String(total));
    els.progress.setAttribute("aria-valuenow", String(current));
    els.progress.setAttribute(
      "aria-valuetext",
      total ? `Step ${current} of ${total}` : "No steps"
    );

    if (total === 0) {
      els.note.textContent =
        state.error || "No steps generated for this algorithm yet.";
    } else if (step && step.note) {
      els.note.textContent = step.note;
    } else {
      els.note.textContent = "Ready.";
    }

    els.codeFile.textContent =
      (state.algorithm && state.algorithm.file) || "Algorithm.java";

    syncControls();
  }

  function syncControls() {
    const hasSteps = state.steps.length > 0;
    const atEnd = !hasSteps || state.index >= state.steps.length - 1;

    els.play.disabled = !hasSteps || state.playing;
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

    const delay = BASE_STEP_DELAY / state.speed;

    state.timer = window.setTimeout(() => {
      state.timer = null;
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
    els.stageScroll.scrollTo({ left: 0, behavior: "auto" });
  }

  /* -------------------------------------------------------------- loading -- */

  function loadAlgorithm(key) {
    const algorithm = AlgoCanvas.algorithms[key];
    if (!algorithm) return;

    pause();
    state.key = key;
    state.algorithm = algorithm;
    state.index = 0;
    state.error = null;

    try {
      const generated = algorithm.generate(state.array.slice());
      state.steps = Array.from(generated || []);
    } catch (error) {
      console.error(`AlgoCanvas: failed to build "${key}" steps.`, error);
      state.steps = [];
      state.error = `Could not build steps for ${algorithm.name}.`;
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
    const parsed = Number(value);
    const speed = Number.isFinite(parsed)
      ? Math.min(MAX_SPEED, Math.max(MIN_SPEED, parsed))
      : 1;

    state.speed = speed;
    els.speed.value = String(speed);
    els.speedValue.textContent = formatSpeed(speed);
    els.speed.setAttribute("aria-valuetext", `${formatSpeed(speed)} playback speed`);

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

    els.applyArray.addEventListener("click", applyArrayInput);

    els.arrayInput.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        applyArrayInput();
      }
    });

    els.arrayInput.addEventListener("input", () => {
      if (!els.arrayError.hidden) clearArrayError();
    });

    document.addEventListener("keydown", (event) => {
      const target = event.target;
      const tag = (target.tagName || "").toLowerCase();
      const isEditable =
        tag === "input" ||
        tag === "select" ||
        tag === "textarea" ||
        target.isContentEditable;
      const isInteractive = isEditable || tag === "button" || tag === "a";

      // Let native controls (typing, Space on a focused button) work normally.
      if (isInteractive) return;

      if (event.code === "Space") {
        event.preventDefault();
        if (state.playing) pause();
        else play();
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        stepForward();
      } else if (event.key === "r" || event.key === "R") {
        event.preventDefault();
        reset();
      }
    });

    document.addEventListener("visibilitychange", () => {
      if (document.hidden && state.playing) pause();
    });

    window.addEventListener("beforeunload", clearTimer);
  }

  function init() {
    populateSelect();
    bindEvents();

    els.arrayInput.value = state.array.join(", ");
    setSpeed(els.speed.value);
    loadAlgorithm(Object.keys(AlgoCanvas.algorithms)[0]);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
