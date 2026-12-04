// Tests for the rules (js/rules.js). Run with: node tests/rules.test.js
// Optional: node tests/rules.test.js "<words>" runs only the tests whose names contain those words
const assert = require("assert");
const Rules = require("../js/rules.js");
const T = Rules._test;

const tests = [];
function test(name, run) { tests.push({ name, run }); }

// A fresh game with the searchlight pointing away (north-east, over the barracks) so it lights nothing in the way
function game() {
  const st = Rules.newGame(1);
  st.beam = 300;
  return st;
}
// Put a man straight onto a square
function place(st, id, c, r, pace) {
  const m = T.man(st, id);
  m.c = c; m.r = r;
  if (pace) m.pace = pace;
  return m;
}
// Move every other man out of the way, outside the wire
function clearSquad(st, keep) {
  let row = 2;
  st.squad.forEach(m => { if (!keep.includes(m.id)) { m.c = 0; m.r = row++; } });
}

test("the wire only opens at the cut gap", () => {
  const st = game();
  clearSquad(st, ["W"]);
  place(st, "W", 1, 5, "crawl");
  const reach = Rules.reachable(st, T.man(st, "W"));
  assert.ok(!reach.has("3,5") && !reach.has("3,4") && !reach.has("3,6"), "no way through the wire at row 5");
  place(st, "W", 1, 10, "sneak");
  const reach2 = Rules.reachable(st, T.man(st, "W"));
  assert.ok(reach2.has("3,10"), "through the gap");
});

test("a knife from behind is silent: 95%", () => {
  const st = game();
  clearSquad(st, ["K"]);
  place(st, "K", 6, 11, "crawl"); // Sentry 1 is at 6,12 looking south: Kerr is behind him
  const t = Rules.actions(st, "K").knife.find(x => x.id === "1");
  assert.ok(t && t.quiet && t.pct === 95, "even Kerr's +1 can't beat the 95% top");
  st.forcePct = [95];
  const res = Rules.knife(st, "K", "1");
  assert.ok(res.killed);
  assert.strictEqual(T.guard(st, "1").state, "dead");
  assert.strictEqual(st.bodies.length, 1);
  assert.ok(st.guards.every(g => g.state === "calm" || g.state === "dead"), "nobody heard it");
});

test("a knife from the front needs a roll; a miss makes him shout", () => {
  const st = game();
  clearSquad(st, ["W"]);
  place(st, "W", 6, 13, "crawl"); // in front of Sentry 1
  // he'd see Walsh there, so turn him away for the set-up
  const g = T.guard(st, "1");
  g.face = 270;
  place(st, "W", 6, 11);
  g.face = 270; // now facing Walsh (north)
  const t = Rules.actions(st, "W").knife.find(x => x.id === "1");
  assert.ok(t && !t.quiet && t.pct === 75);
  st.forcePct = [76];
  const res = Rules.knife(st, "W", "1");
  assert.ok(!res.killed);
  assert.strictEqual(g.state, "alerted");
});

test("the knife man's +1 makes a front knife 85%", () => {
  const st = game();
  clearSquad(st, ["K"]);
  place(st, "K", 6, 11, "crawl");
  T.guard(st, "1").face = 270;
  assert.strictEqual(Rules.actions(st, "K").knife.find(x => x.id === "1").pct, 85);
  st.forcePct = [85];
  const res = Rules.knife(st, "K", "1");
  assert.ok(res.killed);
});

test("a sneaking step beside a guard is heard: he turns round and spots you on 2+", () => {
  const st = game();
  clearSquad(st, ["W"]);
  place(st, "W", 6, 10, "sneak"); // Sentry 1 at 6,12 looks south
  st.forceDice = [2];
  const res = Rules.moveCommando(st, "W", 6, 11);
  assert.ok(res.ok && res.spotted);
  assert.strictEqual(T.guard(st, "1").state, "alerted");
});

test("crawling up behind a guard is silent", () => {
  const st = game();
  clearSquad(st, ["K"]);
  place(st, "K", 6, 9, "crawl");
  const res = Rules.moveCommando(st, "K", 6, 11);
  assert.ok(res.ok && !res.spotted);
  assert.strictEqual(T.guard(st, "1").state, "calm");
});

test("at mid range a guard sees runners but not sneakers", () => {
  const st = game();
  const g = T.guard(st, "3"); // 14,6 looking west along the HQ front
  assert.ok(!Rules.canSee(st, g, 8, 6, { run: false }));
  assert.ok(Rules.canSee(st, g, 8, 6, { run: true }));
  assert.ok(Rules.canSee(st, g, 12, 6, { run: false }), "close: sees anyone");
});

test("anyone in the lamp light is seen at mid range", () => {
  const st = game();
  const g = T.guard(st, "3");
  g.c = 14; g.r = 11; g.face = 270; // looking north towards the lamp
  assert.ok(Rules.inLamp(st, 12, 8));
  assert.ok(Rules.canSee(st, g, 12, 7, { run: false }) || Rules.canSee(st, g, 13, 7, { run: false }));
});

test("walls and crates block sight", () => {
  const st = game();
  const g = T.guard(st, "2");
  g.c = 12; g.r = 10; g.face = 180; // crates at 10,10 and 9,10 between him and 7,10
  assert.ok(!Rules.canSee(st, g, 7, 10, { run: true }));
});

test("an alerted guard fires in the guards' turn and the alarm goes up", () => {
  const st = game();
  clearSquad(st, []);
  const g = T.guard(st, "3");
  T.alert(st, g, 8, 6, "something");
  Rules.endTurn(st);
  assert.ok(st.alarm);
});

test("silencing an alerted guard before the guards' turn stops the alarm", () => {
  const st = game();
  clearSquad(st, ["W"]);
  const g = T.guard(st, "1");
  g.face = 270;
  place(st, "W", 6, 9, "sneak");
  T.alert(st, g, 6, 9, "Capt. Walsh");
  st.forcePct = [1];
  const res = Rules.shoot(st, "W", "1");
  assert.ok(res.killed);
  // move Walsh back out of sight of anyone else
  place(st, "W", 0, 9);
  st.guards.forEach(x => { if (x.state === "alerted") x.state = "calm"; }); // only the shout's echoes, not the test
  Rules.endTurn(st);
  assert.ok(!st.alarm);
});

