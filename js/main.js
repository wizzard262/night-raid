// Night Raid: start-up, the side panel, clicks, keys and the turn flow.
const VERSION = 1;

var Game = (function () {
  const D = DATA;
  const $ = id => document.getElementById(id);

  let st = null;          // the game state (js/rules.js)
  let selected = "D";     // the man whose orders are shown
  let mode = null;        // null, or "knife" / "shoot" while picking a target
  let hoverCell = null;   // the square under the mouse
  let evDone = 0;         // how many of st.events have been shown
  let busy = false;       // true while the guards' turn plays out

  // =====================================================================
  // Starting and ending
  // =====================================================================
  function newGame() {
    st = Rules.newGame(Date.now() & 0xffffffff);
    selected = "D";
    mode = null;
    hoverCell = null;
    evDone = st.events.length;
    busy = false;
    $("endScreen").hidden = true;
    Board.hidePapersLabel(false);
    Board.sync(st);
    refresh();
    banner("Round 1: your move");
  }

  function showEnd() {
    const o = st.over;
    $("endTitle").textContent = o.win ? "Mission complete" : "Mission failed";
    $("endTitle").className = o.win ? "win" : "lose";
    $("endWhy").textContent = o.why;
    const rows = [];
    if (o.win) {
      const ratings = { Ghosts: "Ghosts: no alarm, nobody lost", Quiet: "Quiet: no alarm", Loud: "Loud: the alarm went up" };
      rows.push(["Rating", ratings[o.rating]]);
      rows.push(["Rounds", String(o.rounds)]);
      rows.push(["Men lost", String(o.lost)]);
      rows.push(["Guards silenced", String(o.kills)]);
    } else {
      rows.push(["Rounds", String(st.round)]);
      rows.push(["Guards silenced", String(st.kills)]);
    }
    $("endStats").innerHTML = rows.map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join("");
    $("endScreen").hidden = false;
  }

  // =====================================================================
  // After anything changes: redraw the board and the panel, queue the events
  // =====================================================================
  function afterChange() {
    Board.sync(st);
    refresh();
  }

  function refresh() {
    renderPanel();
    refreshOverlay();
  }

  // Events are shown once the men have finished walking, so they happen where you can see them
  function pumpEvents() {
    if (!st || Board.moving()) return;
    while (evDone < st.events.length) playEvent(st.events[evDone++]);
    if (st.over && !st.overShown) {
      st.overShown = true;
      setTimeout(showEnd, st.over.win ? 1800 : 1200);
    }
  }

  function playEvent(e) {
    switch (e.type) {
      case "noise": Board.ripple(e.x, e.y, e.radius); break;
      case "suspicious": Board.flash("?", e.c, e.r, "#e9b13c"); Sound.play("suspicious"); break;
      case "alert": Board.flash("! Spotted", e.c, e.r, "#e15c44", e.tower); Sound.play("shout"); break;
      case "bark": Board.flash("Woof!", e.c, e.r, "#e15c44"); Sound.play("bark"); break;
      case "alarm": banner("ALARM!", true); Sound.play("alarm"); break;
      case "knife": Board.flash(e.silent ? "Silent kill" : "Kill (" + e.roll + ")", e.c, e.r, "#8fc76f"); Sound.play("knife"); break;
      case "shot": Sound.play(e.weapon); break;
      case "kill": Board.flash("Down", e.c, e.r, "#8fc76f"); break;
      case "miss": Board.flash("Miss (" + e.roll + ")", e.c, e.r, "#e9b13c"); Sound.play("miss"); break;
      case "rifle": Board.flash("Bang!", e.c, e.r, "#e15c44"); Sound.play("rifle"); break;
      case "dead": Board.flash("Killed", e.c, e.r, "#e15c44"); Sound.play("dead"); break;
      case "papers": Board.flash("Papers taken", e.c, e.r, "#e1e4d6"); Board.hidePapersLabel(true); Sound.play("papers"); break;
      case "charge": Board.flash("Charge set", e.c, e.r, "#8fc76f"); Sound.play("charge"); break;
      case "boom": Sound.play("boom"); break;
    }
  }

  // A big word across the board for a moment
  let bannerTimer = null;
  function banner(text, bad) {
    const b = $("banner");
    b.textContent = text;
    b.className = "banner show" + (bad ? " bad" : "");
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => { b.className = "banner"; }, bad ? 2400 : 1400);
  }

  // =====================================================================
  // The panel
  // =====================================================================
  const man = id => st.squad.find(m => m.id === id);

  function renderPanel() {
    // round and turn
    $("round").textContent = "Round " + st.round;
    $("phase").textContent = busy ? "Guards move" : "Commandos move";
    $("phase").className = busy ? "pill guards" : "pill now";

    // the camp's alert ladder
    const level = Rules.alertLevel(st);
    [...$("ladder").children].forEach((el, i) => el.classList.toggle("on", i === level));

    // the job
    const carrier = st.papers.where === "carried" ? man(st.papers.carrier) : null;
    const alive = st.squad.filter(m => m.alive);
    const allOut = alive.length && alive.every(m => Rules.isOutside(m.c, m.r));
    const job = [
      [st.papers.where === "carried", "Take the papers from the HQ safe (stand at its door)" + (st.papers.where === "ground" ? ": they're lying where a man fell" : "")],
      [st.charge, "Set the charge on the dish (only the sapper can)"],
      [!!(carrier && allOut), "Everyone back out through the cut wire"]
    ];
    $("job").innerHTML = job.map(([done, text]) => `<li class="${done ? "done" : ""}"><span>${done ? "✓" : "○"}</span>${text}</li>`).join("");

    // the squad
    $("squad").innerHTML = st.squad.map(m => {
      const w = m.weapon ? D.weapons[m.weapon].name : "Knife +1";
      const tags = [];
      if (!m.alive) tags.push('<i class="dead">dead</i>');
      else {
        tags.push(`<i class="${m.moved ? "used" : ""}">move</i>`);
        tags.push(`<i class="${m.acted ? "used" : ""}">act</i>`);
        if (Rules.isOutside(m.c, m.r)) tags.push('<i class="out">outside</i>');
        if (carrier && carrier.id === m.id) tags.push('<i class="out">papers</i>');
      }
      return `<button type="button" class="man${m.id === selected ? " sel" : ""}${m.alive ? "" : " gone"}" data-id="${m.id}" ${m.alive ? "" : "disabled"}>
        <span class="tok">${m.id}</span>
        <span class="who"><b>${m.name}</b><span>${m.role} · ${w}</span></span>
        <span class="tags">${tags.join("")}</span></button>`;
    }).join("");
    [...$("squad").querySelectorAll(".man")].forEach(b => b.addEventListener("click", () => select(b.dataset.id)));

    renderOrders();
    renderLog();
    $("endTurn").disabled = busy || !!st.over;
  }

  function renderOrders() {
    const m = man(selected);
    $("ordersFor").textContent = "Orders: " + (m ? m.name : "");
    if (!m || !m.alive) { $("paces").innerHTML = ""; $("acts").innerHTML = ""; $("targets").innerHTML = ""; return; }

    // pace
    const canPace = !m.moved && !busy && !st.over;
    $("paces").innerHTML = Object.keys(D.paces).map(k => {
      const p = D.paces[k];
      const on = (m.dragging ? "crawl" : m.pace) === k;
      const off = !canPace || (m.dragging && k !== "crawl");
      const note = p.noise ? "noise " + p.noise : "silent";
      return `<button type="button" class="btn${on ? " on" : ""}" data-pace="${k}" ${off ? "disabled" : ""}><b>${p.label} ${p.sq}</b><span>${note}</span></button>`;
    }).join("");
    [...$("paces").querySelectorAll("button")].forEach(b => b.addEventListener("click", () => setPace(b.dataset.pace)));

    // actions
    const a = busy ? { knife: [], shoot: [], papers: false, charge: false, drag: null, drop: false, can: false } : Rules.actions(st, m.id);
    const w = m.weapon ? D.weapons[m.weapon] : null;
    const acts = [
      { id: "knife", label: "Knife", note: a.knife.length ? a.knife.length + " in reach" : "nobody beside", ok: a.knife.length > 0 },
      { id: "shoot", label: w ? w.name : "No gun", note: w ? (a.shoot.length ? a.shoot.length + " in range" : "nobody in range") : "knife only", ok: a.shoot.length > 0 },
      { id: "papers", label: "Take papers", note: a.papers ? "here" : "at HQ door", ok: a.papers },
      { id: "charge", label: "Set charge", note: m.charge ? (a.charge ? "here" : "next to dish") : "sapper only", ok: a.charge },
      { id: a.drop ? "drop" : "drag", label: a.drop ? "Drop body" : "Drag body", note: a.drop ? "let go" : (a.drag ? "beside you" : "none beside"), ok: a.drop || !!a.drag }
    ];
    if (m.acted && !a.drop && !a.drag) acts.forEach(x => { if (x.id !== "drag" && x.id !== "drop") x.note = "done this turn"; });
    $("acts").innerHTML = acts.map(x => `<button type="button" class="btn${mode === x.id ? " on" : ""}" data-act="${x.id}" ${x.ok ? "" : "disabled"}><b>${x.label}</b><span>${x.note}</span></button>`).join("");
    [...$("acts").querySelectorAll("button")].forEach(b => b.addEventListener("click", () => act(b.dataset.act)));

    // targets while picking one
    const list = mode === "knife" ? a.knife : (mode === "shoot" ? a.shoot : []);
    $("targets").innerHTML = list.map(t => {
      const odds = t.sure ? "from behind: sure, silent" : `needs ${t.need}+ on a die` + (t.range !== undefined ? ` · ${t.range} squares` : "");
      return `<button type="button" class="target" data-t="${t.id}"><b>${cap(t.name)}</b><span>${odds}</span></button>`;
    }).join("") + (mode ? '<button type="button" class="target cancel" data-t=""><b>Cancel</b><span>Esc</span></button>' : "");
    [...$("targets").querySelectorAll("button")].forEach(b => b.addEventListener("click", () => {
      if (b.dataset.t) strike(b.dataset.t); else { mode = null; refresh(); }
    }));
  }

  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

  function renderLog() {
    const items = st.log.slice(-8).reverse();
    $("log").innerHTML = items.map(l => `<li class="${l.kind}">${l.text}</li>`).join("");
  }

  // The readout under the orders: what hovering a square would mean
  function readout(html, kind) {
    const r = $("readout");
    r.innerHTML = html;
    r.className = "readout" + (kind ? " " + kind : "");
  }

  // =====================================================================
  // Overlays on the board
  // =====================================================================
  function refreshOverlay() {
    if (!st) return;
    const m = man(selected);
    const opts = {};
    if (m && m.alive) opts.selected = { c: m.c, r: m.r };

    // picking a target: red rings
    if (mode && m) {
      const a = Rules.actions(st, m.id);
      const list = mode === "knife" ? a.knife : a.shoot;
      opts.targets = list.map(t => targetSpot(t.id));
      readout("Pick a target: click a red ring, or a name above. <kbd>Esc</kbd> cancels.");
      Board.setOverlay(opts);
      return;
    }

    // where he can walk, and the hovered path
    const canMove = m && m.alive && !m.moved && !busy && !st.over;
    if (canMove) {
      const reach = Rules.reachable(st, m);
      opts.reach = [...reach.values()].filter(n => n.d > 0).map(n => ({ c: n.c, r: n.r, lit: Rules.isLit(st, n.c, n.r) }));
      const p = hoverCell ? Rules.previewMove(st, m.id, hoverCell.c, hoverCell.r) : null;
      if (p) {
        opts.path = [[m.c, m.r]].concat(p.path);
        opts.noise = p.noise;
        opts.danger = p.seen.length > 0 || p.smelled;
        const pace = D.paces[m.dragging ? "crawl" : m.pace];
        const bits = [`<b>${pace.label} ${p.steps} square${p.steps === 1 ? "" : "s"}.</b>`];
        if (p.seen.length) bits.push(`<span class="bad">Seen by ${p.seen.join(", ")}!</span>`);
        if (p.smelled) bits.push('<span class="bad">The dog will smell you.</span>');
        if (p.heard.length) bits.push(`<span class="warn">Heard by ${p.heard.join(", ")}: he'll turn round to look.</span>`);
        if (p.lit) bits.push('<span class="warn">That square is lit.</span>');
        if (p.outside) bits.push("Outside the wire.");
        if (!p.seen.length && !p.heard.length && !p.smelled) bits.push('<span class="good">Nobody should notice.</span>');
        readout(bits.join(" "), opts.danger ? "bad" : (p.heard.length ? "warn" : ""));
      } else {
        readout("Hover over a green square to see who would hear or see you, then click to go there. Amber squares are lit.");
      }
    } else if (m && m.alive && !st.over) {
      readout(busy ? "The guards are moving." : m.name + " has moved this turn. Pick another man, or <b>End turn</b>.");
    }
    Board.setOverlay(opts);
  }

  // Where a target stands on the board
  function targetSpot(id) {
    if (id === "dog") return { c: st.dog.c, r: st.dog.r };
    const g = st.guards.find(x => x.id === id);
    if (g.tower) return { c: D.searchlight.x - 0.5, r: D.searchlight.y - 0.5, tower: true };
    return { c: g.c, r: g.r };
  }

  // =====================================================================
  // Orders
  // =====================================================================
  function select(id) {
    const m = man(id);
    if (!m || !m.alive) return;
    selected = id;
    mode = null;
    refresh();
  }

  function setPace(p) {
    if (busy || !st || st.over) return;
    if (Rules.setPace(st, selected, p)) afterChange();
  }

  function act(id) {
    if (busy || !st || st.over || Board.moving()) return;
    if (id === "knife" || id === "shoot") {
      mode = mode === id ? null : id;
      const a = Rules.actions(st, selected);
      const list = id === "knife" ? a.knife : a.shoot;
      // only one choice: just do it
      if (mode && list.length === 1) { strike(list[0].id); return; }
      refresh();
      return;
    }
    if (id === "papers") Rules.takePapers(st, selected);
    if (id === "charge") Rules.setCharge(st, selected);
    if (id === "drag") Rules.drag(st, selected);
    if (id === "drop") Rules.drop(st, selected);
    afterChange();
  }

  function strike(targetId) {
    if (mode === "knife") Rules.knife(st, selected, targetId);
    else if (mode === "shoot") Rules.shoot(st, selected, targetId);
    mode = null;
    afterChange();
  }

  function onCell(cell) {
    if (!st || st.over || busy || Board.moving()) return;
    // picking a target
    if (mode) {
      const a = Rules.actions(st, selected);
      const list = mode === "knife" ? a.knife : a.shoot;
      const t = list.find(x => {
        const s = targetSpot(x.id);
        if (s.tower) return D.tower.some(([c, r]) => c === cell.c && r === cell.r);
        return s.c === cell.c && s.r === cell.r;
      });
      if (t) strike(t.id); else { mode = null; refresh(); }
      return;
    }
    // clicking one of the squad picks him
    const m = st.squad.find(x => x.alive && x.c === cell.c && x.r === cell.r);
    if (m) { select(m.id); return; }
    // otherwise walk there
    if (Rules.previewMove(st, selected, cell.c, cell.r)) {
      Rules.moveCommando(st, selected, cell.c, cell.r);
      hoverCell = null;
      afterChange();
    }
  }

  function onHover(cell) {
    hoverCell = cell;
    if (!busy) refreshOverlay();
  }

  function endTurn() {
    if (!st || busy || st.over || Board.moving()) return;
    mode = null;
    busy = true;
    hoverCell = null;
    banner("The guards move");
    refresh();
    setTimeout(() => {
      Rules.endTurn(st);
      afterChange();
      waitUntilStill(() => {
        busy = false;
        if (!st.over) {
          banner("Round " + st.round + ": your move", false);
          // pick the first man still alive if ours is dead
          if (!man(selected).alive) { const next = st.squad.find(x => x.alive); if (next) selected = next.id; }
        }
        refresh();
      });
    }, 600);
  }

  function waitUntilStill(done) {
    const check = () => {
      if (Board.moving() || evDone < st.events.length) { setTimeout(check, 120); return; }
      setTimeout(done, 350);
    };
    setTimeout(check, 120);
  }

  // =====================================================================
  // Keys and buttons
  // =====================================================================
  function bindKeys() {
    window.addEventListener("keydown", e => {
      if (!st || !$("startScreen").hidden) return;
      const k = e.key.toLowerCase();
      if (k === "t") { setTopView(!Board.isTop()); return; }
      if (k === "escape") { mode = null; refresh(); return; }
      if (["1", "2", "3", "4"].includes(k)) { const m = st.squad[+k - 1]; if (m) select(m.id); return; }
      if (k === "c") setPace("crawl");
      if (k === "s") setPace("sneak");
      if (k === "r") setPace("run");
      if (k === "k") act("knife");
      if (k === "f") act("shoot");
      if (k === "e" || k === "enter") endTurn();
    });
  }

  function setTopView(top) {
    Board.setView(top);
    $("viewTilt").classList.toggle("on", !top);
    $("viewTop").classList.toggle("on", top);
  }

  function boot() {
    $("ver").textContent = "v" + VERSION;
    if (!window.THREE) {
      $("stage").insertAdjacentHTML("beforeend", '<div class="fail">The 3D view could not load. Check the connection and reload the page.</div>');
      return;
    }
    Board.init($("stage"));
    Board.onClick(onCell);
    Board.onHover(onHover);
    bindKeys();
    $("endTurn").addEventListener("click", endTurn);
    $("viewTilt").addEventListener("click", () => setTopView(false));
    $("viewTop").addEventListener("click", () => setTopView(true));
    $("start").addEventListener("click", () => {
      Sound.init();
      $("startScreen").hidden = true;
      if (!st) newGame();
      Board.resize();
    });
    $("help").addEventListener("click", () => {
      $("start").querySelector("b").textContent = st ? "Back to the raid" : "Start the raid";
      $("startScreen").hidden = false;
    });
    $("again").addEventListener("click", () => { Board.hidePapersLabel(false); newGame(); });
    $("sound").addEventListener("click", () => {
      Sound.init();
      Sound.setMuted(!Sound.isMuted());
      $("sound").querySelector("b").textContent = Sound.isMuted() ? "Sound off" : "Sound on";
    });
    // show a game behind the briefing
    newGame();
    setInterval(pumpEvents, 100);
  }

  window.addEventListener("load", () => {
    const ready = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
    Promise.race([ready, new Promise(r => setTimeout(r, 1500))]).then(boot);
  });

  return {
    get state() { return st; },
    newGame, endTurn, select, setPace, act, strike, onCell,
    move: (id, c, r) => { selected = id; onCell({ c, r }); }
  };
})();
