// Tests for the three levels (js/levels.js) and what levels 2 and 3 bring: the river, doors, weather, disguise,
// the patrol boat and two dogs. Run with: node tests/levels.test.js ["<words>"]
const assert = require("assert");
const Rules = require("../js/rules.js");
const Levels = require("../js/levels.js");
const T = Rules._test;
const D = Rules.D;

const tests = [];
function test(name, run) { tests.push({ name, run }); }

// A fresh game of level n
function game(n) {
  Rules.useLevel(n);
  return Rules.newGame(1);
}
// Put a man straight onto a square
function place(st, id, c, r, pace) {
  const m = T.man(st, id);
  m.c = c; m.r = r;
  if (pace) m.pace = pace;
  return m;
}
// Move every other man out of the way, at the start
function clearSquad(st, keep) {
  st.squad.forEach((m, i) => { if (!keep.includes(m.id)) { m.c = D.starts[i][0]; m.r = D.starts[i][1]; } });
}
// Every square someone can walk to from (c, r), swimming included (ignores who's standing where)
function walkable(c, r, guards) {
  const seen = new Set([c + "," + r]);
  const queue = [[c, r]];
  while (queue.length) {
    const [x, y] = queue.shift();
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const nx = x + dx, ny = y + dy;
        const k = nx + "," + ny;
        if (seen.has(k)) continue;
        if (guards ? Rules.blocksGuard(nx, ny) : Rules.blocksMove(nx, ny)) continue;
        seen.add(k);
        queue.push([nx, ny]);
      }
    }
  }
  return seen;
}

// ---- Every level: a sound map ----
[1, 2, 3].forEach(n => {
  test(`level ${n}: the map is 24 by 16, and the squad starts outside on open ground`, () => {
    game(n);
    D.starts.forEach(([c, r]) => {
      assert.ok(!Rules.blocksMove(c, r), "start " + c + "," + r + " is open");
      assert.ok(Rules.isOutside(c, r), "start " + c + "," + r + " is outside");
    });
    if (n > 1) {
      const lv = Levels.get(n);
      assert.strictEqual(D.trees.concat(D.water, D.walls).every(([c, r]) => c >= 0 && c < 24 && r >= 0 && r < 16), true);
      assert.ok(lv.name && lv.title && lv.brief && lv.opening);
    }
  });

  test(`level ${n}: every guard stands on open ground and can walk his whole round`, () => {
    const st = game(n);
    st.guards.forEach(g => {
      if (g.tower && !g.boat) return;
      if (g.boat) {
        g.route.forEach(([c, r]) => assert.ok(Rules.isWater(c, r), "the boat's round stays on the river at " + c + "," + r));
        return;
      }
      assert.ok(!Rules.blocksGuard(g.c, g.r), g.name + " stands in something at " + g.c + "," + g.r);
      (g.route || []).forEach(([c, r]) => assert.ok(!Rules.blocksGuard(c, r), g.name + "'s round goes through " + c + "," + r));
    });
    st.dogs.forEach(dg => assert.ok(!Rules.blocksGuard(dg.c, dg.r), "a dog starts in something at " + dg.c + "," + dg.r));
  });

  test(`level ${n}: the sapper can reach every target, the papers and the way out`, () => {
    game(n);
    const reach = walkable(D.starts[2][0], D.starts[2][1], false);
    D.targets.forEach(t => {
      const next = t.cells.some(([c, r]) => [-1, 0, 1].some(dx => [-1, 0, 1].some(dy => reach.has((c + dx) + "," + (r + dy)))));
      assert.ok(next, "nobody can get beside " + t.name);
    });
    if (D.hqDoor) assert.ok(reach.has(D.hqDoor.join(",")), "nobody can get to the papers");
    if (D.barracksDoor) assert.ok(!Rules.blocksGuard(D.barracksDoor[0], D.barracksDoor[1]), "the barracks door is open ground");
  });

  test(`level ${n}: two hundred games of random moves run without errors`, () => {
    let seed = 5 + n;
    const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
    const pick = list => list[Math.floor(rnd() * list.length)];
    for (let g = 0; g < 200; g++) {
      const st = game(n);
      st.rand = (() => { let s2 = g + 11; return () => { s2 = (s2 * 9301 + 49297) % 233280; return s2 / 233280; }; })();
      for (let turn = 0; turn < 30 && !st.over; turn++) {
        st.squad.forEach(m => {
          if (!m.alive || st.over) return;
          const spots = [...Rules.reachByPace(st, m).values()];
          if (spots.length) { const s = pick(spots); Rules.moveAt(st, m.id, s.c, s.r); }
          const a = Rules.actions(st, m.id);
          if (a.uniform && rnd() < 0.5) Rules.putOnUniform(st, m.id);
          else if (a.knife.length) Rules.knife(st, m.id, a.knife[0].id);
          else if (a.shoot.length && rnd() < 0.5) Rules.shoot(st, m.id, a.shoot[0].id);
          if (a.stone && rnd() < 0.15) { const cells = Rules.stoneCells(st, m); const c = pick(cells); Rules.throwStone(st, m.id, c[0], c[1]); }
          if (a.freeze && rnd() < 0.1) Rules.freeze(st, m.id);
          if (a.papers) Rules.takePapers(st, m.id);
          if (a.charge) Rules.setCharge(st, m.id);
        });
        Rules.endTurn(st);
        // nobody inside anything solid, no guard in the river, nobody sharing a square
        const taken = new Set();
        st.squad.filter(m => m.alive).concat(st.guards.filter(x => x.state !== "dead" && (!x.tower || x.boat))).forEach(p => {
          assert.ok(!Rules.blocksMove(p.c, p.r), p.name + " is inside something at " + p.c + "," + p.r);
          if (p.state && !p.boat) assert.ok(!Rules.isWater(p.c, p.r), p.name + " walked into the river at " + p.c + "," + p.r);
          const k = p.c + "," + p.r;
          assert.ok(!taken.has(k), "two people at " + k);
          taken.add(k);
        });
      }
    }
  });
});