test("the dog smells a man two squares away and its handler is alerted", () => {
  const st = game();
  clearSquad(st, ["S"]);
  place(st, "S", 21, 11, "crawl");
  Rules.moveCommando(st, "S", 21, 13);
  assert.strictEqual(T.guard(st, "4").state, "alerted");
});

test("a guard who sees a body is alerted", () => {
  const st = game();
  clearSquad(st, ["K"]);
  place(st, "K", 6, 11, "crawl");
  st.forcePct = [1];
  Rules.knife(st, "K", "1");
  place(st, "K", 0, 13);
  const g2 = T.guard(st, "2");
  g2.c = 6; g2.r = 9; g2.face = 90; // three squares north of the body, looking at it
  T.bodiesCheck(st);
  assert.strictEqual(g2.state, "alerted");
});

test("the searchlight's guard sees anyone in the beam", () => {
  const st = game();
  clearSquad(st, ["W"]);
  place(st, "W", 12, 9, "crawl");
  st.beam = Rules.angleTo({ x: 20, y: 7 }, { x: 12.5, y: 9.5 });
  assert.ok(Rules.inBeam(st, 12, 9));
  const tg = st.guards.find(g => g.tower);
  T.lookAround(st, tg);
  assert.strictEqual(tg.state, "alerted");
});

test("dragging a body means crawling", () => {
  const st = game();
  clearSquad(st, ["K"]);
  place(st, "K", 6, 11, "crawl");
  st.forcePct = [1];
  Rules.knife(st, "K", "1");
  assert.ok(Rules.drag(st, "K"));
  assert.ok(!Rules.setPace(st, "K", "run"));
  const reach = Rules.reachable(st, T.man(st, "K"));
  const far = Math.max(...[...reach.values()].map(n => n.d));
  assert.strictEqual(far, 2);
});

test("a dragged body follows one square behind", () => {
  const st = game();
  clearSquad(st, ["K"]);
  place(st, "K", 6, 11, "crawl");
  st.forcePct = [1];
  Rules.knife(st, "K", "1");
  st.squad.forEach(m => { m.moved = false; });
  Rules.drag(st, "K");
  Rules.moveCommando(st, "K", 6, 13);
  const b = st.bodies[0];
  const d = T.man(st, "K");
  const walked = d.path;
  // the body is on the square Kerr came from on his last step
  assert.deepStrictEqual([b.c, b.r], walked.length > 1 ? walked[walked.length - 2] : [6, 11]);
});

test("guards walk their round two squares a turn", () => {
  const st = game();
  clearSquad(st, []);
  Rules.endTurn(st);
  const g = T.guard(st, "1");
  assert.deepStrictEqual([g.c, g.r], [6, 14]);
  assert.strictEqual(st.round, 2);
});

test("a suspicious guard goes to look, then gives up", () => {
  const st = game();
  clearSquad(st, []);
  const g = T.guard(st, "3");
  T.noise(st, 11.5, 8.5, 8, "a test noise");
  assert.strictEqual(g.state, "suspicious");
  for (let i = 0; i < 6 && g.state === "suspicious"; i++) Rules.endTurn(st);
  assert.strictEqual(g.state, "calm");
});

test("the preview says who would hear and see you", () => {
  const st = game();
  clearSquad(st, ["W"]);
  place(st, "W", 6, 10, "run");
  const p = Rules.previewMove(st, "W", 6, 11);
  assert.ok(p.heard.includes("Sentry 1"));
});

test("the job is done with the papers, the charge set and everyone out", () => {
  const st = game();
  clearSquad(st, ["W"]);
  st.charges.dish = true;
  st.papers = { where: "carried", carrier: "W", c: null, r: null };
  place(st, "W", 2, 10, "crawl");
  Rules.moveCommando(st, "W", 1, 10);
  assert.ok(st.over && st.over.win);
  assert.strictEqual(st.over.rating, "Ghosts");
});

test("the papers fall when their carrier is shot, and can be picked up", () => {
  const st = game();
  clearSquad(st, ["W", "K"]);
  st.papers = { where: "carried", carrier: "W", c: null, r: null };
  place(st, "W", 8, 8);
  st.alarm = true;
  st.forcePct = [1];
  const g = T.guard(st, "3");
  g.c = 8; g.r = 7; g.face = 90; g.state = "hunting";
  // just this guard's shot
  st.guards.forEach(x => { if (x !== g) x.state = "dead"; });
  Rules.endTurn(st);
  assert.ok(!T.man(st, "W").alive);
  assert.strictEqual(st.papers.where, "ground");
});

test("sneaking past a guard at a distance in the dark goes unseen", () => {
  const st = game();
  clearSquad(st, ["D"]);
  place(st, "D", 1, 12, "sneak");
  const res = Rules.moveCommando(st, "D", 3, 11);
  assert.ok(res.ok && !res.spotted);
});

test("two hundred games of random moves run without errors and end sensibly", () => {
  let seed = 3;
  const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
  const pick = list => list[Math.floor(rnd() * list.length)];
  let alarms = 0;
  for (let g = 0; g < 200; g++) {
    const st = Rules.newGame(g + 1);
    for (let turn = 0; turn < 40 && !st.over; turn++) {
      st.squad.forEach(m => {
        if (!m.alive || st.over) return;
        Rules.setPace(st, m.id, pick(["crawl", "sneak", "run"]));
        const cells = [...Rules.reachable(st, m).values()].filter(n => n.d > 0);
        if (cells.length) { const n = pick(cells); Rules.moveCommando(st, m.id, n.c, n.r); }
        const a = Rules.actions(st, m.id);
        if (a.knife.length) Rules.knife(st, m.id, a.knife[0].id);
        else if (a.shoot.length && rnd() < 0.5) Rules.shoot(st, m.id, a.shoot[0].id);
        if (a.stone && rnd() < 0.15) { const cells = Rules.stoneCells(st, m); const c = pick(cells); Rules.throwStone(st, m.id, c[0], c[1]); }
        if (a.overwatch && rnd() < 0.2) Rules.overwatch(st, m.id);
        if (a.freeze && rnd() < 0.1) Rules.freeze(st, m.id);
        if (a.binoculars && rnd() < 0.2) { Rules.binoculars(st, m.id); Rules.forecast(st); }
        if (a.papers) Rules.takePapers(st, m.id);
        if (a.charge) Rules.setCharge(st, m.id);
      });
      Rules.endTurn(st);
      // nobody stands inside anything solid, and no two people share a square
      const spots = new Set();
      st.squad.filter(m => m.alive).concat(st.guards.filter(x => x.state !== "dead" && !x.tower)).forEach(p => {
        assert.ok(!Rules.blocksMove(p.c, p.r), p.name + " is inside something at " + p.c + "," + p.r);
        const k = p.c + "," + p.r;
        assert.ok(!spots.has(k), "two people at " + k);
        spots.add(k);
      });
    }
    if (st.alarm) alarms++;
  }
  assert.ok(alarms > 0, "random play should sometimes raise the alarm");
});

