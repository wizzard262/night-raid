// Tests for who holds what and how he stands (Models.kitOfMan, Models.kitOfGuard in js/models.js, Steve v22).
// Run with: node tests/kit.test.js
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

// models.js and data.js are classic page scripts: run them in a sandbox (no three.js needed for the kits)
const sandbox = {};
vm.createContext(sandbox);
["data.js", "levels.js", "models.js"].forEach(file => {
  const code = fs.readFileSync(path.join(__dirname, "..", "js", file), "utf8");
  vm.runInContext(code, sandbox);
});
// the page's globals: Models, and DATA (the map and the squad)
const Models = sandbox.Models;
const D = sandbox.DATA;

const tests = [];
function test(name, run) { tests.push({ name, run }); }

test("each commando holds his own weapon", () => {
  const held = D.squad.map(m => Models.kitOfMan(m).weapon).join(", ");
  assert.strictEqual(held, "welrod, knife, sten, delisle");
});

test("the knife man, with no gun, holds his knife", () => {
  const kerr = D.squad.find(m => m.id === "K");
  assert.strictEqual(Models.kitOfMan(kerr).weapon, "knife");
});

test("every guard holds a Kar98k", () => {
  D.guards.forEach((g, i) => assert.strictEqual(Models.kitOfGuard(g, i).weapon, "kar98k"));
});

test("the dog handler has a hand out for the lead", () => {
  const handler = D.guards.find(g => g.dog);
  assert.strictEqual(Models.kitOfGuard(handler, D.guards.indexOf(handler)).variant, "lead");
});

test("the sentries stand in at least four different ways", () => {
  const poses = new Set(D.guards.map((g, i) => String(Models.kitOfGuard(g, i).variant)));
  assert.ok(poses.size >= 4, "got " + [...poses].join(", "));
});

test("guards side by side never stand the same way", () => {
  for (let i = 1; i < D.guards.length; i++) {
    const a = Models.kitOfGuard(D.guards[i - 1], i - 1).variant;
    const b = Models.kitOfGuard(D.guards[i], i).variant;
    assert.notStrictEqual(a, b, D.guards[i - 1].name + " and " + D.guards[i].name);
  }
});

test("a guard's pose stays the same from turn to turn", () => {
  const g = D.guards[2];
  assert.strictEqual(JSON.stringify(Models.kitOfGuard(g, 2)), JSON.stringify(Models.kitOfGuard(g, 2)));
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
