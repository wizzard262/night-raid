// Night Raid: the rules. No drawing and no page, so Node can test them (tests/rules.test.js).
// Turn order (Steve, 2026-11-30): all the commandos go, then all the guards.
var Rules = (function () {
  const D = (typeof DATA !== "undefined") ? DATA : require("./data.js");
  const COLS = D.COLS, ROWS = D.ROWS;

  // The levels (Steve, v32): in the page js/levels.js has already put the level on DATA; in Node it's level 1 to start
  const LV = (typeof Levels !== "undefined") ? Levels : require("./levels.js");
  if (D.level === undefined) LV.apply(D, 1);

  // =====================================================================
  // The map: which squares block sight and which block movement (built again for each level)
  // =====================================================================
  const key = (c, r) => c + "," + r;
  let sightBlock = {};   // squares nobody can see through
  let moveBlock = {};    // squares nobody can walk onto
  let waterAt = {};      // river: our men can swim it, the guards can't walk into it
  let doorAt = {};       // doors: walk through, they block sight, and creak when one of our men opens one

  // Work out which squares block what, from the level's map on DATA
  function buildMap() {
    sightBlock = {};
    moveBlock = {};
    waterAt = {};
    doorAt = {};
    // huts block both
    D.huts.forEach(h => {
      for (let x = h.x; x < h.x + h.w; x++) {
        for (let y = h.y; y < h.y + h.h; y++) sightBlock[key(x, y)] = true;
      }
    });
    // crates, sandbags, trees, the walls of rooms and the targets for the charges block both
    const solid = D.crates.concat(D.sandbags, D.trees, D.walls);
    D.targets.forEach(t => { t.cells.forEach(p => solid.push(p)); });
    solid.forEach(p => { sightBlock[key(p[0], p[1])] = true; });
    Object.keys(sightBlock).forEach(k => { moveBlock[k] = true; });
    // doors block sight only
    D.doors.forEach(p => { doorAt[key(p[0], p[1])] = true; sightBlock[key(p[0], p[1])] = true; });
    // the river
    D.water.forEach(p => { waterAt[key(p[0], p[1])] = true; });
    // the tower's legs and the wire block movement only (you can see through them)
    (D.tower || []).forEach(p => { moveBlock[key(p[0], p[1])] = true; });
    D.wire.forEach(p => { moveBlock[key(p[0], p[1])] = true; });
    // level 1's wire: a fence all round, with the gap the sapper cut
    if (D.fence) {
      const gap = {};
      (D.gap || []).forEach(p => { gap[key(p[0], p[1])] = true; });
      const F = D.fence;
      for (let r = F.y0; r <= F.y1; r++) {
        [F.x0, F.x1].forEach(c => { if (!gap[key(c, r)]) moveBlock[key(c, r)] = true; });
      }
      for (let c = F.x0; c <= F.x1; c++) {
        [F.y0, F.y1].forEach(r => { if (!gap[key(c, r)]) moveBlock[key(c, r)] = true; });
      }
    }
  }
  buildMap();

  // Play level n from now on (Node's tests; the page loads the level from its address instead)
  function useLevel(n) {
    LV.apply(D, n);
    buildMap();
    return D.level;
  }

  const out = (c, r) => c < 0 || r < 0 || c >= COLS || r >= ROWS;
  const blocksSight = (c, r) => out(c, r) || !!sightBlock[key(c, r)];
  const blocksMove = (c, r) => out(c, r) || !!moveBlock[key(c, r)];
  const isWater = (c, r) => !!waterAt[key(c, r)];
  const isDoor = (c, r) => !!doorAt[key(c, r)];
  // the guards keep out of the river as well
  const blocksGuard = (c, r) => blocksMove(c, r) || isWater(c, r);
  const isOutside = (c, r) => c <= D.outsideX;

  // =====================================================================
  // Geometry
  // =====================================================================
  const centre = (c, r) => ({ x: c + 0.5, y: r + 0.5 });
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const cheb = (a, b) => Math.max(Math.abs(a.c - b.c), Math.abs(a.r - b.r));
  const angleTo = (a, b) => (Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI + 360) % 360;

  // The smaller angle between two headings
  function angDiff(a, b) {
    const d = Math.abs(a - b) % 360;
    return d > 180 ? 360 - d : d;
  }

  // Can a line from a to b pass without crossing anything solid?
  function los(a, b) {
    const d = dist(a, b);
    const steps = Math.max(1, Math.ceil(d / 0.1));
    const startCell = key(Math.floor(a.x), Math.floor(a.y));
    const endCell = key(Math.floor(b.x), Math.floor(b.y));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const k = key(Math.floor(a.x + (b.x - a.x) * t), Math.floor(a.y + (b.y - a.y) * t));
      if (k === startCell || k === endCell) continue;
      if (sightBlock[k]) return false;
    }
    return true;
  }

  // Where a guard looks from: the middle of his square, or the top of the tower
  function eye(g) {
    // the patrol boat's crew look from the boat (level 2)
    if (g.boat) return centre(g.c, g.r);
    if (g.tower) return { x: D.searchlight.x, y: D.searchlight.y };
    return centre(g.c, g.r);
  }

  // Where the searchlight shines from: the tower, or the patrol boat wherever it is now (null: no searchlight)
  function lightAt(st) {
    if (!D.searchlight) return null;
    // the boat's light moves with the boat
    if (D.searchlight.boat) {
      const boat = st.guards.find(g => g.boat);
      return boat ? centre(boat.c, boat.r) : null;
    }
    return { x: D.searchlight.x, y: D.searchlight.y };
  }

  // =====================================================================
  // A new game
  // =====================================================================
  function makeRng(seed) {
    let s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Turns a route's corners into every square along it
  function expandRoute(points) {
    if (!points) return null;
    const cells = [points[0].slice()];
    for (let i = 1; i < points.length; i++) {
      let [c, r] = points[i - 1];
      const [tc, tr] = points[i];
      while (c !== tc || r !== tr) {
        c += Math.sign(tc - c);
        r += Math.sign(tr - r);
        cells.push([c, r]);
      }
    }
    return cells;
  }

  function newGame(seed) {
    const st = {
      round: 1,
      phase: "commandos",
      alarm: false,
      over: null,
      log: [],
      events: [],
      tick: 0,
      rand: makeRng(seed === undefined ? Date.now() : seed),
      forceDice: [],
      forcePct: [],      // tests: the next kill rolls (1-100)
      level: D.level,
      beam: D.searchlight ? D.searchlight.start : 0,
      beamDir: 1,
      reinforced: 0,
      kills: 0,
      bodies: [],
      // the papers wait in the safe, on a level that has them (where "none" on one that doesn't)
      papers: { where: D.hqDoor ? "safe" : "none", carrier: null, c: null, r: null },
      charges: {},        // the targets with a charge set on them: target id -> true
      lampOn: !!D.lamp,
      leads: {},          // once the alarm is up: where the guards last saw or heard someone
      guards: D.guards.map(g => ({
        id: g.id, name: g.name, c: g.c, r: g.r, face: g.face,
        tower: !!g.tower, boat: !!g.boat, dog: !!g.dog, turns: g.turns || null, ti: 0,
        route: expandRoute(g.route), pi: 0, dir: 1,
        state: "calm", spot: null, look: 0, path: [], moveSeq: 0
      })),
      // each dog handler's dog trots behind him (level 3 has two)
      dogs: D.guards.filter(g => g.dog).map(g => ({ id: "dog" + g.id, handler: g.id, c: g.dogAt[0], r: g.dogAt[1], alive: true, path: [], moveSeq: 0, barkedTick: -1 })),
      squad: D.squad.map(m => ({
        id: m.id, name: m.name, role: m.role, weapon: m.weapon, knife: m.knife || 0, charge: !!m.charge, binoculars: !!m.binoculars,
        c: m.c, r: m.r, pace: "sneak", moved: false, acted: false, alive: true,
        dragging: null, draggedThisTurn: false, overwatch: false, frozen: false, frozenRolls: {}, moveRolls: {}, path: [], moveSeq: 0, face: 0,
        disguised: false
      }))
    };
    say(st, "Round 1. " + D.opening, "info");
    return st;
  }

  // =====================================================================
  // Small helpers
  // =====================================================================
  function say(st, text, kind) { st.log.push({ round: st.round, text, kind: kind || "info" }); }
  function event(st, e) { st.events.push(e); }
  const man = (st, id) => st.squad.find(m => m.id === id);
  const guard = (st, id) => st.guards.find(g => g.id === id);
  const towerGuard = st => st.guards.find(g => g.tower);
  const living = st => st.guards.filter(g => g.state !== "dead");
  const paceOf = m => D.paces[m.dragging ? "crawl" : m.pace];
  // A dog by its id ("dog4"), and the living dogs
  const dogOf = (st, id) => st.dogs.find(d => d.id === id);
  const livingDogs = st => st.dogs.filter(d => d.alive);
  // Is he in the river (level 2)? A swimmer only crawls, is as hard to see as a man lying flat, and can't fight
  const swimming = m => isWater(m.c, m.r);
  // Lying flat for the guards' eyes: crawling, frozen, dragging a body, or swimming
  const flatNow = m => paceOf(m) === D.paces.crawl || swimming(m);
  // In a German uniform and walking (not running or lying flat): only seen for what he is close up (Steve, v32)
  const disguisedNow = m => !!m.disguised && !m.dragging && m.pace === "sneak" && !swimming(m);
  // How far a sound carries in this level's weather: heavy rain halves it (Steve, v32)
  const carries = radius => radius * D.weather.noiseScale;

  function roll(st) {
    if (st.forceDice.length) return st.forceDice.shift();
    return 1 + Math.floor(st.rand() * 6);
  }

  // A kill roll: 1-100, it works on the chance or less (Steve, v24)
  function rollPct(st) {
    if (st.forcePct && st.forcePct.length) return st.forcePct.shift();
    return 1 + Math.floor(st.rand() * 100);
  }

  // The chance (%) to kill from `d` squares away: `close` one square off, `drop` less each square further,
  // never above PCT_MAX or below PCT_MIN
  function killChance(close, drop, d) {
    const squares = Math.max(1, Math.round(d));
    const pct = close - drop * (squares - 1);
    return Math.max(D.PCT_MIN, Math.min(D.PCT_MAX, pct));
  }

  // A silenced weapon's chance from `d` squares away
  const weaponChance = (w, d) => killChance(w.close, w.drop, d);

  // A knife's chance: from behind (silent) or from the front, plus the man's knife skill
  function knifeChance(m, behind) {
    const base = behind ? D.KNIFE_BEHIND : D.KNIFE_FRONT;
    return killChance(base + (m.knife || 0) * D.KNIFE_SKILL, 0, 1);
  }

  // A guard's rifle shot at a man `d` squares away
  const rifleChance = d => killChance(D.ENEMY_CLOSE, D.ENEMY_DROP, d);

  // How a kill roll reads in the log: "37 (needs 75 or less)"
  const pctText = (die, pct) => die + " (needs " + pct + " or less)";

  // Is a square taken by somebody (other than `ignore`)?
  function occupied(st, c, r, ignore) {
    // (the tower guard is up his tower; the patrol boat takes its square of river)
    if (st.guards.some(g => g !== ignore && g.state !== "dead" && (!g.tower || g.boat) && g.c === c && g.r === r)) return true;
    if (st.dogs.some(d => d.alive && d !== ignore && d.c === c && d.r === r)) return true;
    if (st.squad.some(m => m !== ignore && m.alive && m.c === c && m.r === r)) return true;
    return false;
  }

  // =====================================================================
  // Light and sight
  // =====================================================================
  // In the lamp's light (until somebody shoots it out)
  function inLamp(st, c, r) {
    if (!st.lampOn || !D.lamp) return false;
    return dist(centre(c, r), D.lamp) <= D.lamp.r;
  }

  function inBeam(st, c, r) {
    // no searchlight on this level, or its crew are dead
    const from = lightAt(st);
    if (!from) return false;
    const crew = st.guards.find(g => g.tower);
    if (!crew || crew.state === "dead") return false;
    const L = { x: from.x, y: from.y, half: D.searchlight.half, range: D.searchlight.range };
    const p = centre(c, r);
    const d = dist(L, p);
    if (d > L.range || d < 0.5) return false;
    // a little extra width so a square half in the beam counts
    const tol = L.half + Math.atan(0.5 / d) * 90 / Math.PI;
    if (angDiff(angleTo(L, p), st.beam) > tol) return false;
    return los(L, p);
  }

  const isLit = (st, c, r) => inLamp(st, c, r) || inBeam(st, c, r);

  // How light the sky is: 0 all night, then 1 more each round over the last few before dawn
  function dawnLight(st) {
    // a level that ends before dawn (the bridge) never lightens
    if (!D.dawn) return 0;
    return Math.max(0, st.round - (D.DAWN_ROUND - D.DAWN_LIGHT_ROUNDS));
  }

  // How light it still is at dusk (level 2): a square more over the first rounds, then dark (Steve, v32)
  function duskLight(st) {
    return st.round <= D.weather.duskRounds ? 1 : 0;
  }

  // How far the guards see in this level's weather and light: close (anyone), mid (runners and lit men), far (lit men)
  function sightRanges(st) {
    const light = dawnLight(st) + duskLight(st);
    return {
      close: D.CLOSE + light,
      crawl: D.CRAWL_CLOSE + light,
      disguise: D.DISGUISE_CLOSE,
      mid: D.MID - D.weather.midCut,
      far: D.FAR - D.weather.farCut
    };
  }

  // The time on the clock at the start of a round, as "03:04"
  function clock(round) {
    const mins = (D.START_TIME + (round - 1) * D.ROUND_MINUTES) % 1440;
    return String(Math.floor(mins / 60)).padStart(2, "0") + ":" + String(mins % 60).padStart(2, "0");
  }

  // How close a guard sees anyone: 3 squares, 2 if he's lying flat (Steve, v29), plus the dawn or dusk light
  function closeRange(st, opts) {
    const ranges = sightRanges(st);
    // a crawling man is only seen this close
    return opts.crawl ? ranges.crawl : ranges.close;
  }

  // Can guard g see the square (c, r)? opts.run: the man there is running; opts.crawl: he's lying flat;
  // opts.disguised: he's walking in a German uniform; opts.body: it's a body
  function canSee(st, g, c, r, opts) {
    opts = opts || {};
    if (g.state === "dead") return false;
    const t = centre(c, r);
    const e = eye(g);

    // the tower guard watches his searchlight's beam
    const ranges = sightRanges(st);
    // a man in a German uniform, walking, further off than this, is taken for one of their own
    if (opts.disguised && dist(e, t) > ranges.disguise + 0.5) return false;
    if (g.tower) {
      if (inBeam(st, c, r)) return true;
      if (st.alarm) return dist(e, t) <= ranges.mid + 0.5 && los(e, t);
      return false;
    }

    const d = dist(e, t);
    if (d < 0.01) return true;
    if (angDiff(angleTo(e, t), g.face) > D.SIGHT_HALF) return false;
    if (!los(e, t)) return false;
    // close up he sees anyone (a man lying flat only closer still); as dawn comes, a square further each round
    if (d <= closeRange(st, opts) + 0.5) return true;
    const lit = isLit(st, c, r);
    if (d <= ranges.mid + 0.5) return lit || st.alarm || (!!opts.run && !opts.body);
    return lit && d <= ranges.far + 0.5;
  }

  // =====================================================================
  // Noise, suspicion and alerts
  // =====================================================================

  // A sound at (x, y) carrying `radius` squares (half that through a wall; half again in heavy rain)
  function noise(st, x, y, radius, what, skip) {
    const src = { x, y };
    const heard = living(st).filter(g => {
      if (g === skip) return false;
      let reach = carries(radius) + 0.5;
      if (!los(src, eye(g))) reach = reach / 2;
      return dist(src, eye(g)) <= reach;
    });
    if (radius > 0) event(st, { type: "noise", x, y, radius });
    // once the alarm is up, a sound tells the hunters where to look
    if (st.alarm && heard.length) st.leads.noise = { c: Math.floor(x), r: Math.floor(y) };
    heard.forEach(g => suspect(st, g, Math.floor(x), Math.floor(y), what));
    return heard.map(g => g.name);
  }

  // A guard heard something: he turns to look at once, and goes to look in his turn
  function suspect(st, g, c, r, what, saw) {
    if (st.alarm || g.state === "alerted" || g.state === "dead") return;
    const was = g.state;
    g.state = "suspicious";
    g.spot = [c, r];
    g.look = D.LOOK_TURNS;
    if (!g.tower && (g.c !== c || g.r !== r)) g.face = angleTo(eye(g), centre(c, r));
    if (was !== "suspicious") {
      say(st, g.name + (saw ? " saw " : " heard ") + what + " and turns to look.", "warn");
      event(st, { type: "suspicious", c: g.c, r: g.r });
    }
    lookAround(st, g);
  }

  // A guard saw a man or a body: he shouts, and fires his rifle in his next turn
  function alert(st, g, c, r, what) {
    if (st.alarm || g.state === "alerted" || g.state === "dead") return;
    g.state = "alerted";
    g.spot = [c, r];
    if (!g.tower && (g.c !== c || g.r !== r)) g.face = angleTo(eye(g), centre(c, r));
    say(st, g.name + " spotted " + what + "! He shouts.", "bad");
    event(st, { type: "alert", c: g.c, r: g.r, tower: g.tower });
    const e = eye(g);
    noise(st, e.x, e.y, D.SHOUT, "a shout", g);
  }

  // The chance of rolling `need` or more on one die, as a whole percentage (4+ is 50)
  function chance(need) {
    const n = Math.max(1, Math.min(7, need));
    return Math.round((7 - n) / 6 * 100);
  }

  // Who would hear a sound of `radius` squares from square (c, r)? Changes nothing.
  function hearers(st, c, r, radius) {
    const p = centre(c, r);
    return living(st).filter(g => {
      let reach = carries(radius) + 0.5;
      if (!los(p, eye(g))) reach /= 2;
      return dist(p, eye(g)) <= reach;
    }).map(g => g.name);
  }

  // What a guard would need to roll to spot a frozen man (null: no roll, he simply sees him or not)
  function freezeNeed(st, g, m) {
    if (!m.frozen) return null;
    let need = D.FREEZE_SPOT;
    if (isLit(st, m.c, m.r)) need -= 1;
    if (dist(eye(g), centre(m.c, m.r)) <= D.FREEZE_CLOSE + 0.5) need -= 2;
    if (m.pace === "crawl" || swimming(m)) need += 1;
    return needOf(need);
  }

  // Does guard g spot man m now? A frozen man gets a roll, once a guard for each freeze, unless he's right beside him
  function spots(st, g, m) {
    // lying flat (crawling, frozen, dragging or swimming) he's only seen close up; in a German uniform, walking, only
    // closer still
    if (!canSee(st, g, m.c, m.r, sightOpts(m))) return false;
    if (st.moving === m.id) return movingRoll(st, g, m);
    if (!m.frozen) return true;
    return frozenRoll(st, g, m);
  }

  // How a guard's eyes take a man as he is now: running, lying flat, or walking in a German uniform
  function sightOpts(m) {
    return { run: m.pace === "run" && !m.frozen && !swimming(m), crawl: flatNow(m), disguised: disguisedNow(m) };
  }

  // What a guard needs to spot a man moving into (c, r) that he can see: close up 2+, further off 4+
  function moveNeed(st, g, c, r) {
    const close = dist(eye(g), centre(c, r)) <= sightRanges(st).close + 0.5;
    return needOf(close ? D.SEEN_CLOSE : D.SEEN_FAR);
  }

  // A guard's roll to spot a man on the move, once a guard for each move
  function movingRoll(st, g, m) {
    const done = m.moveRolls[g.id];
    if (done !== undefined) return done;
    const need = moveNeed(st, g, m.c, m.r);
    const die = roll(st);
    const seen = die >= need;
    m.moveRolls[g.id] = seen;
    if (seen) {
      event(st, { type: "spotted", c: m.c, r: m.r, roll: die, need });
    } else {
      say(st, g.name + " glances " + m.name + "'s way and misses him (rolled " + die + ", needed " + need + ").", "good");
      event(st, { type: "unseen", c: m.c, r: m.r, roll: die, need });
    }
    return seen;
  }

  // A guard's roll to spot a frozen man, once a guard for each freeze
  function frozenRoll(st, g, m) {
    const done = m.frozenRolls[g.id];
    if (done !== undefined) return done;
    const need = freezeNeed(st, g, m);
    const die = roll(st);
    const seen = die >= need;
    m.frozenRolls[g.id] = seen;
    if (!seen) {
      say(st, g.name + " looks right at " + m.name + ", frozen still, and doesn't see him (rolled " + die + ", needed " + need + ").", "good");
      event(st, { type: "unseen", c: m.c, r: m.r, roll: die, need });
    } else {
      event(st, { type: "spotted", c: m.c, r: m.r, roll: die, need });
      say(st, g.name + " rolls " + die + " (needed " + need + "): he makes out " + m.name + " in the dark.", "bad");
    }
    return seen;
  }

  // What can this guard see right now?
  function lookAround(st, g) {
    if (g.state === "dead" || st.alarm) return;
    for (const m of st.squad) {
      if (!m.alive) continue;
      if (spots(st, g, m)) {
        alert(st, g, m.c, m.r, m.name);
        return;
      }
    }
    for (const b of st.bodies) {
      if (canSee(st, g, b.c, b.r, { body: true })) {
        alert(st, g, b.c, b.r, "a body");
        return;
      }
    }
  }

  // Every guard checks for bodies
  function bodiesCheck(st) {
    living(st).forEach(g => {
      if (g.state === "alerted") return;
      for (const b of st.bodies) {
        if (canSee(st, g, b.c, b.r, { body: true })) { alert(st, g, b.c, b.r, "a body"); return; }
      }
    });
  }

  // Each dog smells anyone close, in any direction (even in a German uniform)
  function dogCheck(st) {
    livingDogs(st).forEach(dg => {
      const p = centre(dg.c, dg.r);
      const m = st.squad.find(x => x.alive && dist(p, centre(x.c, x.r)) <= D.SMELL + 0.5);
      if (m) bark(st, m, dg);
    });
  }

  // A dog barks at a man it smells (or that went for it): its handler is alerted, and others hear the barking
  function bark(st, m, dg) {
    if (dg.barkedTick === st.tick) return;
    dg.barkedTick = st.tick;
    say(st, "The dog smells " + m.name + " and barks!", "bad");
    if (st.alarm) st.leads[m.id] = { c: m.c, r: m.r };
    event(st, { type: "bark", c: dg.c, r: dg.r });
    const handler = guard(st, dg.handler);
    if (handler && handler.state !== "dead") alert(st, handler, m.c, m.r, m.name + " (the dog found him)");
    const p = centre(dg.c, dg.r);
    noise(st, p.x, p.y, D.BARK, "the dog barking", handler);
  }

  function raiseAlarm(st, why) {
    if (st.alarm) return;
    // what every alerted guard saw is where the hunt starts
    living(st).forEach(g => { if (g.state === "alerted" && g.spot) st.leads["spot" + g.id] = { c: g.spot[0], r: g.spot[1] }; });
    st.alarm = true;
    st.alarmRound = st.round;
    say(st, "ALARM! " + why, "bad");
    event(st, { type: "alarm" });
    living(st).forEach(g => { g.state = "hunting"; });
  }

  // =====================================================================
  // The commandos: moving
  // =====================================================================

  // Every square a man can reach this turn: Map of "c,r" -> { d, prev }.
  // The river (level 2): he can wade in at any pace, but once in the water he only goes on swimming, which is a crawl;
  // and not with a body
  function reachable(st, m) {
    const steps = paceOf(m).sq;
    const crawling = paceOf(m) === D.paces.crawl;
    const seen = new Map();
    seen.set(key(m.c, m.r), { c: m.c, r: m.r, d: 0, prev: null });
    const queue = [[m.c, m.r]];
    while (queue.length) {
      const [c, r] = queue.shift();
      const here = seen.get(key(c, r));
      if (here.d >= steps) continue;
      // in the water, only a swimmer (a crawl) goes any further
      if (isWater(c, r) && !crawling) continue;
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          if (!dx && !dy) continue;
          const nc = c + dx, nr = r + dy;
          if (seen.has(key(nc, nr))) continue;
          if (blocksMove(nc, nr) || occupied(st, nc, nr, m)) continue;
          // no swimming with a body
          if (m.dragging && isWater(nc, nr)) continue;
          // no squeezing diagonally between two solid squares
          if (dx && dy && blocksMove(c + dx, r) && blocksMove(c, r + dy)) continue;
          seen.set(key(nc, nr), { c: nc, r: nr, d: here.d + 1, prev: key(c, r) });
          queue.push([nc, nr]);
        }
      }
    }
    return seen;
  }

  // The squares walked to get to (c, r), not counting the start: the straightest of the shortest ways there
  function pathFrom(reach, c, r) {
    const end = reach.get(key(c, r));
    if (!end) return [];
    // the start is the square he was on (no step before it)
    const start = [...reach.values()].find(n => !n.prev);
    // how many steps each square is from the start
    const stepsTo = (nc, nr) => {
      const n = reach.get(key(nc, nr));
      return n ? n.d : -1;
    };
    return straightest(stepsTo, start.c, start.r, c, r);
  }

  // Of all the shortest ways from (sc, sr) to (tc, tr), the one that keeps closest to the straight line between them,
  // so a man walks straight unless something is in the way (Steve, v22: no zig-zagging).
  // stepsTo(c, r): how many steps that square is from the start (-1 if it can't be reached).
  // Works back from the end: each step goes to a square one step nearer the start, the one nearest the line.
  function straightest(stepsTo, sc, sr, tc, tr) {
    const path = [];
    // the line from start to end, for measuring how far off it a square is
    const lx = tc - sc, ly = tr - sr;
    const len = Math.hypot(lx, ly) || 1;
    const offLine = (c, r) => Math.abs(lx * (r - sr) - ly * (c - sc)) / len;
    let c = tc, r = tr;
    let d = stepsTo(c, r);
    while (d > 0) {
      path.unshift([c, r]);
      let best = null;
      let bestOff = Infinity;
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          if (!dx && !dy) continue;
          const pc = c + dx, pr = r + dy;
          // only a square one step nearer the start
          if (stepsTo(pc, pr) !== d - 1) continue;
          // no squeezing diagonally between two solid squares
          if (dx && dy && blocksMove(c + dx, r) && blocksMove(c, r + dy)) continue;
          // the one nearest the line (a straight step wins a tie with a diagonal)
          const off = offLine(pc, pr) + (dx && dy ? 0.001 : 0);
          if (off < bestOff) { best = [pc, pr]; bestOff = off; }
        }
      }
      if (!best) break;
      [c, r] = best;
      d -= 1;
    }
    return path;
  }

  function canMove(st, m) {
    return !!m && m.alive && !m.moved && st.phase === "commandos" && !st.over;
  }

  // What would happen walking to (c, r)? For the hover preview; changes nothing.
  function previewMove(st, id, c, r) {
    const m = man(st, id);
    if (!canMove(st, m)) return null;
    const reach = reachable(st, m);
    const node = reach.get(key(c, r));
    if (!node || node.d === 0) return null;
    const path = pathFrom(reach, c, r);
    const pace = paceOf(m);
    const heard = new Set(), seen = new Set(), spotChance = {};
    let smelled = false;
    let door = false;
    for (const [sc, sr] of path) {
      const p = centre(sc, sr);
      // his footsteps, and a door creaking as he opens it
      const sound = Math.max(pace.noise, isDoor(sc, sr) ? D.DOOR_NOISE : 0);
      if (isDoor(sc, sr)) door = true;
      // how the guards' eyes take him on this square (lying flat in the water, walking in a uniform)
      const how = { run: pace === D.paces.run && !isWater(sc, sr), crawl: pace === D.paces.crawl || isWater(sc, sr), disguised: !!m.disguised && pace === D.paces.sneak && !m.dragging && !isWater(sc, sr) };
      living(st).forEach(g => {
        if (sound > 0) {
          let reachN = carries(sound) + 0.5;
          if (!los(p, eye(g))) reachN /= 2;
          if (dist(p, eye(g)) <= reachN) heard.add(g.name);
        }
        if (canSee(st, g, sc, sr, how)) {
          seen.add(g.name);
          const p2 = chance(moveNeed(st, g, sc, sr));
          spotChance[g.name] = Math.max(spotChance[g.name] || 0, p2);
        }
      });
      if (livingDogs(st).some(dg => dist(p, centre(dg.c, dg.r)) <= D.SMELL + 0.5)) smelled = true;
    }
    return { path, steps: path.length, noise: pace.noise, heard: [...heard], seen: [...seen], spotChance, smelled, outside: isOutside(c, r), lit: isLit(st, c, r), door, swim: isWater(c, r) };
  }

  function setPace(st, id, pace) {
    const m = man(st, id);
    if (!canMove(st, m) || !D.paces[pace]) return false;
    if (m.dragging && pace !== "crawl") return false;
    m.pace = pace;
    return true;
  }

  // =====================================================================
  // Pace by square (Steve, 2026-11-30, v19): no pace to pick first; every square he can reach is shown in the
  // colour of the quietest pace that gets him there (crawl, then sneak, then run), and clicking it goes at that pace
  // =====================================================================
  const PACE_ORDER = ["crawl", "sneak", "run"];

  // Do something with the man at a pace for a moment, then put his pace back
  function withPace(m, pace, fn) {
    const was = m.pace;
    m.pace = pace;
    try { return fn(); } finally { m.pace = was; }
  }

  // Every square he can reach this turn, each with the quietest pace that gets there: key "c,r" -> { c, r, pace }
  function reachByPace(st, m) {
    const out = new Map();
    if (!canMove(st, m)) return out;
    // dragging a body, or swimming: crawl only
    const paces = m.dragging || swimming(m) ? ["crawl"] : PACE_ORDER;
    paces.forEach(pace => {
      const reach = withPace(m, pace, () => reachable(st, m));
      reach.forEach((node, k) => {
        if (node.d === 0 || out.has(k)) return;
        out.set(k, { c: node.c, r: node.r, pace });
      });
    });
    return out;
  }

  // The quietest pace that gets him to (c, r) this turn, or null
  function paceFor(st, id, c, r) {
    const m = man(st, id);
    const spot = reachByPace(st, m).get(key(c, r));
    return spot ? spot.pace : null;
  }

  // What would happen walking to (c, r) at the pace that square is shown in; changes nothing
  function previewAt(st, id, c, r) {
    const pace = paceFor(st, id, c, r);
    if (!pace) return null;
    const m = man(st, id);
    const p = withPace(m, pace, () => previewMove(st, id, c, r));
    if (p) p.pace = pace;
    return p;
  }

  // Walk to (c, r) at the pace that square is shown in
  function moveAt(st, id, c, r) {
    const pace = paceFor(st, id, c, r);
    if (!pace) return { ok: false };
    const m = man(st, id);
    m.pace = pace;
    return moveCommando(st, id, c, r);
  }

  // After each square walked: noise, then who sees or smells him
  function afterStep(st, m) {
    const pace = paceOf(m);
    const p = centre(m.c, m.r);
    // who was already alerted before this step
    const before = new Set(living(st).filter(g => g.state === "alerted").map(g => g.id));
    if (pace.noise > 0) noise(st, p.x, p.y, pace.noise, m.pace === "run" ? "running feet" : (swimming(m) ? "a splash" : "a footstep"));
    // a door creaks as he opens it (Steve, v32)
    if (isDoor(m.c, m.r)) {
      event(st, { type: "door", c: m.c, r: m.r });
      noise(st, p.x, p.y, D.DOOR_NOISE, "a door creak");
    }
    living(st).forEach(g => {
      if (st.alarm || g.state === "alerted") return;
      if (spots(st, g, m)) alert(st, g, m.c, m.r, m.name);
    });
    // spotted: a guard newly alerted on his square (by turning to a footstep, or seeing him walk into view)
    const seen = living(st).some(g => g.state === "alerted" && !before.has(g.id) && g.spot && g.spot[0] === m.c && g.spot[1] === m.r);
    dogCheck(st);
    bodiesCheck(st);
    return seen;
  }

  function moveCommando(st, id, c, r) {
    const m = man(st, id);
    if (!canMove(st, m)) return { ok: false };
    const reach = reachable(st, m);
    const node = reach.get(key(c, r));
    if (!node || node.d === 0) return { ok: false };
    const path = pathFrom(reach, c, r);
    st.tick++;
    const walked = [];
    const body = m.dragging ? st.bodies.find(b => b.id === m.dragging) : null;
    if (body) body.path = [];
    let spotted = false;
    // for the page: he walks in stages, stopping wherever a guard reacts, so the reaction shows there and then
    const firstSeq = m.moveSeq;
    let stages = 0;
    if (st.recordSteps && !st.steps) st.steps = [];
    let stageFrom = 0;
    // while he moves, each guard who could see him rolls once to spot him
    st.moving = m.id;
    m.moveRolls = {};
    for (const [sc, sr] of path) {
      const pc = m.c, pr = m.r;
      m.face = angleTo(centre(pc, pr), centre(sc, sr));
      m.c = sc;
      m.r = sr;
      walked.push([sc, sr]);
      // a dragged body comes along one square behind
      if (body) {
        body.c = pc;
        body.r = pr;
        body.path.push([pc, pr]);
      }
      // the game as he steps onto the square, before anyone notices (only kept if someone does)
      const eventsBefore = st.events.length;
      const before = st.recordSteps && !body ? snapshot(st) : null;
      const seen = afterStep(st, m) && !st.alarm;
      // a guard reacted on this square (anything more than his footsteps): two stages here, so on screen he walks
      // up to the square first, and only then does the guard react
      const reacted = st.events.slice(eventsBefore).some(e => e.type !== "noise" && e.type !== "door");
      if (reacted && before) {
        stages++;
        const stagePath = walked.slice(stageFrom);
        const stageSeq = firstSeq + stages;
        // he walks to here
        const me = before.squad.find(x => x.id === m.id);
        me.path = stagePath;
        me.moveSeq = stageSeq;
        st.steps.push({ events: eventsBefore, snap: before });
        // then the guard reacts (he stays put)
        checkpoint(st, snap => {
          const still = snap.squad.find(x => x.id === m.id);
          still.path = [];
          still.moveSeq = stageSeq;
        });
        stageFrom = walked.length;
      }
      if (seen) { spotted = true; break; }
    }
    st.moving = null;
    m.moved = true;
    // the rest of his walk after the last stage (all of it, if nobody reacted)
    m.path = walked.slice(stageFrom);
    m.moveSeq = firstSeq + stages + 1;
    if (body) body.moveSeq++;
    // he lets go of the body at the end of the move; he can take hold of it again next turn (Steve, v28)
    if (body) {
      m.dragging = null;
      m.draggedThisTurn = true;
      say(st, m.name + " leaves the body there. He can drag it again next turn.", "info");
    }
    if (spotted) say(st, m.name + " is spotted and freezes.", "bad");
    checkEnd(st);
    return { ok: true, spotted };
  }

  // =====================================================================
  // The commandos: actions (one a turn)
  // =====================================================================
  const canAct = (st, m) => !!m && m.alive && !m.acted && st.phase === "commandos" && !st.over;
  // A man who has moved and acted is done for this turn (Steve, v22: his marker, chip and name go grey)
  const isDone = m => !!m && m.alive && !!m.moved && !!m.acted;

  // Who a man could knife from where he stands
  // Every roll can fail: a 1 always does (Steve, 2026-11-30)
  const needOf = n => Math.max(2, Math.min(6, n));

  // Who a man could knife from where he stands, and his chance (%). From behind a guard who isn't alerted: silent,
  // 95% (a miss and he struggles); otherwise 75% (Kerr 85%). Always better than the Welrod (Steve, v24)
  function knifeTargets(st, m) {
    const list = [];
    const front = knifeChance(m, false);
    living(st).forEach(g => {
      if (g.tower || cheb(g, m) > 1) return;
      const behind = angDiff(angleTo(eye(g), centre(m.c, m.r)), g.face) > D.SIGHT_HALF;
      const quiet = behind && g.state !== "alerted" && !st.alarm;
      list.push({ id: g.id, name: g.name, quiet, pct: quiet ? knifeChance(m, true) : front, behind });
    });
    livingDogs(st).forEach(dg => { if (cheb(dg, m) <= 1) list.push({ id: dg.id, name: "the dog", quiet: false, pct: front, behind: false }); });
    return list;
  }

  // Who a man could shoot with his silenced weapon
  function shootTargets(st, m) {
    const w = D.weapons[m.weapon];
    if (!w) return [];
    const from = centre(m.c, m.r);
    const list = [];
    living(st).forEach(g => {
      const d = dist(from, eye(g));
      if (d > w.range + 0.5 || !los(from, eye(g))) return;
      list.push({ id: g.id, name: g.name, pct: weaponChance(w, d), range: Math.round(d) });
    });
    livingDogs(st).forEach(dg => {
      const p = centre(dg.c, dg.r);
      const d = dist(from, p);
      if (d <= w.range + 0.5 && los(from, p)) list.push({ id: dg.id, name: "the dog", pct: weaponChance(w, d), range: Math.round(d) });
    });
    // the lamp: shoot it out and the yard goes dark
    if (st.lampOn && D.lamp) {
      const lp = { x: D.lamp.x, y: D.lamp.y };
      const d = dist(from, lp);
      if (d <= w.range + 0.5 && los(from, lp)) list.push({ id: "lamp", name: "the lamp", pct: weaponChance(w, d), range: Math.round(d), lamp: true });
    }
    return list;
  }

  // Everything the man can do now, for the page's buttons
  function actions(st, id) {
    const m = man(st, id);
    const none = { knife: [], shoot: [], papers: false, charge: false, drag: null, drop: false, can: false, stone: false, overwatch: false, freeze: false, binoculars: false, uniform: null };
    if (!m || !m.alive || st.over || st.phase !== "commandos") return none;
    const act = canAct(st, m);
    // in the river he can't fight, throw or pick anything up; the sapper can still set a charge on a pier
    const wet = swimming(m);
    const dry = act && !wet;
    const atDoor = !!D.hqDoor && m.c === D.hqDoor[0] && m.r === D.hqDoor[1];
    const onPapers = st.papers.where === "ground" && st.papers.c === m.c && st.papers.r === m.r;
    // the first target beside him without a charge on it yet
    const target = chargeTargetBy(st, m);
    const body = wet ? null : st.bodies.find(b => cheb(b, m) <= 1 && !st.squad.some(o => o.dragging === b.id));
    // a guard's body beside him whose uniform nobody has taken yet (Steve, v32)
    const uniform = dry && !m.disguised && !m.dragging ? st.bodies.find(b => b.kind === "guard" && !b.stripped && cheb(b, m) <= 1) : null;
    return {
      can: act,
      knife: dry ? knifeTargets(st, m) : [],
      shoot: dry ? shootTargets(st, m) : [],
      papers: dry && ((atDoor && st.papers.where === "safe") || onPapers),
      charge: act && m.charge && !!target,
      chargeTarget: act && m.charge && target ? target.id : null,
      uniform: uniform ? uniform.id : null,
      // take hold of a body: free before he moves; once he has moved it takes his action instead,
      // and gives him a second move, crawling with it (Steve, v22)
      // once a turn: after a drag he leaves the body and can take hold again next turn (Steve, v28)
      drag: !m.dragging && !m.draggedThisTurn && body && (!m.moved || act) ? body.id : null,
      dragForAction: !m.dragging && !m.draggedThisTurn && !!body && m.moved && act,
      // a body beside him but he can't take hold this turn (dragged already, or moved and acted): the menu says next turn
      dragLater: !m.dragging && body && (m.draggedThisTurn || (m.moved && !act)) ? body.id : null,
      drop: !!m.dragging,
      stone: dry,
      overwatch: dry && !!m.weapon,
      freeze: act && !m.moved && !m.dragging,
      binoculars: dry && m.binoculars
    };
  }

  // The first target beside the man (one square all round it) that has no charge on it yet, or null
  function chargeTargetBy(st, m) {
    return D.targets.find(t => !st.charges[t.id] && t.cells.some(([c, r]) => Math.max(Math.abs(c - m.c), Math.abs(r - m.r)) <= 1)) || null;
  }

  // Have all the targets got a charge on them?
  const allCharged = st => D.targets.every(t => st.charges[t.id]);

  // He did something no German soldier would: the uniform fools nobody any more (Steve, v32)
  function unmask(st, m) {
    if (!m.disguised) return;
    m.disguised = false;
    say(st, m.name + "'s disguise is no use now.", "warn");
  }

  // Put on a dead guard's uniform: his action; guards further than 2 squares off take him for one of their own
  // while he walks, until he attacks, drags a body, sets a charge or takes the papers
  function putOnUniform(st, id) {
    const m = man(st, id);
    const a = actions(st, id);
    if (!a.uniform) return false;
    const body = st.bodies.find(b => b.id === a.uniform);
    st.tick++;
    m.acted = true;
    m.disguised = true;
    body.stripped = true;
    say(st, m.name + " puts on the dead guard's greatcoat and helmet. Walking, he passes for one of them further than " + D.DISGUISE_CLOSE + " squares off.", "good");
    event(st, { type: "uniform", c: m.c, r: m.r });
    return true;
  }

  function killGuard(st, g) {
    g.state = "dead";
    st.kills++;
    if (!g.tower) st.bodies.push({ id: "b" + g.id, c: g.c, r: g.r, kind: "guard", path: [], moveSeq: 0 });
  }

  function killDog(st, dg) {
    dg.alive = false;
    st.kills++;
    st.bodies.push({ id: "b" + dg.id, c: dg.c, r: dg.r, kind: "dog", path: [], moveSeq: 0 });
  }

  function killCommando(st, m, by) {
    m.alive = false;
    m.dragging = null;
    m.disguised = false;
    st.bodies.push({ id: "b" + m.id, c: m.c, r: m.r, kind: "commando", path: [], moveSeq: 0 });
    if (st.papers.where === "carried" && st.papers.carrier === m.id) {
      st.papers = { where: "ground", carrier: null, c: m.c, r: m.r };
      say(st, "The papers fall where " + m.name + " lies.", "bad");
    }
    say(st, by + " shoots " + m.name + ". He's dead.", "bad");
    event(st, { type: "dead", c: m.c, r: m.r });
  }

  function knife(st, id, targetId) {
    const m = man(st, id);
    if (!canAct(st, m)) return { ok: false };
    const t = knifeTargets(st, m).find(x => x.id === targetId);
    if (!t) return { ok: false };
    st.tick++;
    m.acted = true;
    unmask(st, m);
    const dg = dogOf(st, targetId);
    const victim = dg || guard(st, targetId);
    m.face = angleTo(centre(m.c, m.r), centre(victim.c, victim.r));
    const die = rollPct(st);
    if (t.quiet && die <= t.pct) {
      killGuard(st, victim);
      say(st, m.name + " rolls " + pctText(die, t.pct) + " and knifes " + t.name + " from behind. Not a sound.", "good");
      event(st, { type: "knife", c: victim.c, r: victim.r, fc: m.c, fr: m.r, silent: true, roll: die, pct: t.pct });
      bodiesCheck(st);
      checkEnd(st);
      return { ok: true, killed: true, roll: die };
    }
    if (die <= t.pct) {
      if (dg) killDog(st, dg); else killGuard(st, victim);
      say(st, m.name + " rolls " + pctText(die, t.pct) + " and knifes " + t.name + ". A short scuffle.", "good");
      event(st, { type: "knife", c: victim.c, r: victim.r, fc: m.c, fr: m.r, silent: false, roll: die, pct: t.pct });
      checkpoint(st);
      const p = centre(m.c, m.r);
      noise(st, p.x, p.y, D.SCUFFLE, "a scuffle");
      bodiesCheck(st);
      checkEnd(st);
      return { ok: true, killed: true, roll: die };
    }
    say(st, m.name + " rolls " + pctText(die, t.pct) + ". " + t.name + " fights him off!", "bad");
    event(st, { type: "miss", c: victim.c, r: victim.r, fc: m.c, fr: m.r, knife: true, roll: die, pct: t.pct });
    checkpoint(st);
    if (dg) bark(st, m, dg); else alert(st, victim, m.c, m.r, m.name);
    return { ok: true, killed: false, roll: die };
  }

  function shoot(st, id, targetId) {
    const m = man(st, id);
    if (!canAct(st, m)) return { ok: false };
    const t = shootTargets(st, m).find(x => x.id === targetId);
    if (!t) return { ok: false };
    const w = D.weapons[m.weapon];
    st.tick++;
    m.acted = true;
    unmask(st, m);
    if (targetId === "lamp") return shootLamp(st, m, w, t);
    const dg = dogOf(st, targetId);
    const victim = dg || guard(st, targetId);
    const vp = dg ? centre(victim.c, victim.r) : eye(victim);
    m.face = angleTo(centre(m.c, m.r), vp);
    const die = rollPct(st);
    const p = centre(m.c, m.r);
    event(st, { type: "shot", weapon: m.weapon, c: m.c, r: m.r, tc: Math.floor(vp.x), tr: Math.floor(vp.y) });
    checkpoint(st);
    if (die <= t.pct) {
      if (dg) killDog(st, dg); else killGuard(st, victim);
      say(st, m.name + " fires the " + w.name + ": " + pctText(die, t.pct) + ", " + t.name + " drops.", "good");
      event(st, { type: "kill", c: Math.floor(vp.x), r: Math.floor(vp.y), roll: die, pct: t.pct });
      noise(st, p.x, p.y, w.noise, "a muffled shot");
      bodiesCheck(st);
      checkEnd(st);
      return { ok: true, killed: true, roll: die };
    }
    say(st, m.name + " fires the " + w.name + ": " + pctText(die, t.pct) + ". Missed!", "bad");
    event(st, { type: "miss", c: Math.floor(vp.x), r: Math.floor(vp.y), roll: die, pct: t.pct });
    if (dg) bark(st, m, dg); else alert(st, victim, m.c, m.r, m.name + " shooting at him");
    noise(st, p.x, p.y, w.noise, "a muffled shot");
    return { ok: true, killed: false, roll: die };
  }

  // Shooting out the lamp: the glass breaks (a small noise there), and guards who can see it go dark turn to look
  function shootLamp(st, m, w, t) {
    const die = rollPct(st);
    const p = centre(m.c, m.r);
    const lc = Math.floor(D.lamp.x), lr = Math.floor(D.lamp.y);
    m.face = angleTo(p, D.lamp);
    event(st, { type: "shot", weapon: m.weapon, c: m.c, r: m.r, tc: lc, tr: lr });
    checkpoint(st);
    if (die > t.pct) {
      say(st, m.name + " fires at the lamp: " + pctText(die, t.pct) + ". Missed.", "bad");
      event(st, { type: "miss", c: lc, r: lr, roll: die, pct: t.pct });
      noise(st, p.x, p.y, w.noise, "a muffled shot");
      return { ok: true, killed: false, roll: die };
    }
    st.lampOn = false;
    say(st, m.name + " shoots out the lamp: " + pctText(die, t.pct) + ". The yard goes dark.", "good");
    event(st, { type: "lampout", c: lc, r: lr, roll: die, pct: t.pct });
    noise(st, D.lamp.x, D.lamp.y, D.LAMP_NOISE, "breaking glass");
    noise(st, p.x, p.y, w.noise, "a muffled shot");
    // anyone watching the lamp sees it go out
    living(st).forEach(g => {
      if (g.tower || g.state !== "calm") return;
      const e = eye(g), d = dist(e, D.lamp);
      if (d <= D.MID + 0.5 && los(e, D.lamp) && angDiff(angleTo(e, D.lamp), g.face) <= D.SIGHT_HALF) suspect(st, g, lc, lr, "the lamp go out", true);
    });
    return { ok: true, killed: false, roll: die, lamp: true };
  }

  // Where a man can throw a stone: within range, onto open ground or a roof-free square
  function stoneCells(st, m) {
    const cells = [];
    const from = centre(m.c, m.r);
    for (let c = 0; c < COLS; c++) {
      for (let r = 0; r < ROWS; r++) {
        if (c === m.c && r === m.r) continue;
        if (sightBlock[key(c, r)]) continue;
        if (dist(from, centre(c, r)) <= D.STONE_RANGE + 0.5) cells.push([c, r]);
      }
    }
    return cells;
  }

  // Who would hear a stone land on (c, r)? For the hover preview; changes nothing.
  function previewStone(st, id, c, r) {
    const m = man(st, id);
    if (!canAct(st, m) || !stoneCells(st, m).some(([x, y]) => x === c && y === r)) return null;
    const p = centre(c, r);
    const heard = living(st).filter(g => {
      let reach = D.STONE_NOISE + 0.5;
      if (!los(p, eye(g))) reach /= 2;
      return dist(p, eye(g)) <= reach;
    }).map(g => g.name);
    return { heard, noise: D.STONE_NOISE };
  }

  // Throw a stone: it clatters where it lands, and the guards who hear it go to look there
  function throwStone(st, id, c, r) {
    const m = man(st, id);
    if (!canAct(st, m) || !stoneCells(st, m).some(([x, y]) => x === c && y === r)) return false;
    st.tick++;
    m.acted = true;
    m.face = angleTo(centre(m.c, m.r), centre(c, r));
    say(st, m.name + " throws a stone.", "info");
    event(st, { type: "stone", c, r, fc: m.c, fr: m.r });
    checkpoint(st);
    const p = centre(c, r);
    noise(st, p.x, p.y, D.STONE_NOISE, "a stone clatter");
    checkEnd(st);
    return true;
  }

  // Freeze: he stays dead still for his whole turn (no move, no action) and hopes a guard who looks his way misses him
  function freeze(st, id) {
    const m = man(st, id);
    if (!actions(st, id).freeze) return false;
    m.frozen = true;
    m.frozenRolls = {};
    // he drops flat and keeps still (lying flat makes him harder to spot)
    if (!m.dragging) m.pace = "crawl";
    m.moved = true;
    m.acted = true;
    say(st, m.name + " freezes where he is.", "info");
    event(st, { type: "freeze", c: m.c, r: m.r });
    return true;
  }

  // Overwatch: he waits, gun up, and fires at the first guard who walks into his range and view in the guards' turn
  function overwatch(st, id) {
    const m = man(st, id);
    if (!actions(st, id).overwatch) return false;
    m.acted = true;
    m.overwatch = true;
    say(st, m.name + " waits on overwatch, his " + D.weapons[m.weapon].name + " ready.", "info");
    event(st, { type: "overwatch", c: m.c, r: m.r });
    return true;
  }

  // Can a man on overwatch see this guard, within his gun's range?
  function watches(m, g) {
    const w = D.weapons[m.weapon];
    const from = centre(m.c, m.r);
    return dist(from, eye(g)) <= w.range + 0.5 && los(from, eye(g));
  }

  // A guard has just stepped: anyone on overwatch who couldn't see him before, and can now, fires
  function overwatchCheck(st, g, before) {
    for (const m of st.squad) {
      if (!m.alive || !m.overwatch || g.state === "dead") continue;
      if (before.has(m.id) || !watches(m, g)) continue;
      m.overwatch = false;
      const w = D.weapons[m.weapon];
      const d = dist(centre(m.c, m.r), eye(g));
      const pct = weaponChance(w, d);
      const die = rollPct(st);
      const p = centre(m.c, m.r);
      m.face = angleTo(p, eye(g));
      event(st, { type: "shot", weapon: m.weapon, c: m.c, r: m.r, tc: g.c, tr: g.r });
      if (die <= pct) {
        killGuard(st, g);
        say(st, m.name + " fires from overwatch: " + pctText(die, pct) + ", " + g.name + " drops.", "good");
        event(st, { type: "kill", c: g.c, r: g.r, roll: die, pct });
      } else {
        say(st, m.name + " fires from overwatch: " + pctText(die, pct) + ". Missed!", "bad");
        event(st, { type: "miss", c: g.c, r: g.r, roll: die, pct });
        alert(st, g, m.c, m.r, m.name + " shooting at him");
      }
      noise(st, p.x, p.y, w.noise, "a muffled shot");
    }
  }

  function takePapers(st, id) {
    const m = man(st, id);
    if (!actions(st, id).papers) return false;
    st.tick++;
    m.acted = true;
    unmask(st, m);
    const fromSafe = st.papers.where === "safe";
    st.papers = { where: "carried", carrier: m.id, c: null, r: null };
    if (fromSafe) {
      say(st, m.name + " opens the safe and takes " + D.papersName + ".", "good");
      const p = centre(m.c, m.r);
      noise(st, p.x, p.y, D.PAPERS_NOISE, "the safe door");
    } else {
      say(st, m.name + " picks up the papers.", "good");
    }
    event(st, { type: "papers", c: m.c, r: m.r });
    return true;
  }

  function setCharge(st, id) {
    const m = man(st, id);
    if (!actions(st, id).charge) return false;
    const target = chargeTargetBy(st, m);
    st.tick++;
    m.acted = true;
    unmask(st, m);
    st.charges[target.id] = true;
    const more = D.targets.filter(t => !st.charges[t.id]).length;
    say(st, m.name + " sets a charge on " + target.name + "." + (more ? " " + more + " still to do." : " It all goes off when you're clear."), "good");
    event(st, { type: "charge", c: m.c, r: m.r });
    return true;
  }

  function drag(st, id) {
    const m = man(st, id);
    const a = actions(st, id);
    if (!a.drag) return false;
    m.dragging = a.drag;
    m.pace = "crawl";
    unmask(st, m);
    // after moving: it's his action, and he gets a second move, a crawl with the body (Steve, v22)
    if (a.dragForAction) {
      m.acted = true;
      m.moved = false;
      say(st, m.name + " takes hold of a body instead of acting, and can crawl with it.", "info");
      return true;
    }
    say(st, m.name + " takes hold of a body. He can only crawl with it.", "info");
    return true;
  }

  function drop(st, id) {
    const m = man(st, id);
    if (!m || !m.dragging) return false;
    m.dragging = null;
    say(st, m.name + " lets go of the body.", "info");
    return true;
  }

  // =====================================================================
  // The guards' turn
  // =====================================================================

  // A path for a guard to (tc, tr), or next to it when `near`, at most `max` squares
  function guardPath(st, g, tc, tr, max, near) {
    const goal = (c, r) => near ? Math.max(Math.abs(c - tc), Math.abs(r - tr)) <= 1 : (c === tc && r === tr);
    if (goal(g.c, g.r)) return [];
    // how many steps each square is from him, out until the goal is found
    const seen = new Map();
    seen.set(key(g.c, g.r), 0);
    const queue = [[g.c, g.r]];
    let found = null;
    while (queue.length && !found) {
      const [c, r] = queue.shift();
      for (let dx = -1; dx <= 1 && !found; dx++) {
        for (let dy = -1; dy <= 1 && !found; dy++) {
          if (!dx && !dy) continue;
          const nc = c + dx, nr = r + dy;
          if (seen.has(key(nc, nr)) || blocksGuard(nc, nr) || occupied(st, nc, nr, g)) continue;
          if (dx && dy && blocksGuard(c + dx, r) && blocksGuard(c, r + dy)) continue;
          seen.set(key(nc, nr), seen.get(key(c, r)) + 1);
          if (goal(nc, nr)) found = [nc, nr];
          queue.push([nc, nr]);
        }
      }
    }
    if (!found) return [];
    // the straightest way there, like the commandos (every square nearer him than the goal is in the map by now)
    const stepsTo = (c, r) => (seen.has(key(c, r)) ? seen.get(key(c, r)) : -1);
    const path = straightest(stepsTo, g.c, g.r, found[0], found[1]);
    return path.slice(0, max);
  }

  // Walk a guard along squares, looking as he goes; the dog trots behind its handler.
  // Returns how many squares he walked.
  function walk(st, g, cells) {
    let n = 0;
    for (const [c, r] of cells) {
      if (occupied(st, c, r, g)) break;
      // who on overwatch can see him before this step
      const before = new Set(st.squad.filter(m => m.alive && m.overwatch && watches(m, g)).map(m => m.id));
      const pc = g.c, pr = g.r;
      g.face = angleTo(centre(pc, pr), centre(c, r));
      g.c = c;
      g.r = r;
      g.path.push([c, r]);
      n++;
      // his dog trots behind him
      const dg = g.dog ? st.dogs.find(d => d.handler === g.id && d.alive) : null;
      if (dg) {
        dg.c = pc;
        dg.r = pr;
        dg.path.push([pc, pr]);
      }
      overwatchCheck(st, g, before);
      if (g.state === "dead") break;
      if (st.alarm) continue;
      const was = g.state;
      lookAround(st, g);
      dogCheck(st);
      if (g.state === "alerted" && was !== "alerted") break;
    }
    return n;
  }

  function patrol(st, g) {
    // a guard who stands still turns between his headings
    if (g.turns) {
      g.ti = (g.ti + 1) % g.turns.length;
      g.face = g.turns[g.ti];
      lookAround(st, g);
      return;
    }
    if (!g.route || g.route.length < 2) { lookAround(st, g); return; }

    // off his round (he went to look at something): walk back to it first
    const home = g.route[g.pi];
    if (g.c !== home[0] || g.r !== home[1]) {
      walk(st, g, guardPath(st, g, home[0], home[1], D.GUARD_WALK, false));
      return;
    }

    // along the round, turning back at each end
    const steps = [], idx = [], dirs = [];
    let pi = g.pi, dir = g.dir;
    for (let k = 0; k < D.GUARD_WALK; k++) {
      let ni = pi + dir;
      if (ni < 0 || ni >= g.route.length) { dir = -dir; ni = pi + dir; }
      steps.push(g.route[ni]);
      idx.push(ni);
      dirs.push(dir);
      pi = ni;
    }
    const n = walk(st, g, steps);
    if (n > 0) {
      g.pi = idx[n - 1];
      g.dir = dirs[n - 1];
    }
  }

  function investigate(st, g) {
    const [sc, sr] = g.spot;
    if (Math.max(Math.abs(g.c - sc), Math.abs(g.r - sr)) <= 1) {
      // he's there: he looks about, a quarter turn a time
      g.face = (g.face + 90) % 360;
      g.look--;
      lookAround(st, g);
      if (g.state === "suspicious" && g.look <= 0) {
        g.state = "calm";
        g.spot = null;
        say(st, g.name + " finds nothing and goes back to his round.", "info");
      }
      return;
    }
    walk(st, g, guardPath(st, g, sc, sr, D.GUARD_LOOK, true));
    if (g.state === "suspicious") g.face = angleTo(eye(g), centre(sc, sr));
    lookAround(st, g);
  }

  // A guard's rifle shot: better close up (Steve, v24)
  function enemyFire(st, g, m) {
    const pct = rifleChance(dist(eye(g), centre(m.c, m.r)));
    const die = rollPct(st);
    const hit = die <= pct;
    const from = g.tower && !g.boat ? D.tower[0] : [g.c, g.r];
    event(st, { type: "rifle", c: from[0], r: from[1], tc: m.c, tr: m.r, roll: die, pct, hit });
    if (hit) {
      say(st, g.name + " fires at " + m.name + ": rolls " + pctText(die, pct) + ".", "bad");
      killCommando(st, m, g.name);
    } else say(st, g.name + " fires at " + m.name + ": rolls " + pctText(die, pct) + ". Missed.", "warn");
  }

  // Once the alarm is up: who can this guard see now? Each becomes a lead for the hunt
  function seeAny(st, g) {
    const seen = st.squad.filter(m => m.alive && spots(st, g, m));
    seen.forEach(m => { st.leads[m.id] = { c: m.c, r: m.r }; });
    return seen;
  }

  // The lead nearest this guard: [key, { c, r }], or null
  function nearestLead(st, g) {
    const e = eye(g);
    const all = Object.entries(st.leads).sort((a, b) => dist(e, centre(a[1].c, a[1].r)) - dist(e, centre(b[1].c, b[1].r)));
    return all[0] || null;
  }

  // Fire at the nearest man he can see, in rifle range
  function fireAtSeen(st, g, seen) {
    const e = eye(g);
    const target = seen
      .filter(m => m.alive && dist(e, centre(m.c, m.r)) <= D.ENEMY_RANGE + 0.5)
      .sort((a, b) => dist(e, centre(a.c, a.r)) - dist(e, centre(b.c, b.r)))[0];
    if (!target) return;
    if (!g.tower) g.face = angleTo(e, centre(target.c, target.r));
    enemyFire(st, g, target);
  }

  // Once the alarm is up the guards hunt (Steve: they don't just know where you are): shoot anyone they can see;
  // otherwise go to the nearest place someone was last seen or heard, and search there; with nothing to go on,
  // walk the round or look about
  function hunt(st, g) {
    if (!st.squad.some(m => m.alive)) return;
    let seen = seeAny(st, g);
    if (!seen.length && !g.tower) {
      const lead = nearestLead(st, g);
      if (lead) {
        const [k, p] = lead;
        walk(st, g, guardPath(st, g, p.c, p.r, D.GUARD_HUNT, true));
        if (g.state === "dead") return;
        if (Math.max(Math.abs(g.c - p.c), Math.abs(g.r - p.r)) <= 1) {
          // there: look about; nobody there and the lead goes cold
          g.face = angleTo(eye(g), centre(p.c, p.r));
          seen = seeAny(st, g);
          if (!seen.length) {
            delete st.leads[k];
            g.face = (g.face + 180) % 360;
            seen = seeAny(st, g);
          }
        } else {
          g.face = angleTo(eye(g), centre(p.c, p.r));
          seen = seeAny(st, g);
        }
      } else {
        if (g.route && g.route.length > 1) patrol(st, g);
        else g.face = (g.face + 90) % 360;
        if (g.state === "dead") return;
        seen = seeAny(st, g);
      }
    }
    if (seen.length) fireAtSeen(st, g, seen);
  }

  function guardAct(st, g) {
    g.path = [];
    if (st.alarm) { hunt(st, g); return; }

    // an alerted guard fires his rifle: that's the alarm
    if (g.state === "alerted") {
      raiseAlarm(st, g.name + " fires his rifle. The whole camp is awake.");
      fireAtSeen(st, g, seeAny(st, g));
      return;
    }
    // the tower guard stays up his tower; the patrol boat chugs along its stretch of river
    if (g.tower) {
      if (g.boat) patrol(st, g);
      return;
    }

    // someone right beside him: he feels it
    const near = st.squad.find(m => m.alive && cheb(g, m) <= 1 && (!m.frozen || frozenRoll(st, g, m)));
    if (near) { alert(st, g, near.c, near.r, near.name + " right beside him"); return; }

    if (g.state === "suspicious") investigate(st, g);
    else patrol(st, g);
  }

  function sweep(st) {
    const tg = towerGuard(st);
    if (!tg || tg.state === "dead" || !D.searchlight) return;
    const L = D.searchlight;
    const from = lightAt(st);
    if (st.alarm) {
      // the light swings to the nearest place someone was last seen or heard
      const near = Object.values(st.leads).sort((a, b) => dist(from, centre(a.c, a.r)) - dist(from, centre(b.c, b.r)))[0];
      if (near) { st.beam = angleTo(from, centre(near.c, near.r)); seeAny(st, tg); return; }
    }
    // the boat's light turns all the way round, a step at a time (level 2)
    if (L.spin) {
      st.beam = (st.beam + L.step) % 360;
      lookAround(st, tg);
      return;
    }
    let b = st.beam + L.step * st.beamDir;
    if (b >= L.to) { b = L.to; st.beamDir = -1; }
    if (b <= L.from) { b = L.from; st.beamDir = 1; }
    st.beam = b;
    lookAround(st, tg);
  }

  function reinforce(st) {
    if (!D.barracksDoor) return;
    let n = 0;
    const [dc, dr] = D.barracksDoor;
    const spots = [[dc, dr], [dc - 1, dr], [dc + 1, dr], [dc, dr + 1], [dc - 1, dr + 1], [dc + 1, dr + 1]];
    for (const [c, r] of spots) {
      if (n >= D.REINFORCE_EACH || st.reinforced >= D.REINFORCE_MAX) break;
      if (blocksGuard(c, r) || occupied(st, c, r, null)) continue;
      st.reinforced++;
      n++;
      st.guards.push({
        id: "S" + st.reinforced, name: "Soldier " + st.reinforced, c, r, face: 90,
        tower: false, dog: false, turns: null, ti: 0, route: null, pi: 0, dir: 1,
        state: "hunting", spot: null, look: 0, path: [], moveSeq: 0, fresh: true
      });
    }
    if (n) say(st, n + " more men run out of the barracks.", "bad");
  }

  // Binoculars: the leader spends his action looking; for the rest of this turn the page shows where the guards
  // near him will go next (Rules.forecast)
  function binoculars(st, id) {
    const m = man(st, id);
    if (!actions(st, id).binoculars) return false;
    m.acted = true;
    st.spy = { round: st.round, c: m.c, r: m.r };
    say(st, m.name + " studies the camp through his binoculars.", "info");
    event(st, { type: "binoculars", c: m.c, r: m.r });
    return true;
  }

  // Where each guard within binocular range would walk and face in the guards' turn, if the squad stays as it is now.
  // A copy of the game is played on; the real one doesn't change. [] unless the binoculars were used this turn.
  function forecast(st) {
    if (!st.spy || st.spy.round !== st.round || st.phase !== "commandos" || st.over) return [];
    const copy = JSON.parse(JSON.stringify(Object.assign({}, st, { rand: null, events: [], log: [] })));
    copy.rand = () => 0.5;
    copy.forceDice = [];
    copy.forcePct = [];
    copy.recordSteps = false;
    endTurn(copy);
    const from = centre(st.spy.c, st.spy.r);
    return st.guards
      .filter(g => g.state !== "dead" && !g.tower && dist(from, centre(g.c, g.r)) <= D.BINOCULAR_RANGE + 0.5)
      .map(g => {
        const next = copy.guards.find(x => x.id === g.id);
        return { id: g.id, name: g.name, from: [g.c, g.r], path: next.path.slice(), c: next.c, r: next.r, face: next.face, dead: next.state === "dead" };
      });
  }

  // A copy of the game as it stands, for the page to show one guard's go at a time
  function snapshot(st) {
    return JSON.parse(JSON.stringify(Object.assign({}, st, { rand: null, events: [], log: [], steps: [] })));
  }

  // =====================================================================
  // Saving (Steve, v31): the page keeps one save at a time
  // =====================================================================
  const SAVE_FORMAT = 2;   // 2 (v32): the level, several dogs, charges on several targets

  // The squad's letters, so a save from before the men were renamed is turned away
  const squadIds = () => D.squad.map(m => m.id).join("");

  // Can the game be saved now? Only in our turn, while the raid is still on
  function canSave(st) {
    // not once it's over
    if (st.over) return false;
    // only between orders in our turn, not while the guards move
    return st.phase === "commandos";
  }

  // The game as text to keep: everything but the dice and what has already been shown
  function saveGame(st) {
    // the dice can't be written down; the events and steps have been shown; the forced rolls are only for tests
    const kept = Object.assign({}, st, { rand: null, events: [], steps: [], forceDice: [], forcePct: [] });
    // the format and the squad's letters, so a save from another version can be turned away
    const save = { format: SAVE_FORMAT, squad: squadIds(), level: st.level, state: kept };
    return JSON.stringify(save);
  }

  // A saved game back again, or null if the text isn't a save of this game.
  // It gets fresh dice (seed), so trying the same thing again can go differently
  function loadGame(text, seed) {
    // read the text
    let save = null;
    try { save = JSON.parse(text); } catch (err) { return null; }
    // turn away anything that isn't a save of this version of the game
    if (!save || save.format !== SAVE_FORMAT || !save.state) return null;
    if (save.squad !== squadIds()) return null;
    // a save of another level: the page loads that level first, then the save
    if (save.level !== D.level) return null;
    // the game as it was, with new dice
    const st = save.state;
    st.rand = makeRng(seed === undefined ? Date.now() : seed);
    // nothing waiting to be shown
    st.events = [];
    st.steps = [];
    st.forceDice = [];
    st.forcePct = [];
    return st;
  }

  // Which level a save is of (1 to 3), or null if the text isn't a save of this version of the game
  function savedLevel(text) {
    let save = null;
    try { save = JSON.parse(text); } catch (err) { return null; }
    if (!save || save.format !== SAVE_FORMAT || save.squad !== squadIds()) return null;
    return save.level || null;
  }

  // Which level and round a save is of, as { level, round }, or null if it isn't a save of this version
  function saveInfo(text) {
    const level = savedLevel(text);
    if (!level) return null;
    return { level, round: JSON.parse(text).state.round };
  }

  // Keep the game as it is now as a step for the page to show, if the page asked for steps (st.recordSteps).
  // The page shows each step in turn, so a guard reacts on screen the moment something happens, not all at once.
  // "adjust" can change the copy (a man part-way along his walk).
  function checkpoint(st, adjust) {
    if (!st.recordSteps) return;
    if (!st.steps) st.steps = [];
    const snap = snapshot(st);
    if (adjust) adjust(snap);
    st.steps.push({ events: st.events.length, snap });
  }

  // The guards' turn. With opts.steps, it also keeps st.steps: the game after each guard who did something,
  // and how many events had happened by then, so the page can show them one at a time
  function endTurn(st, opts) {
    if (st.over || st.phase !== "commandos") return false;
    const keepSteps = !!(opts && opts.steps) || !!st.recordSteps;
    st.steps = [];
    st.phase = "guards";
    st.dogs.forEach(dg => { dg.path = []; });
    // each guard in turn (men from the barracks join next turn)
    st.guards.slice().forEach(g => {
      if (g.state === "dead") return;
      st.tick++;
      const seq = g.moveSeq;
      const eventsBefore = st.events.length;
      guardAct(st, g);
      if (g.path.length) g.moveSeq = seq + 1;
      // his dog trots along with him, in his go
      const dg = g.dog ? st.dogs.find(d => d.handler === g.id) : null;
      if (dg && dg.path.length) dg.moveSeq++;
      // a guard who walked or set something off gets a go of his own on screen
      const didSomething = g.path.length > 0 || st.events.length > eventsBefore;
      if (keepSteps && didSomething) st.steps.push({ guard: g.id, events: st.events.length, snap: snapshot(st) });
    });
    st.tick++;
    sweep(st);
    if (!st.alarm) bodiesCheck(st);
    if (st.alarm) reinforce(st);
    checkEnd(st);
    if (st.over) return true;
    // dawn (or the convoy): out by now, or it's over
    if (st.round >= D.DAWN_ROUND) {
      st.over = { win: false, why: D.deadline.fail };
      say(st, D.deadline.name + ". Too late.", "bad");
      return true;
    }
    st.round++;
    st.phase = "commandos";
    st.squad.forEach(m => {
      m.moved = false;
      m.acted = false;
      m.draggedThisTurn = false;
      m.overwatch = false;
      m.frozen = false;
      m.frozenRolls = {};
      if (m.dragging) m.pace = "crawl";
    });
    say(st, "Round " + st.round + ": " + clock(st.round) + ".", "round");
    if (dawnLight(st) === 1) say(st, "The sky is starting to lighten. The guards can see further each round now.", "warn");
    if (D.weather.duskRounds && st.round === D.weather.duskRounds + 1) say(st, "The last of the light has gone. The guards see less far now.", "good");
    if (st.round === D.DAWN_ROUND) say(st, D.deadline.last, "bad");
    return true;
  }

  // =====================================================================
  // Winning and losing
  // =====================================================================
  function checkEnd(st) {
    if (st.over) return;
    const alive = st.squad.filter(m => m.alive);
    if (!alive.length) {
      st.over = { win: false, why: "The whole squad is lost." };
      return;
    }
    if (!allCharged(st) && !alive.some(m => m.charge)) {
      st.over = { win: false, why: "The sapper is dead, so nobody can set the charges." };
      return;
    }
    // the papers: carried by a living man, on a level that has them
    const carrier = st.papers.where === "carried" ? man(st, st.papers.carrier) : null;
    const papersDone = st.papers.where === "none" || (carrier && carrier.alive);
    if (allCharged(st) && papersDone && alive.every(m => isOutside(m.c, m.r))) {
      const lost = st.squad.length - alive.length;
      let rating = "Loud";
      if (!st.alarm && !lost) rating = "Ghosts";
      else if (!st.alarm) rating = "Quiet";
      st.over = {
        win: true, rating, rounds: st.round, lost, kills: st.kills, alarm: st.alarm,
        why: D.winText
      };
      event(st, { type: "boom" });
    }
  }

  // How worried the camp is, for the ladder: 0 calm, 1 suspicious, 2 alerted, 3 alarm
  function alertLevel(st) {
    if (st.alarm) return 3;
    const states = living(st).map(g => g.state);
    if (states.includes("alerted")) return 2;
    if (states.includes("suspicious")) return 1;
    return 0;
  }

  return {
    D, key, newGame, killChance, weaponChance, knifeChance, rifleChance, reachable, pathFrom, previewMove, setPace, moveCommando, actions,
    knife, shoot, takePapers, setCharge, drag, drop, endTurn,
    reachByPace, paceFor, previewAt, moveAt,
    snapshot, throwStone, stoneCells, previewStone, overwatch, dawnLight, clock, freeze, freezeNeed, binoculars, forecast, chance, hearers, moveNeed,
    isDone, canSee, inBeam, inLamp, isLit, blocksSight, blocksMove, isOutside, eye, alertLevel,
    angleTo, centre, canSave, saveGame, loadGame, savedLevel, saveInfo,
    useLevel, isWater, isDoor, blocksGuard, lightAt, sightRanges, putOnUniform, swimming, allCharged, levels: LV,
    _test: { alert, lookAround, bodiesCheck, noise, guard, man }
  };
})();

if (typeof module !== "undefined") module.exports = Rules;