test("a thrown stone makes the guards who hear it go and look there", () => {
  const st = game();
  clearSquad(st, ["K"]);
  place(st, "K", 8, 8, "crawl");
  const g = T.guard(st, "3");
  g.c = 11; g.r = 6;
  const p = Rules.previewStone(st, "K", 12, 7);
  assert.ok(p.heard.includes("Sentry 3"));
  assert.ok(Rules.throwStone(st, "K", 12, 7));
  assert.strictEqual(g.state, "suspicious");
  assert.deepStrictEqual(g.spot, [12, 7]);
  assert.ok(T.man(st, "K").acted);
});

test("a stone can't go further than six squares or onto a roof", () => {
  const st = game();
  clearSquad(st, ["K"]);
  place(st, "K", 4, 9, "crawl");
  assert.ok(!Rules.throwStone(st, "K", 12, 9), "eight squares away");
  assert.ok(!Rules.throwStone(st, "K", 8, 5), "the HQ roof");
});

test("shooting out the lamp makes the yard dark", () => {
  const st = game();
  clearSquad(st, ["D"]);
  place(st, "D", 6, 8, "crawl");
  assert.ok(Rules.actions(st, "D").shoot.some(x => x.id === "lamp"), "the lamp is a target");
  st.forcePct = [1];
  Rules.shoot(st, "D", "lamp");
  assert.ok(!st.lampOn);
  assert.ok(!Rules.inLamp(st, 12, 8));
  st.squad.forEach(m => { m.acted = false; });
  assert.ok(!Rules.actions(st, "D").shoot.some(x => x.id === "lamp"), "nothing left to shoot out");
});

test("a man on overwatch shoots the first guard who walks into his view", () => {
  const st = game();
  clearSquad(st, ["D"]);
  // only Sentry 2, walking south past the radar hut; Drummond waits east of it
  st.guards.forEach(g => { if (g.id !== "2") g.state = "dead"; });
  st.dogs.forEach(dg => { dg.alive = false; });
  place(st, "D", 20, 13, "crawl");
  const g2 = T.guard(st, "2");
  for (let turn = 0; turn < 3 && g2.state !== "dead"; turn++) {
    assert.ok(Rules.overwatch(st, "D"));
    st.forceDice = [6];
    st.forcePct = [1];
    Rules.endTurn(st);
  }
  assert.strictEqual(g2.state, "dead");
  assert.deepStrictEqual([g2.c, g2.r], [14, 13], "shot as he stepped out from behind the hut");
});

test("once the alarm is up, guards hunt where they last saw you, not where you are", () => {
  const st = game();
  clearSquad(st, ["W"]);
  place(st, "W", 0, 3, "crawl"); // in the woods, far from anyone
  st.alarm = true;
  st.guards.forEach(g => { if (g.state !== "dead") g.state = "hunting"; });
  st.leads = { old: { c: 6, r: 3 } };
  st.forceDice = Array(20).fill(6);
  const g1 = T.guard(st, "1");
  const d0 = Math.hypot(g1.c - 6, g1.r - 3);
  Rules.endTurn(st);
  assert.ok(T.man(st, "W").alive, "nobody could see him, so nobody shot him");
  assert.ok(Math.hypot(g1.c - 6, g1.r - 3) < d0, "Sentry 1 went towards the lead");
});

test("dawn: the mission fails if you're not out by the end of the last round", () => {
  const st = game();
  clearSquad(st, []);
  st.round = Rules.D.DAWN_ROUND;
  Rules.endTurn(st);
  assert.ok(st.over && !st.over.win);
  assert.ok(/Dawn/.test(st.over.why));
});

test("as dawn comes the guards see anyone a square further each round", () => {
  const st = game();
  const g = T.guard(st, "3"); // 14,6 looking west
  // five squares off, sneaking in the dark: unseen at night
  assert.ok(!Rules.canSee(st, g, 9, 6, { run: false }));
  st.round = Rules.D.DAWN_ROUND - Rules.D.DAWN_LIGHT_ROUNDS + 2; // two rounds of light: he sees 5 squares
  assert.ok(Rules.canSee(st, g, 9, 6, { run: false }));
});

test("the clock starts at 02:40 and dawn comes at the last round", () => {
  assert.strictEqual(Rules.clock(1), "02:40");
  assert.strictEqual(Rules.clock(2), "02:48");
  assert.strictEqual(Rules.clock(Rules.D.DAWN_ROUND), "05:12");
});

test("freezing: a guard who'd see him has to roll, and a low roll misses him", () => {
  const st = game();
  st.lampOn = false; // no lamp light in the way of the sums
  clearSquad(st, ["K"]);
  place(st, "K", 11, 6, "sneak"); // three squares in front of Sentry 3 at 14,6: he'd see him
  assert.ok(Rules.freeze(st, "K"));
  const d = T.man(st, "K");
  assert.ok(d.moved && d.acted, "freezing takes his whole turn");
  const g = T.guard(st, "3");
  st.forceDice = [3]; // needs 4
  T.lookAround(st, g);
  assert.strictEqual(g.state, "calm");
  // one roll per guard per freeze: looking again doesn't roll again
  st.forceDice = [6];
  T.lookAround(st, g);
  assert.strictEqual(g.state, "calm");
  assert.deepStrictEqual(st.forceDice, [6]);
});

