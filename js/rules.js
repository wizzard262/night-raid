// Night Raid: the rules. No drawing and no page, so Node can test them (tests/rules.test.js).
// Turn order (Steve, 2026-11-30): all the commandos go, then all the guards.
var Rules = (function () {
  const D = (typeof DATA !== "undefined") ? DATA : require("./data.js");
  const COLS = D.COLS, ROWS = D.ROWS;

  // =====================================================================
  // The map: which squares block sight and which block movement
  // =====================================================================
  const key = (c, r) => c + "," + r;
  const sightBlock = {};
  const moveBlock = {};

  // huts, crates and the dish block both
  D.huts.forEach(h => {
    for (let x = h.x; x < h.x + h.w; x++) {
      for (let y = h.y; y < h.y + h.h; y++) sightBlock[key(x, y)] = true;
    }
  });
  D.crates.concat(D.dish).forEach(p => { sightBlock[key(p[0], p[1])] = true; });
  Object.keys(sightBlock).forEach(k => { moveBlock[k] = true; });

  // the tower's legs and the wire block movement only (you can see through them)
  D.tower.forEach(p => { moveBlock[key(p[0], p[1])] = true; });
  const gap = {};
  D.gap.forEach(p => { gap[key(p[0], p[1])] = true; });
  const F = D.fence;
  for (let r = F.y0; r <= F.y1; r++) {
    [F.x0, F.x1].forEach(c => { if (!gap[key(c, r)]) moveBlock[key(c, r)] = true; });
  }
  for (let c = F.x0; c <= F.x1; c++) {
    [F.y0, F.y1].forEach(r => { if (!gap[key(c, r)]) moveBlock[key(c, r)] = true; });
  }

  const out = (c, r) => c < 0 || r < 0 || c >= COLS || r >= ROWS;
  const blocksSight = (c, r) => out(c, r) || !!sightBlock[key(c, r)];
  const blocksMove = (c, r) => out(c, r) || !!moveBlock[key(c, r)];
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
    if (g.tower) return { x: D.searchlight.x, y: D.searchlight.y };
    return centre(g.c, g.r);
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
      beam: D.searchlight.start,
      beamDir: 1,
      reinforced: 0,
      kills: 0,
      bodies: [],
      papers: { where: "safe", carrier: null, c: null, r: null },
      charge: false,
      guards: D.guards.map(g => ({
        id: g.id, name: g.name, c: g.c, r: g.r, face: g.face,
        tower: !!g.tower, dog: !!g.dog, turns: g.turns || null, ti: 0,
        route: expandRoute(g.route), pi: 0, dir: 1,
        state: "calm", spot: null, look: 0, path: [], moveSeq: 0
      })),
      dog: { c: D.dogStart[0], r: D.dogStart[1], alive: true, path: [], moveSeq: 0, barkedTick: -1 },
      squad: D.squad.map(m => ({
        id: m.id, name: m.name, role: m.role, weapon: m.weapon, knife: m.knife || 0, charge: !!m.charge,
        c: m.c, r: m.r, pace: "sneak", moved: false, acted: false, alive: true,
        dragging: null, path: [], moveSeq: 0, face: 0
      }))
    };
    say(st, "Round 1. The wire is cut. Get the papers, set the charge, get out.", "info");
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

  function roll(st) {
    if (st.forceDice.length) return st.forceDice.shift();
    return 1 + Math.floor(st.rand() * 6);
  }

  // Is a square taken by somebody (other than `ignore`)?
  function occupied(st, c, r, ignore) {
    if (st.guards.some(g => g !== ignore && g.state !== "dead" && !g.tower && g.c === c && g.r === r)) return true;
    if (st.dog.alive && st.dog !== ignore && st.dog.c === c && st.dog.r === r) return true;
    if (st.squad.some(m => m !== ignore && m.alive && m.c === c && m.r === r)) return true;
    return false;
  }

  // =====================================================================
  // Light and sight
  // =====================================================================
  function inLamp(c, r) {
    return dist(centre(c, r), D.lamp) <= D.lamp.r;
  }

  function inBeam(st, c, r) {
    const L = D.searchlight;
    const p = centre(c, r);
    const d = dist(L, p);
    if (d > L.range || d < 0.5) return false;
    // a little extra width so a square half in the beam counts
    const tol = L.half + Math.atan(0.5 / d) * 90 / Math.PI;
    if (angDiff(angleTo(L, p), st.beam) > tol) return false;
    return los(L, p);
  }

  const isLit = (st, c, r) => inLamp(c, r) || inBeam(st, c, r);

  // Can guard g see the square (c, r)? opts.run: the man there is running; opts.body: it's a body
  function canSee(st, g, c, r, opts) {
    opts = opts || {};
    if (g.state === "dead") return false;
    const t = centre(c, r);
    const e = eye(g);

    // the tower guard watches his searchlight's beam
    if (g.tower) {
      if (inBeam(st, c, r)) return true;
      if (st.alarm) return dist(e, t) <= D.MID + 0.5 && los(e, t);
      return false;
    }

    const d = dist(e, t);
    if (d < 0.01) return true;
    if (angDiff(angleTo(e, t), g.face) > D.SIGHT_HALF) return false;
    if (!los(e, t)) return false;
    if (d <= D.CLOSE + 0.5) return true;
    const lit = isLit(st, c, r);
    if (d <= D.MID + 0.5) return lit || st.alarm || (!!opts.run && !opts.body);
    return lit && d <= D.FAR + 0.5;
  }

  // =====================================================================
  // Noise, suspicion and alerts
  // =====================================================================

  // A sound at (x, y) carrying `radius` squares (half that through a wall)
  function noise(st, x, y, radius, what, skip) {
    const src = { x, y };
    const heard = living(st).filter(g => {
      if (g === skip) return false;
      let reach = radius + 0.5;
      if (!los(src, eye(g))) reach = reach / 2;
      return dist(src, eye(g)) <= reach;
    });
    if (radius > 0) event(st, { type: "noise", x, y, radius });
    heard.forEach(g => suspect(st, g, Math.floor(x), Math.floor(y), what));
    return heard.map(g => g.name);
  }

  // A guard heard something: he turns to look at once, and goes to look in his turn
  function suspect(st, g, c, r, what) {
    if (st.alarm || g.state === "alerted" || g.state === "dead") return;
    const was = g.state;
    g.state = "suspicious";
    g.spot = [c, r];
    g.look = D.LOOK_TURNS;
    if (!g.tower && (g.c !== c || g.r !== r)) g.face = angleTo(eye(g), centre(c, r));
    if (was !== "suspicious") {
      say(st, g.name + " heard " + what + " and turns to look.", "warn");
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

  // What can this guard see right now?
  function lookAround(st, g) {
    if (g.state === "dead" || st.alarm) return;
    for (const m of st.squad) {
      if (!m.alive) continue;
      if (canSee(st, g, m.c, m.r, { run: m.pace === "run" })) {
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

  // The dog smells anyone close, in any direction
  function dogCheck(st) {
    const dg = st.dog;
    if (!dg.alive) return;
    const p = centre(dg.c, dg.r);
    const m = st.squad.find(x => x.alive && dist(p, centre(x.c, x.r)) <= D.SMELL + 0.5);
    if (m) bark(st, m);
  }

  function bark(st, m) {
    const dg = st.dog;
    if (dg.barkedTick === st.tick) return;
    dg.barkedTick = st.tick;
    say(st, "The dog smells " + m.name + " and barks!", "bad");
    event(st, { type: "bark", c: dg.c, r: dg.r });
    const handler = st.guards.find(g => g.dog);
    if (handler && handler.state !== "dead") alert(st, handler, m.c, m.r, m.name + " (the dog found him)");
    const p = centre(dg.c, dg.r);
    noise(st, p.x, p.y, D.BARK, "the dog barking", handler);
  }

  function raiseAlarm(st, why) {
    if (st.alarm) return;
    st.alarm = true;
    st.alarmRound = st.round;
    say(st, "ALARM! " + why, "bad");
    event(st, { type: "alarm" });
    living(st).forEach(g => { g.state = "hunting"; });
  }

  // =====================================================================
  // The commandos: moving
  // =====================================================================

  // Every square a man can reach this turn: Map of "c,r" -> { d, prev }
  function reachable(st, m) {
    const steps = paceOf(m).sq;
    const seen = new Map();
    seen.set(key(m.c, m.r), { c: m.c, r: m.r, d: 0, prev: null });
    const queue = [[m.c, m.r]];
    while (queue.length) {
      const [c, r] = queue.shift();
      const here = seen.get(key(c, r));
      if (here.d >= steps) continue;
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          if (!dx && !dy) continue;
          const nc = c + dx, nr = r + dy;
          if (seen.has(key(nc, nr))) continue;
          if (blocksMove(nc, nr) || occupied(st, nc, nr, m)) continue;
          // no squeezing diagonally between two solid squares
          if (dx && dy && blocksMove(c + dx, r) && blocksMove(c, r + dy)) continue;
          seen.set(key(nc, nr), { c: nc, r: nr, d: here.d + 1, prev: key(c, r) });
          queue.push([nc, nr]);
        }
      }
    }
    return seen;
  }

  // The squares walked to get to (c, r), not counting the start
  function pathFrom(reach, c, r) {
    const path = [];
    let node = reach.get(key(c, r));
    while (node && node.prev) {
      path.unshift([node.c, node.r]);
      node = reach.get(node.prev);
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
    const heard = new Set(), seen = new Set();
    let smelled = false;
    for (const [sc, sr] of path) {
      const p = centre(sc, sr);
      living(st).forEach(g => {
        if (pace.noise > 0) {
          let reachN = pace.noise + 0.5;
          if (!los(p, eye(g))) reachN /= 2;
          if (dist(p, eye(g)) <= reachN) heard.add(g.name);
        }
        if (canSee(st, g, sc, sr, { run: pace === D.paces.run })) seen.add(g.name);
      });
      if (st.dog.alive && dist(p, centre(st.dog.c, st.dog.r)) <= D.SMELL + 0.5) smelled = true;
    }
    return { path, steps: path.length, noise: pace.noise, heard: [...heard], seen: [...seen], smelled, outside: isOutside(c, r), lit: isLit(st, c, r) };
  }

  function setPace(st, id, pace) {
    const m = man(st, id);
    if (!canMove(st, m) || !D.paces[pace]) return false;
    if (m.dragging && pace !== "crawl") return false;
    m.pace = pace;
    return true;
  }

  // After each square walked: noise, then who sees or smells him
  function afterStep(st, m) {
    const pace = paceOf(m);
    const p = centre(m.c, m.r);
    if (pace.noise > 0) noise(st, p.x, p.y, pace.noise, m.pace === "run" ? "running feet" : "a footstep");
    let seen = false;
    living(st).forEach(g => {
      if (canSee(st, g, m.c, m.r, { run: m.pace === "run" })) {
        alert(st, g, m.c, m.r, m.name);
        seen = true;
      }
    });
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
      if (afterStep(st, m) && !st.alarm) { spotted = true; break; }
    }
    m.moved = true;
    m.path = walked;
    m.moveSeq++;
    if (body) body.moveSeq++;
    if (spotted) say(st, m.name + " is spotted and freezes.", "bad");
    checkEnd(st);
    return { ok: true, spotted };
  }

  // =====================================================================
  // The commandos: actions (one a turn)
  // =====================================================================
  const canAct = (st, m) => !!m && m.alive && !m.acted && st.phase === "commandos" && !st.over;

  // Who a man could knife from where he stands
  function knifeTargets(st, m) {
    const list = [];
    const need = D.KNIFE_FRONT - (m.knife || 0);
    living(st).forEach(g => {
      if (g.tower || cheb(g, m) > 1) return;
      const behind = angDiff(angleTo(eye(g), centre(m.c, m.r)), g.face) > D.SIGHT_HALF;
      const sure = behind && g.state !== "alerted" && !st.alarm;
      list.push({ id: g.id, name: g.name, sure, need, behind });
    });
    if (st.dog.alive && cheb(st.dog, m) <= 1) list.push({ id: "dog", name: "the dog", sure: false, need, behind: false });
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
      const need = (w.farFrom && d > w.farFrom + 0.5) ? w.farHit : w.hit;
      list.push({ id: g.id, name: g.name, need, range: Math.round(d) });
    });
    if (st.dog.alive) {
      const p = centre(st.dog.c, st.dog.r);
      const d = dist(from, p);
      if (d <= w.range + 0.5 && los(from, p)) list.push({ id: "dog", name: "the dog", need: w.hit, range: Math.round(d) });
    }
    return list;
  }

  // Everything the man can do now, for the page's buttons
  function actions(st, id) {
    const m = man(st, id);
    const none = { knife: [], shoot: [], papers: false, charge: false, drag: null, drop: false, can: false };
    if (!m || !m.alive || st.over || st.phase !== "commandos") return none;
    const act = canAct(st, m);
    const atDoor = m.c === D.hqDoor[0] && m.r === D.hqDoor[1];
    const onPapers = st.papers.where === "ground" && st.papers.c === m.c && st.papers.r === m.r;
    const byDish = D.dish.some(([c, r]) => Math.max(Math.abs(c - m.c), Math.abs(r - m.r)) <= 1);
    const body = st.bodies.find(b => cheb(b, m) <= 1 && !st.squad.some(o => o.dragging === b.id));
    return {
      can: act,
      knife: act ? knifeTargets(st, m) : [],
      shoot: act ? shootTargets(st, m) : [],
      papers: act && ((atDoor && st.papers.where === "safe") || onPapers),
      charge: act && m.charge && byDish && !st.charge,
      drag: !m.dragging && !m.moved && body ? body.id : null,
      drop: !!m.dragging
    };
  }

  function killGuard(st, g) {
    g.state = "dead";
    st.kills++;
    if (!g.tower) st.bodies.push({ id: "b" + g.id, c: g.c, r: g.r, kind: "guard", path: [], moveSeq: 0 });
  }

  function killDog(st) {
    st.dog.alive = false;
    st.kills++;
    st.bodies.push({ id: "bdog", c: st.dog.c, r: st.dog.r, kind: "dog", path: [], moveSeq: 0 });
  }

  function killCommando(st, m, by) {
    m.alive = false;
    m.dragging = null;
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
    const victim = targetId === "dog" ? st.dog : guard(st, targetId);
    m.face = angleTo(centre(m.c, m.r), centre(victim.c, victim.r));
    if (t.sure) {
      killGuard(st, victim);
      say(st, m.name + " knifes " + t.name + " from behind. Not a sound.", "good");
      event(st, { type: "knife", c: victim.c, r: victim.r, silent: true });
      bodiesCheck(st);
      checkEnd(st);
      return { ok: true, killed: true, roll: null };
    }
    const die = roll(st);
    if (die >= t.need) {
      if (targetId === "dog") killDog(st); else killGuard(st, victim);
      say(st, m.name + " rolls " + die + " and knifes " + t.name + ". A short scuffle.", "good");
      event(st, { type: "knife", c: victim.c, r: victim.r, silent: false, roll: die });
      const p = centre(m.c, m.r);
      noise(st, p.x, p.y, D.SCUFFLE, "a scuffle");
      bodiesCheck(st);
      checkEnd(st);
      return { ok: true, killed: true, roll: die };
    }
    say(st, m.name + " rolls " + die + " (needs " + t.need + "). " + t.name + " fights him off!", "bad");
    event(st, { type: "miss", c: victim.c, r: victim.r, roll: die });
    if (targetId === "dog") bark(st, m); else alert(st, victim, m.c, m.r, m.name);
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
    const victim = targetId === "dog" ? st.dog : guard(st, targetId);
    const vp = targetId === "dog" ? centre(victim.c, victim.r) : eye(victim);
    m.face = angleTo(centre(m.c, m.r), vp);
    const die = roll(st);
    const p = centre(m.c, m.r);
    event(st, { type: "shot", weapon: m.weapon, c: m.c, r: m.r, tc: Math.floor(vp.x), tr: Math.floor(vp.y) });
    if (die >= t.need) {
      if (targetId === "dog") killDog(st); else killGuard(st, victim);
      say(st, m.name + " fires the " + w.name + ": " + die + ", " + t.name + " drops.", "good");
      event(st, { type: "kill", c: Math.floor(vp.x), r: Math.floor(vp.y) });
      noise(st, p.x, p.y, w.noise, "a muffled shot");
      bodiesCheck(st);
      checkEnd(st);
      return { ok: true, killed: true, roll: die };
    }
    say(st, m.name + " fires the " + w.name + ": " + die + " (needs " + t.need + "). Missed!", "bad");
    event(st, { type: "miss", c: Math.floor(vp.x), r: Math.floor(vp.y), roll: die });
    if (targetId === "dog") bark(st, m); else alert(st, victim, m.c, m.r, m.name + " shooting at him");
    noise(st, p.x, p.y, w.noise, "a muffled shot");
    return { ok: true, killed: false, roll: die };
  }

  function takePapers(st, id) {
    const m = man(st, id);
    if (!actions(st, id).papers) return false;
    st.tick++;
    m.acted = true;
    const fromSafe = st.papers.where === "safe";
    st.papers = { where: "carried", carrier: m.id, c: null, r: null };
    if (fromSafe) {
      say(st, m.name + " opens the safe and takes the radar papers.", "good");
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
    st.tick++;
    m.acted = true;
    st.charge = true;
    say(st, m.name + " sets the charge on the dish. It goes off when you're clear.", "good");
    event(st, { type: "charge", c: m.c, r: m.r });
    return true;
  }

  function drag(st, id) {
    const m = man(st, id);
    const a = actions(st, id);
    if (!a.drag) return false;
    m.dragging = a.drag;
    m.pace = "crawl";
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
    const seen = new Map();
    seen.set(key(g.c, g.r), null);
    const queue = [[g.c, g.r]];
    let found = null;
    while (queue.length && !found) {
      const [c, r] = queue.shift();
      for (let dx = -1; dx <= 1 && !found; dx++) {
        for (let dy = -1; dy <= 1 && !found; dy++) {
          if (!dx && !dy) continue;
          const nc = c + dx, nr = r + dy;
          if (seen.has(key(nc, nr)) || blocksMove(nc, nr) || occupied(st, nc, nr, g)) continue;
          if (dx && dy && blocksMove(c + dx, r) && blocksMove(c, r + dy)) continue;
          seen.set(key(nc, nr), key(c, r));
          if (goal(nc, nr)) found = key(nc, nr);
          queue.push([nc, nr]);
        }
      }
    }
    if (!found) return [];
    const path = [];
    let k = found;
    while (k && k !== key(g.c, g.r)) {
      path.unshift(k.split(",").map(Number));
      k = seen.get(k);
    }
    return path.slice(0, max);
  }

  // Walk a guard along squares, looking as he goes; the dog trots behind its handler.
  // Returns how many squares he walked.
  function walk(st, g, cells) {
    let n = 0;
    for (const [c, r] of cells) {
      if (occupied(st, c, r, g)) break;
      const pc = g.c, pr = g.r;
      g.face = angleTo(centre(pc, pr), centre(c, r));
      g.c = c;
      g.r = r;
      g.path.push([c, r]);
      n++;
      if (g.dog && st.dog.alive) {
        st.dog.c = pc;
        st.dog.r = pr;
        st.dog.path.push([pc, pr]);
      }
      if (st.alarm) continue;
      const before = g.state;
      lookAround(st, g);
      dogCheck(st);
      if (g.state === "alerted" && before !== "alerted") break;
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

  function enemyFire(st, g, m) {
    const die = roll(st);
    event(st, { type: "rifle", c: g.tower ? D.tower[0][0] : g.c, r: g.tower ? D.tower[0][1] : g.r, tc: m.c, tr: m.r });
    if (die >= D.ENEMY_HIT) killCommando(st, m, g.name);
    else say(st, g.name + " fires at " + m.name + " and misses.", "warn");
  }

  // Who can this guard shoot at?
  function inSights(st, g) {
    const e = eye(g);
    return st.squad
      .filter(m => m.alive && dist(e, centre(m.c, m.r)) <= D.ENEMY_RANGE + 0.5 && los(e, centre(m.c, m.r)))
      .sort((a, b) => dist(e, centre(a.c, a.r)) - dist(e, centre(b.c, b.r)))[0];
  }

  // Once the alarm is up: close in and shoot
  function hunt(st, g) {
    const alive = st.squad.filter(m => m.alive);
    if (!alive.length) return;
    let target = inSights(st, g);
    if (!target && !g.tower) {
      const e = eye(g);
      const nearest = alive.slice().sort((a, b) => dist(e, centre(a.c, a.r)) - dist(e, centre(b.c, b.r)))[0];
      walk(st, g, guardPath(st, g, nearest.c, nearest.r, D.GUARD_HUNT, true));
      target = inSights(st, g);
    }
    if (target) {
      if (!g.tower) g.face = angleTo(eye(g), centre(target.c, target.r));
      enemyFire(st, g, target);
    }
  }

  function guardAct(st, g) {
    g.path = [];
    if (st.alarm) { hunt(st, g); return; }

    // an alerted guard fires his rifle: that's the alarm
    if (g.state === "alerted") {
      const target = inSights(st, g);
      raiseAlarm(st, g.name + " fires his rifle. The whole camp is awake.");
      if (target) enemyFire(st, g, target);
      return;
    }
    if (g.tower) return;

    // someone right beside him: he feels it
    const near = st.squad.find(m => m.alive && cheb(g, m) <= 1);
    if (near) { alert(st, g, near.c, near.r, near.name + " right beside him"); return; }

    if (g.state === "suspicious") investigate(st, g);
    else patrol(st, g);
  }

  function sweep(st) {
    const tg = towerGuard(st);
    if (!tg || tg.state === "dead") return;
    const L = D.searchlight;
    if (st.alarm) {
      // the light hunts for the nearest man
      const near = st.squad.filter(m => m.alive).sort((a, b) => dist(L, centre(a.c, a.r)) - dist(L, centre(b.c, b.r)))[0];
      if (near) st.beam = angleTo(L, centre(near.c, near.r));
      return;
    }
    let b = st.beam + L.step * st.beamDir;
    if (b >= L.to) { b = L.to; st.beamDir = -1; }
    if (b <= L.from) { b = L.from; st.beamDir = 1; }
    st.beam = b;
    lookAround(st, tg);
  }

  function reinforce(st) {
    let n = 0;
    const [dc, dr] = D.barracksDoor;
    const spots = [[dc, dr], [dc - 1, dr], [dc + 1, dr], [dc, dr + 1], [dc - 1, dr + 1], [dc + 1, dr + 1]];
    for (const [c, r] of spots) {
      if (n >= D.REINFORCE_EACH || st.reinforced >= D.REINFORCE_MAX) break;
      if (blocksMove(c, r) || occupied(st, c, r, null)) continue;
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

  function endTurn(st) {
    if (st.over || st.phase !== "commandos") return false;
    st.phase = "guards";
    st.dog.path = [];
    // each guard in turn (men from the barracks join next turn)
    st.guards.slice().forEach(g => {
      if (g.state === "dead") return;
      st.tick++;
      const seq = g.moveSeq;
      guardAct(st, g);
      if (g.path.length) g.moveSeq = seq + 1;
    });
    if (st.dog.path.length) st.dog.moveSeq++;
    st.tick++;
    sweep(st);
    if (!st.alarm) bodiesCheck(st);
    if (st.alarm) reinforce(st);
    checkEnd(st);
    if (st.over) return true;
    st.round++;
    st.phase = "commandos";
    st.squad.forEach(m => {
      m.moved = false;
      m.acted = false;
      if (m.dragging) m.pace = "crawl";
    });
    say(st, "Round " + st.round + ".", "round");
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
    if (!st.charge && !alive.some(m => m.charge)) {
      st.over = { win: false, why: "The sapper is dead, so nobody can blow the dish." };
      return;
    }
    const carrier = st.papers.where === "carried" ? man(st, st.papers.carrier) : null;
    if (st.charge && carrier && carrier.alive && alive.every(m => isOutside(m.c, m.r))) {
      const lost = st.squad.length - alive.length;
      let rating = "Loud";
      if (!st.alarm && !lost) rating = "Ghosts";
      else if (!st.alarm) rating = "Quiet";
      st.over = {
        win: true, rating, rounds: st.round, lost, kills: st.kills, alarm: st.alarm,
        why: "The dish goes up behind you as you slip into the woods with the papers."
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
    D, key, newGame, reachable, pathFrom, previewMove, setPace, moveCommando, actions,
    knife, shoot, takePapers, setCharge, drag, drop, endTurn,
    canSee, inBeam, inLamp, isLit, blocksSight, blocksMove, isOutside, eye, alertLevel,
    angleTo, centre,
    _test: { alert, lookAround, bodiesCheck, noise, guard, man }
  };
})();

if (typeof module !== "undefined") module.exports = Rules;
