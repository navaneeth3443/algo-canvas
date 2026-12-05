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
       swapped:  number[],                       // cells whose values just swapped
       done:     number[],                       // settled cell indexes
       pointers: { label, index, color? }[],     // live pointer badges
       codeLine: number | null,                  // 1-based line to highlight
       note:     string,                         // human-readable narration
       finished: boolean                         // final step?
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
        swapped: [],
        done: [],
        pointers,
        codeLine,
        note,
        finished: true,
      };
    };
  }

  function pointerPair(left, right) {
    return [
      { label: "left", index: left, color: "#a3e635" },
      { label: "right", index: right, color: "#f472b6" },
    ];
  }

  function settledIndexes(left, right, length) {
    const done = [];
    for (let index = 0; index < left; index += 1) done.push(index);
    for (let index = right + 1; index < length; index += 1) done.push(index);
    return done;
  }

  function twoPointerReverse() {
    return function* generate(array) {
      const values = array.slice();
      const length = values.length;

      if (length === 0) {
        yield {
          array: [],
          active: [],
          compare: [],
          swapped: [],
          done: [],
          pointers: [],
          codeLine: 4,
          note: "Nothing to reverse — the array is empty.",
          finished: true,
        };
        return;
      }

      if (length === 1) {
        yield {
          array: values.slice(),
          active: [],
          compare: [],
          swapped: [],
          done: [0],
          pointers: pointerPair(0, 0),
          codeLine: 3,
          note: "Single element — the array is already reversed.",
          finished: true,
        };
        return;
      }

      let left = 0;
      let right = length - 1;

      yield {
        array: values.slice(),
        active: [],
        compare: [],
        swapped: [],
        done: [],
        pointers: pointerPair(left, right),
        codeLine: 2,
        note: `Start with left at index ${left} and right at index ${right}.`,
        finished: false,
      };

      while (left < right) {
        const leftValue = values[left];
        const rightValue = values[right];

        yield {
          array: values.slice(),
          active: [],
          compare: [left, right],
          swapped: [],
          done: settledIndexes(left, right, length),
          pointers: pointerPair(left, right),
          codeLine: 4,
          note: `Compare a[${left}] = ${leftValue} with a[${right}] = ${rightValue}.`,
          finished: false,
        };

        values[left] = rightValue;
        values[right] = leftValue;

        yield {
          array: values.slice(),
          active: [left, right],
          compare: [],
          swapped: [left, right],
          done: settledIndexes(left, right, length),
          pointers: pointerPair(left, right),
          codeLine: 6,
          note: `Swap a[${left}] = ${leftValue} with a[${right}] = ${rightValue}.`,
          finished: false,
        };

        left += 1;
        right -= 1;

        const finished = left >= right;
        const done = finished
          ? Array.from({ length }, (_, index) => index)
          : settledIndexes(left, right, length);

        let note;
        if (left > right) {
          note = "Pointers crossed — array reversed.";
        } else if (left === right) {
          note = "Pointers met at the middle — array reversed.";
        } else {
          note = `Move pointers inward: left = ${left}, right = ${right}.`;
        }

        yield {
          array: values.slice(),
          active: [],
          compare: [],
          swapped: [],
          done,
          pointers: pointerPair(left, right),
          codeLine: 8,
          note,
          finished,
        };
      }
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
      generate: twoPointerReverse(),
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