test("freezing: a good roll spots him", () => {
  const st = game();
  st.lampOn = false; // no lamp light in the way of the sums
  clearSquad(st, ["K"]);
  place(st, "K", 12, 6, "sneak"); // two squares in front of Sentry 3: lying flat, still close enough to be seen
  Rules.freeze(st, "K");
  assert.strictEqual(T.man(st, "K").pace, "crawl", "he drops flat to freeze");
  const g = T.guard(st, "3");
  st.forceDice = [5];
  T.lookAround(st, g);
  assert.strictEqual(g.state, "alerted");
});

test("lying flat: a guard sees a crawling man only 2 squares off, not 3; dawn adds a square", () => {
  const st = game();
  st.lampOn = false; // no lamp light in the way
  const g = T.guard(st, "3"); // 14,6 looking west
  // 3 squares off: a sneaker is seen, a crawler isn't
  assert.ok(Rules.canSee(st, g, 11, 6, {}), "sneaking, 3 off: seen");
  assert.ok(!Rules.canSee(st, g, 11, 6, { crawl: true }), "crawling, 3 off: not seen");
  // 2 squares off: both are seen
  assert.ok(Rules.canSee(st, g, 12, 6, { crawl: true }), "crawling, 2 off: seen");
  // at dawn the sky lightens and he sees a crawler a square further
  st.round = 16;
  assert.ok(Rules.canSee(st, g, 11, 6, { crawl: true }), "crawling, 3 off at dawn: seen");
});

test("lying flat: the preview and the move agree a crawl 3 squares off goes unseen", () => {
  const st = game();
  st.lampOn = false; // no lamp light in the way
  clearSquad(st, ["W"]);
  place(st, "W", 11, 8, "crawl"); // crawls up to 11,6, three squares in front of Sentry 3
  const p = Rules.previewMove(st, "W", 11, 6);
  assert.ok(!p.seen.includes("Sentry 3"), "the preview says he isn't seen");
  const res = Rules.moveCommando(st, "W", 11, 6);
  assert.ok(res.ok && !res.spotted, "and he isn't");
  T.lookAround(st, T.guard(st, "3"));
  assert.strictEqual(T.guard(st, "3").state, "calm", "lying there, still unseen");
});

test("freezing: easier to spot close up or lit, harder lying flat; even right beside him a 1 misses him", () => {
  const st = game();
  st.lampOn = false; // no lamp light in the way of the sums
  clearSquad(st, ["K"]);
  const g = T.guard(st, "3");
  place(st, "K", 11, 6, "crawl");
  Rules.freeze(st, "K");
  assert.strictEqual(Rules.freezeNeed(st, g, T.man(st, "K")), 5, "lying flat, three squares off");
  place(st, "K", 12, 6);
  assert.strictEqual(Rules.freezeNeed(st, g, T.man(st, "K")), 3, "two squares off");
  place(st, "K", 13, 6);
  assert.strictEqual(Rules.freezeNeed(st, g, T.man(st, "K")), 3, "right beside him, lying flat: 3+");
  st.forceDice = [2];
  T.lookAround(st, g);
  assert.strictEqual(g.state, "calm", "a 2 misses him");
  T.man(st, "K").pace = "sneak";
  T.man(st, "K").frozenRolls = {};
  assert.strictEqual(Rules.freezeNeed(st, g, T.man(st, "K")), 2, "crouched beside him: 2+");
  st.forceDice = [1];
  T.lookAround(st, g);
  assert.strictEqual(g.state, "calm", "a 1 always fails");
});

test("freezing in the lamp light is riskier", () => {
  const st = game();
  clearSquad(st, ["K"]);
  place(st, "K", 11, 6, "sneak"); // in the lamp's light, three squares from Sentry 3
  Rules.freeze(st, "K");
  assert.strictEqual(Rules.freezeNeed(st, T.guard(st, "3"), T.man(st, "K")), 4, "lit: 4+ even lying flat (5+ in the dark)");
});

test("a frozen man thaws when his next turn starts", () => {
  const st = game();
  clearSquad(st, ["D"]);
  place(st, "D", 1, 12, "crawl");
  Rules.freeze(st, "D");
  Rules.endTurn(st);
  const r = T.man(st, "D");
  assert.ok(!r.frozen && !r.moved && !r.acted);
});

test("binoculars: only the leader has them, and they use his action", () => {
  const st = game();
  assert.ok(!Rules.binoculars(st, "K"), "Kerr has none");
  assert.ok(Rules.binoculars(st, "W"));
  assert.ok(T.man(st, "W").acted);
  assert.ok(!Rules.binoculars(st, "W"), "once a turn");
});

test("binoculars show where the guards near him will go next, without changing the game", () => {
  const st = game();
  assert.deepStrictEqual(Rules.forecast(st), [], "nothing until he looks");
  Rules.binoculars(st, "W"); // Walsh at 1,9
  const before = JSON.stringify(Object.assign({}, st, { rand: null }));
  const f = Rules.forecast(st);
  assert.strictEqual(JSON.stringify(Object.assign({}, st, { rand: null })), before, "the real game is untouched");
  const s1 = f.find(x => x.id === "1");
  assert.deepStrictEqual([s1.c, s1.r], [6, 14], "Sentry 1 will walk two squares south");
  assert.ok(!f.some(x => x.id === "4"), "the dog handler at 18,14 is out of range");
  Rules.endTurn(st);
  assert.deepStrictEqual(Rules.forecast(st), [], "gone next turn");
});

test("chances read as percentages: 4+ is 50%, 6+ is 17%, a sure thing is 100%", () => {
  assert.strictEqual(Rules.chance(4), 50);
  assert.strictEqual(Rules.chance(3), 67);
  assert.strictEqual(Rules.chance(6), 17);
  assert.strictEqual(Rules.chance(1), 100);
  assert.strictEqual(Rules.chance(7), 0);
});