// ---- A whole raid can be won on each level ----
[1, 2, 3].forEach(n => {
  test(`level ${n}: charges on every target, the papers, everyone out: a win`, () => {
    const st = game(n);
    const sapper = T.man(st, "S");
    D.targets.forEach(t => { st.charges[t.id] = true; });
    if (D.hqDoor) st.papers = { where: "carried", carrier: "S", c: null, r: null };
    // everyone stands outside
    st.squad.forEach((m, i) => { m.c = D.starts[i][0]; m.r = D.starts[i][1]; });
    sapper.moved = false;
    // a move inside the outside area checks the end
    const spot = [...Rules.reachByPace(st, sapper).values()].find(s => Rules.isOutside(s.c, s.r));
    Rules.moveAt(st, "S", spot.c, spot.r);
    assert.ok(st.over && st.over.win, "the raid is won");
    assert.strictEqual(st.over.why, D.winText);
  });
});

test("level 2: no papers, two piers to charge; one charge isn't enough", () => {
  const st = game(2);
  assert.strictEqual(st.papers.where, "none");
  assert.strictEqual(D.targets.length, 2);
  clearSquad(st, ["S"]);
  // beside the west pier, on the bank
  place(st, "S", 9, 5, "sneak");
  const a = Rules.actions(st, "S");
  assert.strictEqual(a.chargeTarget, "west");
  Rules.setCharge(st, "S");
  assert.ok(st.charges.west && !Rules.allCharged(st));
});

test("level 3: three ramps and the firing tables in the bunker", () => {
  const st = game(3);
  assert.strictEqual(st.papers.where, "safe");
  assert.strictEqual(D.targets.length, 3);
  assert.strictEqual(st.dogs.length, 2, "two dog teams");
});

// ---- The river (level 2) ----
test("river: the guards never walk into it; our men can", () => {
  const st = game(2);
  assert.ok(Rules.isWater(11, 3));
  assert.ok(Rules.blocksGuard(11, 3), "a guard can't");
  assert.ok(!Rules.blocksMove(11, 3), "a man can");
  assert.ok(!Rules.isWater(11, 7), "the bridge deck is dry");
});

test("river: wading in ends the walk unless he's swimming (a crawl); in the water he can only swim", () => {
  const st = game(2);
  clearSquad(st, ["K"]);
  const m = place(st, "K", 9, 2, "run");
  const reach = Rules.reachable(st, m);
  assert.ok(reach.has("10,2"), "he can wade in");
  assert.ok(!reach.has("12,2"), "but a runner stops at the edge");
  place(st, "K", 10, 2);
  const spots = [...Rules.reachByPace(st, m).values()];
  assert.ok(spots.length && spots.every(s => s.pace === "crawl"), "in the water: crawl (swim) only");
  assert.ok(spots.some(s => s.c === 12 && s.r === 2), "he swims 2 squares");
});

