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

test("two boxes that overlap give the shared area; apart they give none", () => {
  const T = Pointer._test;
  assert.strictEqual(T.overlapArea({ left: 0, top: 0, width: 10, height: 10 }, { left: 5, top: 5, width: 10, height: 10 }), 25);
  assert.strictEqual(T.overlapArea({ left: 0, top: 0, width: 10, height: 10 }, { left: 20, top: 0, width: 10, height: 10 }), 0);
});

const board = { width: 1200, height: 700 };
const size = { width: 190, height: 50 };

test("with nothing in the way, a target's bubble goes straight above him, close by", () => {
  const box = Pointer.placeBubble({ x: 600, y: 400 }, size, [], board);
  assert.strictEqual(box.left + box.width / 2, 600, "centred over him");
  assert.ok(box.top + box.height < 400, "above him");
  assert.ok(400 - (box.top + box.height / 2) <= 70, "the nearest spot");
});

test("a bubble moves off another man rather than cover him", () => {
  // a man standing just above the target
  const man = { left: 560, top: 300, width: 80, height: 60 };
  const box = Pointer.placeBubble({ x: 600, y: 400 }, size, [man], board);
  assert.strictEqual(Pointer._test.overlapArea(box, man), 0, "covers nobody");
});

test("a bubble stays on the board, even for a target at the top edge", () => {
  const box = Pointer.placeBubble({ x: 20, y: 10 }, size, [], board);
  assert.ok(box.left >= 8 && box.top >= 8, "inside the top left");
  assert.ok(box.left + box.width <= board.width - 8 && box.top + box.height <= board.height - 8, "inside the bottom right");
});

test("a far-off bubble gets a long pointer reaching right to its target", () => {
  // everything near him is taken, so the bubble goes further out
  const crowd = [{ left: 380, top: 180, width: 440, height: 440 }];
  const box = Pointer.placeBubble({ x: 600, y: 400 }, size, crowd, board);
  assert.strictEqual(Pointer._test.overlapArea(box, crowd[0]), 0);
  const d = Pointer.wedge(box, { x: 600, y: 400 }, opts);
  const tip = corners(d)[1];
  assert.ok(Math.hypot(600 - tip[0], 400 - tip[1]) < 15, "the point is just short of him");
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