test("every roll's event says what was rolled and what it needed", () => {
  const st = game();
  clearSquad(st, ["W"]);
  place(st, "W", 6, 9, "sneak");
  st.forcePct = [99];
  Rules.shoot(st, "W", "1");
  const miss = st.events.find(e => e.type === "miss");
  // Welrod at 3 squares: 70% - 2 x 10%
  assert.ok(miss && miss.roll === 99 && miss.pct === 50, JSON.stringify(miss));
});

test("a guard's rifle shot is logged with its roll", () => {
  const st = game();
  clearSquad(st, ["W"]);
  place(st, "W", 8, 8);
  st.alarm = true;
  const g = T.guard(st, "3");
  g.c = 8; g.r = 7; g.face = 90; g.state = "hunting";
  st.guards.forEach(x => { if (x !== g) x.state = "dead"; });
  st.forcePct = [99];
  Rules.endTurn(st);
  const shot = st.events.find(e => e.type === "rifle");
  // one square away: 70%
  assert.ok(shot && shot.roll === 99 && shot.pct === 70 && !shot.hit, JSON.stringify(shot));
  assert.ok(st.log.some(l => /rolls 99 \(needs 70 or less\)/.test(l.text)));
});

test("who would hear a noise, without changing anything", () => {
  const st = game();
  const before = JSON.stringify(st.guards);
  assert.ok(Rules.hearers(st, 6, 10, 2).includes("Sentry 1"));
  assert.strictEqual(JSON.stringify(st.guards), before);
});

test("a knife from behind that rolls over 95: he struggles and shouts", () => {
  const st = game();
  clearSquad(st, ["K"]);
  place(st, "K", 6, 11, "crawl");
  st.forcePct = [96];
  const res = Rules.knife(st, "K", "1");
  assert.ok(!res.killed);
  assert.strictEqual(T.guard(st, "1").state, "alerted");
});

test("a frozen man right behind a guard: when the guard feels for him he rolls too", () => {
  const st = game();
  clearSquad(st, ["K"]);
  place(st, "K", 6, 11, "crawl"); // right behind Sentry 1 at 6,12
  Rules.freeze(st, "K");
  st.forceDice = [1, 1, 1, 1, 1, 1, 1, 1];
  Rules.endTurn(st);
  assert.notStrictEqual(T.guard(st, "1").state, "alerted", "a 1: he didn't feel him");
});

test("no kill is ever more than 95%", () => {
  const st = game();
  clearSquad(st, ["K", "S"]);
  place(st, "K", 6, 11, "crawl");
  place(st, "S", 5, 11, "crawl");
  Rules.actions(st, "K").knife.forEach(t => assert.ok(t.pct <= 95));
  Rules.actions(st, "S").shoot.forEach(t => assert.ok(t.pct <= 95));
});

test("moving in view is a roll: a 1 and he misses you", () => {
  const st = game();
  clearSquad(st, ["W"]);
  place(st, "W", 6, 10, "sneak");
  st.forceDice = [1];
  const res = Rules.moveCommando(st, "W", 6, 11);
  assert.ok(res.ok && !res.spotted);
  assert.notStrictEqual(T.guard(st, "1").state, "alerted");
});

test("spotting a moving man: 2+ close up, 4+ further off; the preview gives the chance", () => {
  const st = game();
  clearSquad(st, ["W"]);
  const g = T.guard(st, "3"); // 14,6 looking west
  assert.strictEqual(Rules.moveNeed(st, g, 12, 6), 2);
  assert.strictEqual(Rules.moveNeed(st, g, 8, 6), 4);
  place(st, "W", 8, 8, "run");
  const p = Rules.previewMove(st, "W", 8, 6);
  assert.strictEqual(p.spotChance["Sentry 3"], 50);
});

test("one roll a guard for each move", () => {
  const st = game();
  clearSquad(st, ["W"]);
  place(st, "W", 9, 7, "run"); // runs west along row 7 in front of Sentry 3, mid range
  st.forceDice = [1, 6, 6, 6];
  Rules.moveCommando(st, "W", 5, 7);
  assert.notStrictEqual(T.guard(st, "3").state, "alerted", "he missed him once, and doesn't roll again this move");
});

test("a knife says where the knife man struck from, so the board can show him lunge", () => {
  const st = game();
  clearSquad(st, ["K"]);
  place(st, "K", 6, 11, "crawl");
  st.forcePct = [1];
  Rules.knife(st, "K", "1");
  const e = st.events.find(x => x.type === "knife");
  assert.deepStrictEqual([e.fc, e.fr, e.c, e.r], [6, 11, 6, 12]);
});

test("a knife that fails says so, and where from", () => {
  const st = game();
  clearSquad(st, ["K"]);
  place(st, "K", 6, 11, "crawl");
  T.guard(st, "1").face = 270;
  st.forcePct = [100];
  Rules.knife(st, "K", "1");
  const e = st.events.find(x => x.type === "miss");
  assert.ok(e.knife, "marked as a knife miss");
  assert.deepStrictEqual([e.fc, e.fr], [6, 11]);
});

test("a stone's event says where it was thrown from and where it lands, then its noise", () => {
  const st = game();
  clearSquad(st, ["K"]);
  place(st, "K", 8, 8, "crawl");
  Rules.throwStone(st, "K", 12, 7);
  const i = st.events.findIndex(x => x.type === "stone");
  const e = st.events[i];
  assert.deepStrictEqual([e.fc, e.fr, e.c, e.r], [8, 8, 12, 7]);
  assert.ok(st.events.slice(i + 1).some(x => x.type === "noise"), "the noise ring comes after the throw, so it waits for the landing");
});