test("river: a swimmer can't fight, but the sapper can set a charge on a pier from the water", () => {
  const st = game(2);
  clearSquad(st, ["S"]);
  place(st, "S", 11, 5, "crawl");
  const a = Rules.actions(st, "S");
  assert.deepStrictEqual(a.knife, []);
  assert.deepStrictEqual(a.shoot, []);
  assert.strictEqual(a.stone, false);
  assert.strictEqual(a.chargeTarget, "west", "the west pier is beside him");
});

test("river: a swimmer is seen like a man lying flat", () => {
  const st = game(2);
  st.round = 10; // after dusk
  const g = T.guard(st, "1"); // west bridge guard at 9,7
  g.face = 0;                 // looking east, over the water
  // 3 squares off, out of the lamp's light
  assert.ok(Rules.canSee(st, g, 12, 8, { crawl: false }), "a man standing 3 off is seen");
  assert.ok(!Rules.canSee(st, g, 12, 8, { crawl: true }), "a swimmer 3 off isn't");
  clearSquad(st, ["K"]);
  place(st, "K", 12, 9, "sneak");
  assert.ok(Rules.swimming(T.man(st, "K")), "in the river");
});

// ---- The patrol boat (level 2) ----
test("boat: it moves along the river and its light turns all the way round", () => {
  const st = game(2);
  const boat = st.guards.find(g => g.boat);
  const from = [boat.c, boat.r];
  const beam = st.beam;
  Rules.endTurn(st);
  assert.notDeepStrictEqual([boat.c, boat.r], from, "the boat moved");
  assert.ok(Rules.isWater(boat.c, boat.r), "and stayed on the river");
  assert.strictEqual(st.beam, (beam + D.searchlight.step) % 360, "the light turned");
  const light = Rules.lightAt(st);
  assert.deepStrictEqual([light.x, light.y], [boat.c + 0.5, boat.r + 0.5], "the light shines from the boat");
});

// ---- Doors (levels 2 and 3) ----
test("doors: walk through one, it blocks sight, and it creaks for anyone near", () => {
  const st = game(2);
  clearSquad(st, ["K"]);
  assert.ok(Rules.isDoor(16, 6) && Rules.blocksSight(16, 6) && !Rules.blocksMove(16, 6));
  // only the sergeant, just inside the guardhouse door, looking away from it
  const sergeant = T.guard(st, "6");
  st.guards.forEach(g => { if (g !== sergeant) g.state = "dead"; });
  st.dogs.forEach(dg => { dg.alive = false; });
  sergeant.c = 16; sergeant.r = 5; sergeant.face = 270;
  place(st, "K", 16, 8, "crawl");
  const p = Rules.previewMove(st, "K", 16, 6);
  assert.ok(p.door, "the preview says he goes through a door");
  assert.ok(p.heard.includes("Sergeant"), "and who would hear it");
  Rules.moveCommando(st, "K", 16, 6);
  assert.ok(st.events.some(e => e.type === "door"), "the door creaks");
  assert.notStrictEqual(sergeant.state, "calm", "the sergeant inside heard it");
});

test("doors: a guard can't see into a room through the door", () => {
  const st = game(3);
  const g = T.guard(st, "2"); // bunker sentry walking row 10
  g.c = 12; g.r = 11; g.face = 270; // looking north at the door
  assert.ok(!Rules.canSee(st, g, 12, 8, { run: true }), "the door is shut");
});

// ---- Weather ----
test("weather: rain halves how far a sound carries; mist cuts how far the guards see", () => {
  game(3);
  assert.strictEqual(D.weather.noiseScale, 0.5);
  const st3 = Rules.newGame(1);
  // a footstep (1) in the rain carries half a square: only a guard right beside hears it
  const g = T.guard(st3, "2");
  g.c = 10; g.r = 10;
  st3.guards.forEach(x => { if (x !== g) x.state = "dead"; });
  assert.deepStrictEqual(T.noise(st3, 12.5, 10.5, 1, "a footstep"), [], "two squares off: not heard in the rain");
  const st2 = game(2);
  st2.round = 10;
  const ranges = Rules.sightRanges(st2);
  assert.strictEqual(ranges.mid, D.MID - 2, "mist: runners seen 2 squares less far");
  assert.strictEqual(ranges.far, D.FAR - 2);
});

test("weather: at dusk the guards see a square further over the first rounds", () => {
  const st = game(2);
  assert.strictEqual(Rules.sightRanges(st).close, D.CLOSE + 1, "round 1: still light");
  st.round = 4;
  assert.strictEqual(Rules.sightRanges(st).close, D.CLOSE, "round 4: dark");
  assert.strictEqual(Rules.dawnLight(st), 0, "no dawn on the bridge");
});

