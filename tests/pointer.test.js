// Tests for the pointer from the menu to the man (js/pointer.js). Run with: node tests/pointer.test.js
const assert = require("assert");
const Pointer = require("../js/pointer.js");

const tests = [];
function test(name, run) { tests.push({ name, run }); }

// The menu in the top left corner, and the usual pointer sizes
const box = { left: 10, top: 10, width: 240, height: 300 };
const opts = { tipGap: 14, halfWidth: 4 };

// The corners of a path "Mx,y Lx,y Lx,y Z"
function corners(d) {
  return d.replace(/[MZ]/g, "").split("L").map(s => s.trim().split(",").map(Number));
}

test("the pointer comes to a point just short of the man", () => {
  const d = Pointer.wedge(box, { x: 600, y: 400 }, opts);
  const tip = corners(d)[1];
  const gap = Math.hypot(600 - tip[0], 400 - tip[1]);
  assert.ok(Math.abs(gap - 14) < 0.2, "stops 14px short, got " + gap);
});

test("the wide end is 8px across and starts at the menu's nearest edge", () => {
  const d = Pointer.wedge(box, { x: 600, y: 160 }, opts);
  const c = corners(d);
  // the man is straight out to the right, so the wide end is on the menu's right edge (tucked 6px in)
  assert.ok(Math.abs(c[0][0] - 244) < 0.2 && Math.abs(c[2][0] - 244) < 0.2, "on the right edge");
  assert.ok(Math.abs(Math.abs(c[0][1] - c[2][1]) - 8) < 0.2, "8px across");
});

test("no pointer when the man is under the menu", () => {
  assert.strictEqual(Pointer.wedge(box, { x: 100, y: 100 }, opts), null);
});

test("no pointer when the man is right beside the menu", () => {
  assert.strictEqual(Pointer.wedge(box, { x: 262, y: 100 }, opts), null);
});

// ---- run ----
const only = process.argv[2] || "";
let pass = 0, fail = 0;
for (const t of tests) {
  if (only && !t.name.includes(only)) continue;
  try { t.run(); pass++; console.log("ok   " + t.name); }
  catch (e) { fail++; console.log("FAIL " + t.name + "\n     " + e.message); }
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