test("the guards' turn keeps a step for each guard who moves, for the page to show one at a time", () => {
  const st = game();
  Rules.endTurn(st, { steps: true });
  assert.ok(st.steps.length >= 3, "the patrolling sentries all walk");
  // each step is one guard, in order, with the events so far
  let last = 0;
  st.steps.forEach(s => {
    assert.ok(s.events >= last, "events only add up");
    last = s.events;
    assert.ok(s.events <= st.events.length);
  });
  // in a guard's own step he is where he ends up; the guards after him haven't moved yet
  const first = st.steps[0];
  const him = first.snap.guards.find(g => g.id === first.guard);
  const endHim = st.guards.find(g => g.id === first.guard);
  assert.deepStrictEqual([him.c, him.r], [endHim.c, endHim.r]);
  const later = st.steps[st.steps.length - 1].guard;
  const laterAtFirst = first.snap.guards.find(g => g.id === later);
  const laterStart = game().guards.find(g => g.id === later);
  assert.deepStrictEqual([laterAtFirst.c, laterAtFirst.r], [laterStart.c, laterStart.r], "a later guard hasn't moved yet in the first step");
});

test("without asking for steps, the guards' turn keeps none", () => {
  const st = game();
  Rules.endTurn(st);
  assert.strictEqual(st.steps.length, 0);
});

test("a guard reacts mid-walk: the walk is kept in stages, stopping where he reacts", () => {
  const st = game();
  st.recordSteps = true;
  clearSquad(st, ["W"]);
  place(st, "W", 6, 7, "sneak"); // Sentry 1 at 6,12 looks south; Walsh sneaks up behind him
  const seq = T.man(st, "W").moveSeq;
  st.forceDice = [1, 1, 1, 1];  // he hears but never spots him
  Rules.moveCommando(st, "W", 6, 11);
  assert.ok(st.steps.length >= 2, "he walks up, then Sentry 1 hears him");
  // first he walks up to the square, and the guard hasn't noticed yet
  const walk = st.steps[0];
  const me = walk.snap.squad.find(m => m.id === "W");
  const last = me.path[me.path.length - 1];
  assert.deepStrictEqual([me.c, me.r], last, "he stands where this stage's walk ends");
  assert.ok(me.moveSeq > seq, "a new walk on screen");
  assert.strictEqual(walk.snap.guards.find(g => g.id === "1").state, "calm", "not heard yet");
  // then the guard reacts, with him standing still
  const react = st.steps[1];
  assert.ok(react.snap.guards.find(g => g.id === "1").state !== "calm", "now he reacts");
  assert.deepStrictEqual(react.snap.squad.find(m => m.id === "W").path, []);
  assert.ok(react.events > walk.events, "his reaction's events come with it");
  // the rest of the walk is a later walk
  const end = T.man(st, "W");
  assert.ok(end.moveSeq > me.moveSeq);
  assert.deepStrictEqual([end.c, end.r], [6, 11]);
});

test("a stone is kept in the air first: the guard only turns after it lands", () => {
  const st = game();
  st.recordSteps = true;
  clearSquad(st, ["K"]);
  place(st, "K", 8, 8, "crawl");
  const g = T.guard(st, "3");
  g.c = 11; g.r = 6;
  Rules.throwStone(st, "K", 12, 7);
  assert.strictEqual(st.steps.length, 1);
  assert.strictEqual(st.steps[0].snap.guards.find(x => x.id === "3").state, "calm", "not yet: the stone is in the air");
  assert.strictEqual(g.state, "suspicious", "then he hears it");
});

test("a shot is kept in flight first: the target falls after it", () => {
  const st = game();
  st.recordSteps = true;
  clearSquad(st, ["D"]);
  place(st, "D", 6, 6, "crawl");
  const t = Rules.actions(st, "D").shoot.find(x => x.id === "1");
  assert.ok(t, "Sentry 1 in range");
  st.forcePct = [1];
  Rules.shoot(st, "D", "1");
  assert.strictEqual(st.steps[0].snap.guards.find(x => x.id === "1").state !== "dead", true, "still standing while it flies");
  assert.strictEqual(T.guard(st, "1").state, "dead");
});

test("without recordSteps, orders keep no steps", () => {
  const st = game();
  clearSquad(st, ["K"]);
  place(st, "K", 8, 8, "crawl");
  Rules.throwStone(st, "K", 12, 7);
  assert.ok(!st.steps || st.steps.length === 0);
});

test("every square he can reach is shown at the quietest pace that gets him there", () => {
  const st = game();
  clearSquad(st, ["W"]);
  place(st, "W", 1, 9, "run");
  const m = T.man(st, "W");
  const reach = Rules.reachByPace(st, m);
  // how many steps each square takes, walking (the run reach has every square)
  const steps = Rules.reachable(st, Object.assign({}, m, { pace: "run" }));
  reach.forEach((n, k) => {
    const d = steps.get(k).d;
    const want = d <= 2 ? "crawl" : (d <= 4 ? "sneak" : "run");
    assert.strictEqual(n.pace, want, k + " is " + d + " steps away");
  });
  ["crawl", "sneak", "run"].forEach(p => assert.ok([...reach.values()].some(n => n.pace === p), "some " + p + " squares"));
  assert.strictEqual(m.pace, "run", "looking changes nothing");
});

test("dragging a body, only crawl squares", () => {
  const st = game();
  clearSquad(st, ["W"]);
  place(st, "W", 1, 9, "crawl");
  T.man(st, "W").dragging = "x";
  const reach = Rules.reachByPace(st, T.man(st, "W"));
  assert.ok(reach.size > 0 && [...reach.values()].every(n => n.pace === "crawl"));
});

test("clicking a square walks there at that square's pace; the hover preview changes nothing", () => {
  const st = game();
  clearSquad(st, ["W"]);
  place(st, "W", 1, 9, "run");
  const crawlSpot = [...Rules.reachByPace(st, T.man(st, "W")).values()].find(n => n.pace === "crawl");
  const p = Rules.previewAt(st, "W", crawlSpot.c, crawlSpot.r);
  assert.strictEqual(p.pace, "crawl");
  assert.strictEqual(T.man(st, "W").pace, "run", "the preview changes nothing");
  const res = Rules.moveAt(st, "W", crawlSpot.c, crawlSpot.r);
  assert.ok(res.ok);
  assert.strictEqual(T.man(st, "W").pace, "crawl", "he crawled there");
  assert.strictEqual(Rules.reachByPace(st, T.man(st, "W")).size, 0, "he has moved: nowhere else this turn");
});