test("weather: level 1 is a clear night, as before", () => {
  const st = game(1);
  const ranges = Rules.sightRanges(st);
  assert.deepStrictEqual([ranges.close, ranges.mid, ranges.far], [D.CLOSE, D.MID, D.FAR]);
  assert.strictEqual(D.weather.noiseScale, 1);
});

// ---- Disguise ----
test("disguise: take a dead guard's uniform; walking, guards further than 2 off take him for one of theirs", () => {
  const st = game(1);
  clearSquad(st, ["K"]);
  st.lampOn = false;
  // a guard's body beside him
  st.bodies.push({ id: "bx", c: 3, r: 12, kind: "guard", path: [], moveSeq: 0 });
  const m = place(st, "K", 3, 11, "sneak");
  assert.strictEqual(Rules.actions(st, "K").uniform, "bx");
  assert.ok(Rules.putOnUniform(st, "K"));
  assert.ok(m.disguised && m.acted);
  assert.ok(st.bodies[0].stripped, "one uniform a body");
  const g = T.guard(st, "3"); // 14,6 looking west
  assert.ok(!Rules.canSee(st, g, 11, 6, { disguised: true }), "3 off, walking in uniform: not seen");
  assert.ok(Rules.canSee(st, g, 12, 6, { disguised: true }), "2 off: seen for what he is");
});

test("disguise: running, crawling or dragging, the uniform doesn't help; attacking loses it", () => {
  const st = game(1);
  clearSquad(st, ["K"]);
  const m = place(st, "K", 6, 11, "sneak");
  m.disguised = true;
  const g = T.guard(st, "3");
  g.c = 14; g.r = 11; g.face = 180;
  st.lampOn = false;
  // in uniform, walking, 4 off: not spotted
  place(st, "K", 10, 11, "sneak");
  T.lookAround(st, g);
  assert.strictEqual(g.state, "calm");
  // running at mid range: seen like anyone running
  m.pace = "run";
  T.lookAround(st, g);
  assert.strictEqual(g.state, "alerted", "a running man is seen");
  // a knife attack loses it
  const st2 = game(1);
  clearSquad(st2, ["K"]);
  const k = place(st2, "K", 6, 11, "crawl");
  k.disguised = true;
  st2.forcePct = [1];
  Rules.knife(st2, "K", "1");
  assert.strictEqual(k.disguised, false);
});

// ---- Two dogs (level 3) ----
test("dogs: each dog follows its own handler, and either can smell you", () => {
  const st = game(3);
  const [d1, d2] = st.dogs;
  assert.notStrictEqual(d1.handler, d2.handler);
  clearSquad(st, ["K"]);
  place(st, "K", d2.c, d2.r + 2, "crawl");
  Rules.endTurn(st);
  assert.ok(st.log.some(l => /dog smells/.test(l.text)), "the second dog smelled him");
});

test("dogs: a dog can be knifed by its own id, and leaves a body", () => {
  const st = game(3);
  clearSquad(st, ["K"]);
  const dg = st.dogs[1];
  place(st, "K", dg.c, dg.r + 1, "crawl");
  const a = Rules.actions(st, "K");
  assert.ok(a.knife.some(t => t.id === dg.id));
  st.forcePct = [1];
  Rules.knife(st, "K", dg.id);
  assert.strictEqual(dg.alive, false);
  assert.ok(st.bodies.some(b => b.id === "b" + dg.id && b.kind === "dog"));
});

// ---- Saving remembers the level ----
test("save: a save knows its level, and only loads into that level", () => {
  const st = game(2);
  const text = Rules.saveGame(st);
  assert.strictEqual(Rules.savedLevel(text), 2);
  assert.ok(Rules.loadGame(text, 1), "loads into level 2");
  Rules.useLevel(3);
  assert.strictEqual(Rules.loadGame(text, 1), null, "not into level 3");
});

// ---- run ----
const only = process.argv[2] || "";
let pass = 0, fail = 0;
for (const t of tests) {
  if (only && !t.name.includes(only)) continue;
  try { t.run(); pass++; console.log("ok   " + t.name); }
  catch (e) { fail++; console.log("FAIL " + t.name + "\n     " + (e.stack || e.message).split("\n").slice(0, 3).join("\n     ")); }
}
Rules.useLevel(1);
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
