/* ==========================================================================
   AlgoCanvas — algorithm registry
   --------------------------------------------------------------------------
   Every algorithm is a generator that yields immutable "steps". The engine
   only ever reads a step; it never mutates the source array itself.

   Step shape:
     {
       array:     number[],                      // snapshot to render
       active:    number[],                      // highlighted cell indexes
       compare:   number[],                      // optional secondary highlight
       swapped:   number[],                      // cells whose values just swapped
       duplicate: number[],                      // cells that matched a seen value
       done:      number[],                      // settled cell indexes
       pointers:  { label, index, color? }[],    // live pointer badges
       tracks:    { label, values, tone?, fresh? }[], // optional state chips
       codeLine:  number | null,                 // 1-based line to highlight
       note:      string,                        // human-readable narration
       finished:  boolean                        // final step?
     }
   ========================================================================== */

(function (global) {
  "use strict";

  const DEFAULT_ARRAY = [42, 17, 93, 8, 17, 55, 42, 76];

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

  function formatValues(values) {
    return values.length === 0 ? "{}" : `{${values.join(", ")}}`;
  }

  function duplicateFinder() {
    return function* generate(array) {
      const values = array.slice();
      const length = values.length;
      const seen = new Set();
      const seenOrder = [];
      const duplicates = new Set();
      const duplicateOrder = [];

      function tracks({ fresh = null } = {}) {
        return [
          {
            label: "seen",
            values: seenOrder.slice(),
            tone: "seen",
            fresh: fresh === "seen",
          },
          {
            label: "duplicates",
            values: duplicateOrder.slice(),
            tone: "duplicate",
            fresh: fresh === "duplicates",
          },
        ];
      }

      function scannedBefore(index) {
        const done = [];
        for (let scan = 0; scan < index; scan += 1) done.push(scan);
        return done;
      }

      function indexesOf(value) {
        const positions = [];
        values.forEach((candidate, index) => {
          if (candidate === value) positions.push(index);
        });
        return positions;
      }

      yield {
        array: values.slice(),
        active: [],
        compare: [],
        swapped: [],
        duplicate: [],
        done: [],
        pointers: [],
        tracks: tracks(),
        codeLine: 2,
        note: "Create an empty set to remember the values we have seen.",
        finished: false,
      };

      yield {
        array: values.slice(),
        active: [],
        compare: [],
        swapped: [],
        duplicate: [],
        done: [],
        pointers: [],
        tracks: tracks(),
        codeLine: 3,
        note: "Create an empty list to collect each duplicate exactly once.",
        finished: false,
      };

      if (length === 0) {
        yield {
          array: [],
          active: [],
          compare: [],
          swapped: [],
          duplicate: [],
          done: [],
          pointers: [],
          tracks: tracks(),
          codeLine: 10,
          note: "The array is empty, so there is nothing to scan and no duplicates to report.",
          finished: true,
        };
        return;
      }

      for (let i = 0; i < length; i += 1) {
        const value = values[i];
        const pointer = [{ label: "i", index: i, color: "#22d3ee" }];

        yield {
          array: values.slice(),
          active: [],
          compare: [],
          swapped: [],
          duplicate: [],
          done: scannedBefore(i),
          pointers: pointer,
          tracks: tracks(),
          codeLine: 4,
          note: `Loop check: i = ${i} < ${length}, so visit a[${i}].`,
          finished: false,
        };

        yield {
          array: values.slice(),
          active: [i],
          compare: [],
          swapped: [],
          duplicate: [],
          done: scannedBefore(i),
          pointers: pointer,
          tracks: tracks(),
          codeLine: 5,
          note: `Read a[${i}] = ${value}.`,
          finished: false,
        };

        if (!seen.has(value)) {
          seen.add(value);
          seenOrder.push(value);

          yield {
            array: values.slice(),
            active: [i],
            compare: [],
            swapped: [],
            duplicate: [],
            done: scannedBefore(i),
            pointers: pointer,
            tracks: tracks({ fresh: "seen" }),
            codeLine: 6,
            note: `${value} is new — insert it into seen. seen = ${formatValues(seenOrder)}.`,
            finished: false,
          };
          continue;
        }

        yield {
          array: values.slice(),
          active: [i],
          compare: [],
          swapped: [],
          duplicate: [i],
          done: scannedBefore(i),
          pointers: pointer,
          tracks: tracks(),
          codeLine: 6,
          note: `seen already contains ${value} — a[${i}] is a duplicate.`,
          finished: false,
        };

        let added = false;
        if (!duplicates.has(value)) {
          duplicates.add(value);
          duplicateOrder.push(value);
          added = true;
        }

        yield {
          array: values.slice(),
          active: [i],
          compare: [],
          swapped: [],
          duplicate: [i],
          done: scannedBefore(i),
          pointers: pointer,
          tracks: tracks({ fresh: added ? "duplicates" : null }),
          codeLine: 7,
          note: added
            ? `Record ${value} in duplicates. duplicates = ${formatValues(duplicateOrder)}.`
            : `${value} is already recorded — the duplicate list stays ${formatValues(duplicateOrder)}.`,
          finished: false,
        };
      }

      yield {
        array: values.slice(),
        active: [],
        compare: [],
        swapped: [],
        duplicate: [],
        done: values.map((_, index) => index),
        pointers: [],
        tracks: tracks(),
        codeLine: 4,
        note: `i = ${length} is not less than ${length} — the loop ends.`,
        finished: false,
      };

      let summary;
      if (duplicateOrder.length === 0) {
        summary = `No duplicates found — all ${length} values are distinct.`;
      } else {
        const details = duplicateOrder
          .map((value) => `${value} at indexes ${indexesOf(value).join(", ")}`)
          .join("; ");
        const noun = duplicateOrder.length === 1 ? "value" : "values";
        summary = `Done — ${duplicateOrder.length} duplicate ${noun}: ${details}.`;
      }

      const flagged = [];
      values.forEach((value, index) => {
        if (duplicates.has(value)) flagged.push(index);
      });

      yield {
        array: values.slice(),
        active: [],
        compare: [],
        swapped: [],
        duplicate: flagged,
        done: [],
        pointers: [],
        tracks: tracks(),
        codeLine: 10,
        note: summary,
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
        "        int value = a[i];",
        "        if (!seen.add(value)) {",
        "            duplicates.add(value);",
        "        }",
        "    }",
        "    return duplicates;",
        "}",
      ],
      generate: duplicateFinder(),
    },
  };

  global.AlgoCanvas = global.AlgoCanvas || {};
  global.AlgoCanvas.DEFAULT_ARRAY = DEFAULT_ARRAY;
  global.AlgoCanvas.algorithms = registry;
})(window);