// ---- Dragging (v22: why you sometimes can't) ----
// Kerr beside a body, nobody else about
function besideBody() {
  const st = game();
  clearSquad(st, ["K"]);
  place(st, "K", 3, 11, "crawl");
  st.bodies.push({ id: "b9", c: 4, r: 11, kind: "guard", path: [], moveSeq: 0 });
  return st;
}

test("dragging: before he moves it's free, and he can still act", () => {
  const st = besideBody();
  assert.strictEqual(Rules.actions(st, "K").drag, "b9");
  assert.strictEqual(Rules.actions(st, "K").dragForAction, false);
  assert.ok(Rules.drag(st, "K"));
  const d = T.man(st, "K");
  assert.ok(!d.acted && !d.moved, "still his move and his action");
});

test("dragging: after moving it takes his action and gives a second move, crawling", () => {
  const st = besideBody();
  const d = T.man(st, "K");
  d.moved = true;
  const a = Rules.actions(st, "K");
  assert.strictEqual(a.drag, "b9", "he can still take hold");
  assert.strictEqual(a.dragForAction, true);
  assert.ok(Rules.drag(st, "K"));
  assert.ok(d.acted, "it was his action");
  assert.ok(!d.moved, "he can move again");
  assert.strictEqual(d.dragging, "b9");
  // only crawl squares, and the body comes along
  const spots = [...Rules.reachByPace(st, d).values()];
  assert.ok(spots.length && spots.every(s => s.pace === "crawl"), "crawl only");
  assert.ok(Rules.moveAt(st, "K", 1, 11).ok !== false);
  assert.ok(d.moved && d.acted, "then he's done");
  assert.strictEqual(Rules.isDone(d), true);
});

test("dragging: at the end of the move he lets go, and can take hold again next turn", () => {
  const st = besideBody();
  const d = T.man(st, "K");
  assert.ok(Rules.drag(st, "K"));
  const b = st.bodies.find(x => x.id === "b9");
  assert.ok(Rules.moveAt(st, "K", 2, 11).ok !== false);
  assert.strictEqual(d.dragging, null, "let go at the end of the move");
  assert.deepStrictEqual([b.c, b.r], [3, 11], "the body stays one square behind him");
  // still his action left, but not another drag this turn
  const a = Rules.actions(st, "K");
  assert.strictEqual(a.drag, null, "not again this turn");
  assert.strictEqual(a.dragLater, "b9", "the menu says next turn");
  // next turn he can
  st.guards.forEach(g => { g.state = "dead"; });
  st.dogs.forEach(dg => { dg.alive = false; });
  Rules.endTurn(st);
  assert.strictEqual(Rules.actions(st, "K").drag, "b9");
});

test("dragging: moved and acted, the menu says next turn", () => {
  const st = besideBody();
  const d = T.man(st, "K");
  d.moved = true;
  d.acted = true;
  const a = Rules.actions(st, "K");
  assert.strictEqual(a.drag, null);
  assert.strictEqual(a.dragLater, "b9");
});

// ---- Kill chances fall with distance (Steve, v24: percentages, not a die; a knife beats the Welrod) ----
test("kill chances: each gun's chance falls square by square", () => {
  const W = Rules.D.weapons;
  assert.deepStrictEqual([1, 2, 3, 4].map(d => Rules.weaponChance(W.welrod, d)), [70, 60, 50, 40]);
  assert.deepStrictEqual([1, 3, 5].map(d => Rules.weaponChance(W.sten, d)), [80, 64, 48]);
  assert.deepStrictEqual([1, 6, 12].map(d => Rules.weaponChance(W.delisle, d)), [85, 60, 30]);
});

test("kill chances: a knife always beats the Welrod, even point blank", () => {
  const D = Rules.D;
  const ashby = D.squad.find(m => m.id === "W");
  const kerr = D.squad.find(m => m.id === "K");
  const welrodBest = Rules.weaponChance(D.weapons.welrod, 1);
  [ashby, kerr].forEach(m => {
    assert.ok(Rules.knifeChance(m, false) > welrodBest, m.name + " from the front");
    assert.ok(Rules.knifeChance(m, true) > welrodBest, m.name + " from behind");
  });
  assert.strictEqual(Rules.knifeChance(kerr, false), 85, "Kerr's +1 is worth 10%");
});

test("kill chances: never above 95% or below 5%", () => {
  assert.strictEqual(Rules.killChance(120, 0, 1), 95);
  assert.strictEqual(Rules.killChance(50, 20, 10), 5);
});

test("kill chances: a guard's rifle is deadlier close up", () => {
  assert.strictEqual(Rules.rifleChance(1), 70);
  assert.strictEqual(Rules.rifleChance(8), 28);
  assert.ok(Rules.rifleChance(3) > Rules.rifleChance(6));
});

test("kill chances: a shot at a guard further off is listed with a lower chance", () => {
  const st = game();
  clearSquad(st, ["D"]);
  place(st, "D", 6, 9, "crawl"); // Sentry 1 at 6,12: 3 squares
  const near = Rules.actions(st, "D").shoot.find(x => x.id === "1");
  place(st, "D", 6, 5, "crawl"); // 7 squares
  const far = Rules.actions(st, "D").shoot.find(x => x.id === "1");
  assert.ok(near && far, "in range both times");
  assert.ok(near.pct > far.pct, near.pct + " vs " + far.pct);
});

// ---- Walking straight (Steve, v22: no zig-zag unless something is in the way) ----
// A man alone on open ground (the rest of the squad parked out of the way)
function openGround() {
  const st = game();
  clearSquad(st, ["K"]);
  place(st, "K", 3, 9, "run");
  return st;
}

test("walking straight: along a row he stays on the row", () => {
  const st = openGround();
  const path = Rules.pathFrom(Rules.reachable(st, T.man(st, "K")), 7, 9);
  assert.strictEqual(JSON.stringify(path), JSON.stringify([[4, 9], [5, 9], [6, 9], [7, 9]]));
});

test("walking straight: up a column he stays in the column", () => {
  const st = openGround();
  const path = Rules.pathFrom(Rules.reachable(st, T.man(st, "K")), 3, 6);
  assert.strictEqual(JSON.stringify(path), JSON.stringify([[3, 8], [3, 7], [3, 6]]));
});

