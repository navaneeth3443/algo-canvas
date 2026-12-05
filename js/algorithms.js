/* ==========================================================================
   AlgoCanvas — algorithm registry
   --------------------------------------------------------------------------
   Every algorithm is a generator that yields immutable "steps". The engine
   only ever reads a step; it never mutates the source array itself.

   Step shape:
     {
       array:    number[],                       // snapshot to render
       active:   number[],                       // highlighted cell indexes
       compare:  number[],                       // optional secondary highlight
       done:     number[],                       // settled cell indexes
       pointers: { label, index, color? }[],     // live pointer badges
       codeLine: number | null,                  // 1-based line to highlight
       note:     string,                         // human-readable narration
       done:     boolean                         // final step?
     }
   ========================================================================== */

(function (global) {
  "use strict";

  const DEFAULT_ARRAY = [42, 17, 93, 8, 55, 31, 76, 24];

  /**
   * Build a single-step placeholder so the shell is always interactive while
   * the real visualizers are being implemented.
   */
  function placeholder({ note, pointers = [], codeLine = null }) {
    return function* generate(array) {
      yield {
        array: array.slice(),
        active: [],
        compare: [],
        done: [],
        pointers,
        codeLine,
        note,
        finished: true,
      };
    };
  }

  const registry = {
    "two-pointer-reverse": {
      name: "Two-Pointer Array Reverse",
      file: "TwoPointerReverse.java",
      summary: "Swap from both ends until the pointers meet in the middle.",
      issue: 2,
      code: [
        "public static void reverse(int[] a) {",
        "    int left = 0;",
        "    int right = a.length - 1;",
        "    while (left < right) {",
        "        int temp = a[left];",
        "        a[left] = a[right];",
        "        a[right] = temp;",
        "        left++;",
        "        right--;",
        "    }",
        "}",
      ],
      // TODO(#2): replace with the real step generator.
      generate: placeholder({
        note: "Two-pointer visualizer coming soon (tracked in issue #2).",
        pointers: [
          { label: "left", index: 0, color: "#a3e635" },
          { label: "right", index: DEFAULT_ARRAY.length - 1, color: "#f472b6" },
        ],
        codeLine: 1,
      }),
    },

    "duplicate-finder": {
      name: "Duplicate Elements Finder",
      file: "DuplicateFinder.java",
      summary: "Scan the array while tracking values that have already been seen.",
      issue: 3,
      code: [
        "public static List<Integer> findDuplicates(int[] a) {",
        "    Set<Integer> seen = new HashSet<>();",
        "    List<Integer> duplicates = new ArrayList<>();",
        "    for (int i = 0; i < a.length; i++) {",
        "        if (!seen.add(a[i])) {",
        "            duplicates.add(a[i]);",
        "        }",
        "    }",
        "    return duplicates;",
        "}",
      ],
      // TODO(#3): replace with the real step generator.
      generate: placeholder({
        note: "Duplicate finder visualizer coming soon (tracked in issue #3).",
        pointers: [{ label: "i", index: 0, color: "#22d3ee" }],
        codeLine: 1,
      }),
    },
  };

  global.AlgoCanvas = global.AlgoCanvas || {};
  global.AlgoCanvas.DEFAULT_ARRAY = DEFAULT_ARRAY;
  global.AlgoCanvas.algorithms = registry;
})(window);