test("walking straight: a slant keeps close to the line, never more than half a square off", () => {
  const st = openGround();
  const reach = Rules.reachable(st, T.man(st, "K"));
  const [tc, tr] = [7, 11];
  const path = Rules.pathFrom(reach, tc, tr);
  assert.strictEqual(path.length, 4);
  const lx = tc - 3, ly = tr - 9, len = Math.hypot(lx, ly);
  path.forEach(([c, r]) => assert.ok(Math.abs(lx * (r - 9) - ly * (c - 3)) / len <= 0.5, "off the line at " + c + "," + r));
});

test("walking straight: he goes round a guard in the way", () => {
  const st = openGround();
  place(st, "K", 3, 12, "run");
  // Sentry 1 stands at 6,12
  const path = Rules.pathFrom(Rules.reachable(st, T.man(st, "K")), 8, 12);
  assert.ok(!path.some(([c, r]) => c === 6 && r === 12), "not through the guard");
  assert.strictEqual(path.length, 5, "still the shortest way");
});

// ---- Setting the charge (v27: the red frame round the dish shows where) ----
test("the charge: the sapper sets it from any square next to the dish, not from 2 away", () => {
  const D = Rules.D;
  const dish = D.targets[0].cells;
  const cols = dish.map(([c]) => c), rows = dish.map(([, r]) => r);
  const c0 = Math.min(...cols), c1 = Math.max(...cols), r0 = Math.min(...rows), r1 = Math.max(...rows);
  const tryFrom = (c, r) => {
    const st = game();
    clearSquad(st, ["S"]);
    place(st, "S", c, r, "crawl");
    return Rules.actions(st, "S").charge;
  };
  assert.ok(tryFrom(c0 - 1, r0), "beside it, to the west");
  assert.ok(tryFrom(c1 + 1, r1 + 1), "diagonally off a corner");
  assert.ok(!tryFrom(c0 - 2, r0), "two squares off: no");
  assert.ok(!tryFrom(c0, r1 + 2), "two squares south: no");
});

test("the charge: only the sapper carries it", () => {
  const st = game();
  clearSquad(st, ["W"]);
  place(st, "W", Rules.D.targets[0].cells[0][0] - 1, Rules.D.targets[0].cells[0][1], "crawl");
  assert.ok(!Rules.actions(st, "W").charge);
});

// ---- Done for the turn (Steve, v22: his marker, chip and name go grey) ----
test("done: a man is done only once he has moved and acted", () => {
  const st = game();
  const d = T.man(st, "K");
  assert.strictEqual(Rules.isDone(d), false, "ready");
  d.moved = true;
  assert.strictEqual(Rules.isDone(d), false, "moved only: he can still act");
  d.moved = false;
  d.acted = true;
  assert.strictEqual(Rules.isDone(d), false, "acted only: he can still move");
  d.moved = true;
  assert.strictEqual(Rules.isDone(d), true, "moved and acted");
});

test("done: freezing makes him done; a dead man is never done", () => {
  const st = game();
  clearSquad(st, ["K"]);
  assert.ok(Rules.freeze(st, "K"));
  assert.strictEqual(Rules.isDone(T.man(st, "K")), true);
  const a = T.man(st, "W");
  a.moved = a.acted = true;
  a.alive = false;
  assert.strictEqual(Rules.isDone(a), false);
});

test("done: a new turn makes everyone ready again", () => {
  const st = game();
  const d = T.man(st, "K");
  d.moved = d.acted = true;
  Rules.endTurn(st);
  if (d.alive) assert.strictEqual(Rules.isDone(d), false);
});

test("save: a loaded game is the game as it was saved, and plays on", () => {
  const st = game();
  clearSquad(st, ["K"]);
  Rules.moveCommando(st, "K", 3, 10);
  Rules.endTurn(st);
  const text = Rules.saveGame(st);
  const back = Rules.loadGame(text, 7);
  assert.ok(back, "it loads");
  assert.strictEqual(back.round, st.round);
  assert.deepStrictEqual([T.man(back, "K").c, T.man(back, "K").r], [T.man(st, "K").c, T.man(st, "K").r]);
  assert.deepStrictEqual(back.guards.map(g => [g.c, g.r, g.state]), st.guards.map(g => [g.c, g.r, g.state]));
  assert.strictEqual(back.log.length, st.log.length, "the log comes back too");
  assert.deepStrictEqual(back.events, [], "nothing waiting to be shown");
  assert.strictEqual(typeof back.rand, "function", "it has dice");
  Rules.endTurn(back);
  assert.strictEqual(back.round, st.round + 1, "and plays on");
});

test("save: playing on after saving doesn't change the save", () => {
  const st = game();
  const text = Rules.saveGame(st);
  Rules.endTurn(st);
  Rules.endTurn(st);
  assert.strictEqual(Rules.loadGame(text, 1).round, 1);
});

test("save: only in our turn while the raid is on", () => {
  const st = game();
  assert.ok(Rules.canSave(st));
  st.phase = "guards";
  assert.ok(!Rules.canSave(st), "not while the guards move");
  st.phase = "commandos";
  st.over = { win: false, why: "test" };
  assert.ok(!Rules.canSave(st), "not once it's over");
});

test("save: rubbish, an old format or another squad won't load", () => {
  assert.strictEqual(Rules.loadGame("not a save"), null);
  assert.strictEqual(Rules.loadGame(""), null);
  const save = JSON.parse(Rules.saveGame(game()));
  save.format = 0;
  assert.strictEqual(Rules.loadGame(JSON.stringify(save)), null, "old format");
  save.format = 1;
  save.squad = "ADMR";
  assert.strictEqual(Rules.loadGame(JSON.stringify(save)), null, "the squad before the men were renamed");
});

test("save: the dice are fresh on each load, so a retry can go differently", () => {
  const text = Rules.saveGame(game());
  const a = Rules.loadGame(text, 1), b = Rules.loadGame(text, 2);
  const rollsA = [a.rand(), a.rand(), a.rand()], rollsB = [b.rand(), b.rand(), b.rand()];
  assert.notDeepStrictEqual(rollsA, rollsB);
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
