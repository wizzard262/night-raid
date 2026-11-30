// Night Raid: start-up, the bottom bar, the menu on a man, clicks, keys and the turn flow.
// Layout (Steve, 2026-11-30, like Hedgerow): the board fills the screen, the bars are along the bottom,
// and every order is on a menu in the top left corner, with a thin pointer to the man you click.
const VERSION = 14;

var Game = (function () {
  const D = DATA;
  const $ = id => document.getElementById(id);

  let st = null;          // the game state (js/rules.js)
  let selected = "D";     // the man whose orders are shown
  let mode = null;        // null, or "knife" / "shoot" while picking a target, or "stone" while picking where to throw
  let menuOpen = false;   // the menu for the selected man (top left, with a pointer to him)
  let pointerLoop = 0;    // the animation frame that keeps the pointer on the man
  const MENU_GAP = 10;            // the menu's distance from the board's top left corner, in pixels
  const POINTER_HEIGHT = 0.9;     // the pointer aims at the man's chest (board units above the ground)
  const POINTER_TIP_GAP = 14;     // the point stops this many pixels short of him
  const POINTER_HALF_WIDTH = 4;   // half the pointer's width where it leaves the menu, in pixels
  const KNIFE_REACH_MS = 250;     // a knife man reaches his target this long after he lunges
  const STEP_PAUSE_MS = 300;      // the pause after each guard's go, before the next guard moves
  let hoverCell = null;   // the square under the mouse
  let evDone = 0;         // how many of st.events have been shown
  let busy = false;       // true while the guards' turn plays out
  let reopenAfterMove = false;

  // =====================================================================
  // Starting and ending
  // =====================================================================
  function newGame() {
    st = Rules.newGame(Date.now() & 0xffffffff);
    selected = "D";
    mode = null;
    hoverCell = null;
    evDone = st.events.length;
    eventLimit = Infinity;
    busy = false;
    closeMenu();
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
  // After anything changes: redraw the board, the bars and the menu
  // =====================================================================
  function afterChange() {
    Board.sync(st);
    refresh();
  }

  function refresh() {
    renderBars();
    if (menuOpen) renderMenu();
    refreshOverlay();
  }

  // Events are shown once the men have finished walking, so they happen where you can see them
  function pumpEvents() {
    if (!st || Board.moving()) return;
    // one at a time while something is still happening on the board (a stone in the air, a knife man lunging)
    while (evDone < Math.min(eventLimit, st.events.length)) {
      if (performance.now() < holdUntil) return;
      playEvent(st.events[evDone++]);
    }
    if (st.over && !st.overShown) {
      st.overShown = true;
      closeMenu();
      setTimeout(showEnd, st.over.win ? 1800 : 1200);
    }
    // a man who has just walked somewhere: his menu again, if there's something he can do there
    if (reopenAfterMove && !st.over) {
      reopenAfterMove = false;
      const a = Rules.actions(st, selected);
      if (a.knife.length || a.shoot.length || a.papers || a.charge || a.drag) openMenu();
    }
  }

  // Wait before the next event until this one has been seen (a stone landing, a knife man reaching his man)
  let holdUntil = 0;
  // In the guards' turn, only the events up to the guard being shown
  let eventLimit = Infinity;
  function holdFor(seconds) {
    holdUntil = performance.now() + seconds * 1000;
  }

  // A stone flies from the thrower's hand; the clatter, its ring and the dust come when it lands
  function playStone(e) {
    Sound.play("whoosh");
    const flight = Board.throwStone(e.fc, e.fr, e.c, e.r, () => {
      Board.flash("Clatter", e.c, e.r, "#84c0e2");
      Sound.play("stone");
    });
    // the noise ring and the guards turning wait for it to land
    holdFor(flight);
  }

  // The knife man darts at his target; the roll shows as he gets there
  function playKnife(e, text, color) {
    Board.lunge(e.fc, e.fr, e.c, e.r);
    Sound.play("knife");
    setTimeout(() => Board.flash(text, e.c, e.r, color), KNIFE_REACH_MS);
    holdFor(0.6);
  }

  // A roll as it floats up over the board
  const rolled = (e, outcome) => `Rolled ${e.roll}, needed ${e.need}+: ${outcome}`;

  function playEvent(e) {
    switch (e.type) {
      case "noise": Board.ripple(e.x, e.y, e.radius); break;
      case "suspicious": Board.flash("?", e.c, e.r, "#e9b13c"); Sound.play("suspicious"); break;
      case "alert": Board.flash("! Spotted", e.c, e.r, "#e15c44", e.tower); Sound.play("shout"); break;
      case "bark": Board.flash("Woof!", e.c, e.r, "#e15c44"); Sound.play("bark"); break;
      case "alarm": banner("ALARM!", true); Sound.play("alarm"); break;
      case "knife": playKnife(e, rolled(e, e.silent ? "silent kill" : "kill"), "#8fc76f"); break;
      case "shot": Sound.play(e.weapon); break;
      case "kill": Board.flash(e.roll ? rolled(e, "down") : "Down", e.c, e.r, "#8fc76f"); break;
      case "miss":
        if (e.knife) { playKnife(e, rolled(e, "he fights you off"), "#e9b13c"); break; }
        Board.flash(e.need ? rolled(e, "miss") : "Miss", e.c, e.r, "#e9b13c"); Sound.play("miss"); break;
      case "rifle": Board.flash("Bang! " + rolled(e, e.hit ? "hit" : "miss"), e.tc, e.tr, e.hit ? "#e15c44" : "#e9b13c"); Sound.play("rifle"); break;
      case "dead": Board.flash("Killed", e.c, e.r, "#e15c44"); Sound.play("dead"); break;
      case "papers": Board.flash("Papers taken", e.c, e.r, "#e1e4d6"); Board.hidePapersLabel(true); Sound.play("papers"); break;
      case "charge": Board.flash("Charge set", e.c, e.r, "#8fc76f"); Sound.play("charge"); break;
      case "boom": Sound.play("boom"); break;
      case "stone": playStone(e); break;
      case "lampout": Board.flash(rolled(e, "lamp out"), e.c, e.r, "#8fc76f"); Sound.play("glass"); break;
      case "overwatch": Board.flash("Overwatch", e.c, e.r, "#e9b13c"); Sound.play("watch"); break;
      case "freeze": Board.flash("Frozen", e.c, e.r, "#84c0e2"); break;
      case "binoculars": Board.flash("Watching the camp", e.c, e.r, "#84c0e2"); break;
      case "unseen": Board.flash("Guard " + rolled(e, "unseen"), e.c, e.r, "#8fc76f"); Sound.play("suspicious"); break;
      case "spotted": Board.flash("Guard " + rolled(e, "spotted"), e.c, e.r, "#e15c44"); break;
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
  // The bars along the bottom
  // =====================================================================
  const man = id => st.squad.find(m => m.id === id);
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

  function renderBars() {
    // round and turn
    $("round").textContent = "Round " + st.round + " · " + Rules.clock(st.round);
    const left = D.DAWN_ROUND - st.round + 1;
    $("dawn").textContent = left > 1 ? "Dawn in " + left + " rounds" : "Last round before dawn";
    $("dawn").className = "pill" + (Rules.dawnLight(st) > 0 ? " warnp" : "");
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
      [st.papers.where === "carried", st.papers.where === "ground" ? "Papers: lying where a man fell" : "Papers from the HQ safe"],
      [st.charge, "Charge on the dish (sapper)"],
      [!!(carrier && allOut), "Everyone out through the wire"]
    ];
    $("job").innerHTML = job.map(([done, text]) => `<li class="${done ? "done" : ""}"><span>${done ? "✓" : "○"}</span>${text}</li>`).join("");

    // the squad: one chip a man; clicking one picks him and opens his menu
    $("squad").innerHTML = st.squad.map(m => {
      const w = m.weapon ? D.weapons[m.weapon].name : "Knife +1";
      const tags = [];
      if (!m.alive) tags.push('<i class="dead">dead</i>');
      else {
        tags.push(`<i class="${m.moved ? "used" : ""}">move</i>`);
        tags.push(`<i class="${m.acted ? "used" : ""}">act</i>`);
        if (Rules.isOutside(m.c, m.r)) tags.push('<i class="out">out</i>');
        if (carrier && carrier.id === m.id) tags.push('<i class="out">papers</i>');
        if (m.overwatch) tags.push('<i class="watch">watching</i>');
        if (m.frozen) tags.push('<i class="out">frozen</i>');
      }
      return `<button type="button" class="man${m.id === selected ? " sel" : ""}${m.alive ? "" : " gone"}" data-id="${m.id}" ${m.alive ? "" : "disabled"}>
        <span class="tok">${m.id}</span>
        <span class="who"><b>${m.name}</b><span>${m.role} · ${w}</span><span class="tags">${tags.join("")}</span></span></button>`;
    }).join("");
    [...$("squad").querySelectorAll(".man")].forEach(b => b.addEventListener("click", () => { select(b.dataset.id); openMenu(); }));

    // the log
    $("log").innerHTML = st.log.slice(-5).reverse().map(l => `<li class="${l.kind}">${l.text}</li>`).join("");
    $("endTurn").disabled = busy || !!st.over;
  }

  // The tip at the foot of the board: what hovering a square would mean, or what to do next
  function tip(html, kind) {
    const t = $("tip");
    t.innerHTML = html;
    t.className = "tip" + (kind ? " " + kind : "");
    t.hidden = !html;
  }

  // =====================================================================
  // The menu for the man: pace, then everything he can do
  // =====================================================================
  function openMenu() {
    const m = man(selected);
    if (!m || !m.alive || busy || !st || st.over) return;
    menuOpen = true;
    renderMenu();
  }

  function closeMenu() {
    menuOpen = false;
    $("menu").hidden = true;
  }

  function renderMenu() {
    const m = man(selected);
    const menu = $("menu");
    if (!m || !m.alive || busy || st.over) { closeMenu(); return; }
    const a = Rules.actions(st, m.id);
    const w = m.weapon ? D.weapons[m.weapon] : null;
    const state = !m.moved && !m.acted ? "Ready" : (m.moved && m.acted ? "Done this turn" : (m.moved ? "Moved" : "Acted"));
    const parts = [`<div class="mhead"><b>${m.name}</b><span>${state}</span></div>`];

    // picking a target: the targets with their odds
    if (mode === "stone") {
      parts.push('<div class="mnote">Click an amber square to throw the stone there</div>');
      parts.push('<button type="button" data-act="cancel"><b>Cancel</b><span>Esc</span></button>');
    } else if (mode) {
      const list = mode === "knife" ? a.knife : a.shoot;
      parts.push(`<div class="mnote">${mode === "knife" ? "Knife who?" : "Fire the " + w.name + " at:"}</div>`);
      list.forEach(t => {
        const odds = oddsText(m, t, mode);
        parts.push(`<button type="button" class="target" data-t="${t.id}"><b>${cap(t.name)}</b><span>${odds}</span></button>`);
      });
      parts.push('<button type="button" data-act="cancel"><b>Cancel</b><span>Esc</span></button>');
    } else {
      // pace: before he moves
      if (!m.moved) {
        parts.push('<div class="mrow">' + Object.keys(D.paces).map(k => {
          const p = D.paces[k];
          const on = (m.dragging ? "crawl" : m.pace) === k;
          const off = m.dragging && k !== "crawl";
          return `<button type="button" class="pace${on ? " on" : ""}" data-pace="${k}" ${off ? "disabled" : ""}><b>${p.label} ${p.sq}</b><span>${p.noise ? "noise " + p.noise : "silent"}</span></button>`;
        }).join("") + "</div>");
        parts.push('<div class="mnote">Then click a green square to go there</div>');
      }
      // actions he can take here
      const acts = [];
      if (a.knife.length) acts.push(["knife", "🗡️ Knife", a.knife.length === 1 ? cap(a.knife[0].name) + ": " + oddsText(m, a.knife[0], "knife") : a.knife.length + " in reach: pick one"]);
      if (a.shoot.length) acts.push(["shoot", "🎯 " + w.name, a.shoot.length === 1 ? cap(a.shoot[0].name) + ": " + oddsText(m, a.shoot[0], "shoot") : a.shoot.length + " in range: pick one"]);
      if (a.binoculars) acts.push(["binoculars", "🔭 Binoculars", "see where the guards within " + D.BINOCULAR_RANGE + " squares will go next"]);
      if (a.freeze) {
        // a guard 3 or more squares off: the base chance; closer is worse, right beside him is certain
        let need = D.FREEZE_SPOT + (m.pace === "crawl" ? 1 : 0) - (Rules.isLit(st, m.c, m.r) ? 1 : 0);
        need = Math.max(2, Math.min(6, need));
        acts.push(["freeze", "✋ Freeze", `his whole turn. A guard who looks his way: ${Rules.chance(need)}% to spot him, ${Rules.chance(Math.max(2, need - 2))}% within 2 squares or right beside him`]);
      }
      if (a.overwatch) acts.push(["overwatch", "👁️ Overwatch", `shoots the first guard who steps into view: ${Rules.chance(w.hit)}% to kill` + (w.farHit ? ` (${Rules.chance(w.farHit)}% beyond ${w.farFrom} squares)` : "") + `; a miss alerts him`]);
      if (a.stone) acts.push(["stone", "🪨 Throw a stone", "lures guards to where it lands"]);
      if (a.papers) acts.push(["papers", "📄 Take the papers", heardText(m, D.PAPERS_NOISE, "the safe door")]);
      if (a.charge) acts.push(["charge", "💣 Set the charge", "goes off when you're clear"]);
      if (a.drag) acts.push(["drag", "Drag the body", "crawl only"]);
      if (a.drop) acts.push(["drop", "Drop the body", ""]);
      acts.forEach(([id, label, note]) => parts.push(`<button type="button" data-act="${id}"><b>${label}</b><span>${note}</span></button>`));
      if (!acts.length && m.moved) parts.push('<div class="mnote">' + (m.acted ? "Nothing more this turn" : "Nothing to do here") + "</div>");
      if (!a.can && !m.acted) { /* nothing */ }
      if (m.acted && !m.moved) parts.push('<div class="mnote">He has acted; he can still move</div>');
      if (!a.knife.length && !a.shoot.length && a.can) {
        parts.push(`<div class="mnote">${w ? "Nobody in range of his " + w.name : "Nobody beside him to knife"}</div>`);
      }
    }
    menu.innerHTML = parts.join("");
    menu.querySelectorAll("[data-pace]").forEach(b => b.addEventListener("click", ev => { ev.stopPropagation(); setPace(b.dataset.pace); }));
    menu.querySelectorAll("[data-act]").forEach(b => b.addEventListener("click", ev => { ev.stopPropagation(); act(b.dataset.act); }));
    menu.querySelectorAll("[data-t]").forEach(b => b.addEventListener("click", ev => { ev.stopPropagation(); strike(b.dataset.t); }));
    menu.hidden = false;
    placeMenu(m);
  }

  // Odds for a knife or a shot at a target: the chance it works, what a failure means, who would hear it
  function oddsText(m, t, kind) {
    if (kind === "knife") {
      const p = Rules.chance(t.need);
      if (t.quiet) return `${p}% silent kill from behind (needs ${t.need}+), ${100 - p}% he struggles and shouts`;
      return `${p}% kill (needs ${t.need}+), ${100 - p}% he fights you off and shouts` + heardSuffix(m, D.SCUFFLE, t.name);
    }
    const w = D.weapons[m.weapon];
    const p = Rules.chance(t.need);
    if (t.lamp) return `${p}% to put it out (needs ${t.need}+), ${t.range} square${t.range === 1 ? "" : "s"}` + heardSuffix(m, w.noise);
    return `${p}% kill (needs ${t.need}+), ${100 - p}% he's alerted; ${t.range} square${t.range === 1 ? "" : "s"}` + heardSuffix(m, w.noise, t.name);
  }

  // " · heard by Sentry 2" for a noise made where the man stands, or nothing
  function heardSuffix(m, radius, except) {
    const who = Rules.hearers(st, m.c, m.r, radius).filter(n => n !== except);
    return who.length ? ` · heard by ${who.join(", ")}` : "";
  }

  function heardText(m, radius, what) {
    const who = Rules.hearers(st, m.c, m.r, radius);
    return who.length ? `${what}: heard by ${who.join(", ")}` : `${what}: nobody near enough to hear`;
  }

  // The menu sits in the top left corner, out of the way; a thin pointer runs from it to the man
  function placeMenu(m) {
    // the corner, a little in from the edge
    const menu = $("menu");
    menu.style.left = MENU_GAP + "px";
    menu.style.top = MENU_GAP + "px";
    // draw the pointer now, then keep it on the man while the menu is open
    drawPointer();
    followMan();
  }

  // Redraw the pointer every frame while the menu is open (the view can turn and the man can move)
  function followMan() {
    // one loop at a time
    if (pointerLoop) return;
    // each frame: redraw, or stop once the menu has closed
    const step = () => {
      if (!menuOpen) { pointerLoop = 0; hidePointer(); return; }
      drawPointer();
      pointerLoop = requestAnimationFrame(step);
    };
    pointerLoop = requestAnimationFrame(step);
  }

  // A thin wedge: wide at the menu's edge, coming to a point just short of the man
  function drawPointer() {
    // the man the menu is for
    const m = man(selected);
    if (!m || !menuOpen) { hidePointer(); return; }
    // where he is on screen, and where the menu is
    const to = Board.screenPos(m.c, m.r, POINTER_HEIGHT);
    const box = menuBox();
    const shape = Pointer.wedge(box, to, { tipGap: POINTER_TIP_GAP, halfWidth: POINTER_HALF_WIDTH });
    // no pointer when he's under the menu or right beside it
    if (!shape) { hidePointer(); return; }
    // draw it
    const svg = $("pointer");
    svg.querySelector("path").setAttribute("d", shape);
    // (an svg has no "hidden" property, so it's the attribute itself)
    svg.removeAttribute("hidden");
  }

  // The menu's box on the stage, in pixels
  function menuBox() {
    const menu = $("menu");
    return { left: menu.offsetLeft, top: menu.offsetTop, width: menu.offsetWidth, height: menu.offsetHeight };
  }

  function hidePointer() {
    $("pointer").setAttribute("hidden", "");
  }

  // =====================================================================
  // Overlays on the board
  // =====================================================================
  function refreshOverlay() {
    if (!st) return;
    const m = man(selected);
    const opts = {};
    if (m && m.alive) opts.selected = { c: m.c, r: m.r };
    // binoculars used this turn: ghosts of the guards' next move (worked out again as your men move)
    if (!busy) opts.ghosts = Rules.forecast(st);

    // picking where to throw a stone: amber squares, and who would hear it land
    if (mode === "stone" && m) {
      opts.stone = { cells: Rules.stoneCells(st, m), noise: D.STONE_NOISE, hover: null };
      const p = hoverCell ? Rules.previewStone(st, m.id, hoverCell.c, hoverCell.r) : null;
      if (p) {
        opts.stone.hover = hoverCell;
        tip(p.heard.length ? `<span class="warn">${p.heard.join(", ")} would hear it and come to look.</span>` : "Nobody would hear it land there.", p.heard.length ? "warn" : "");
      } else tip("Throw the stone: click an amber square. <kbd>Esc</kbd> cancels.");
      Board.setOverlay(opts);
      return;
    }

    // picking a target: red rings
    if (mode && m) {
      const a = Rules.actions(st, m.id);
      const list = mode === "knife" ? a.knife : a.shoot;
      opts.targets = list.map(t => targetSpot(t.id));
      tip("Pick a target: click a red ring, or a name in the menu. <kbd>Esc</kbd> cancels.");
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
        const bits = [`<b>${m.name}: ${pace.label.toLowerCase()} ${p.steps} square${p.steps === 1 ? "" : "s"}.</b>`];
        if (p.seen.length) bits.push(`<span class="bad">In view of ${p.seen.map(n => n + " (" + p.spotChance[n] + "% he spots you)").join(", ")}.</span>`);
        if (p.smelled) bits.push('<span class="bad">100%: the dog will smell you.</span>');
        if (p.heard.length) bits.push(`<span class="warn">100% heard by ${p.heard.join(", ")}: he'll turn round to look, and may spot you (83% close up).</span>`);
        if (p.lit) bits.push('<span class="warn">That square is lit.</span>');
        if (p.outside) bits.push("Outside the wire.");
        if (!p.seen.length && !p.heard.length && !p.smelled) bits.push('<span class="good">Nobody should notice.</span>');
        tip(bits.join(" "), opts.danger ? "bad" : (p.heard.length ? "warn" : ""));
      } else {
        tip(`<b>${m.name}</b>: hover over a green square to see who would see or hear him, then click to go. Click a man for his orders.` +
          (opts.ghosts.length ? ' <span class="good">Blue ghosts: where the guards will go next, if your men stay put.</span>' : ""));
      }
    } else if (m && m.alive && !st.over) {
      tip(busy ? "The guards are moving." : `<b>${m.name}</b> has moved. Click another man, or <b>End turn</b>.`);
    } else tip("");
    Board.setOverlay(opts);
  }

  // Where a target stands on the board
  function targetSpot(id) {
    if (id === "dog") return { c: st.dog.c, r: st.dog.r };
    if (id === "lamp") return { c: Math.floor(D.lamp.x), r: Math.floor(D.lamp.y) };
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
    if (selected !== id) mode = null;
    selected = id;
    refresh();
  }

  function setPace(p) {
    if (busy || !st || st.over) return;
    if (Rules.setPace(st, selected, p)) afterChange();
  }

  function act(id) {
    if (busy || !st || st.over || Board.moving()) return;
    if (id === "cancel") { mode = null; refresh(); return; }
    if (id === "knife" || id === "shoot") {
      const a = Rules.actions(st, selected);
      const list = id === "knife" ? a.knife : a.shoot;
      // only one choice: just do it
      if (list.length === 1) { mode = id; strike(list[0].id); return; }
      mode = mode === id ? null : id;
      openMenu();
      refresh();
      return;
    }
    if (id === "stone") { mode = "stone"; closeMenu(); refresh(); return; }
    if (id === "overwatch") Rules.overwatch(st, selected);
    if (id === "freeze") Rules.freeze(st, selected);
    if (id === "binoculars") Rules.binoculars(st, selected);
    if (id === "papers") Rules.takePapers(st, selected);
    if (id === "charge") Rules.setCharge(st, selected);
    if (id === "drag") Rules.drag(st, selected);
    if (id === "drop") Rules.drop(st, selected);
    afterChange();
    // straight after an action his menu closes unless he can still move
    const m = man(selected);
    if (m && m.moved) closeMenu();
  }

  function strike(targetId) {
    if (mode === "knife") Rules.knife(st, selected, targetId);
    else if (mode === "shoot") Rules.shoot(st, selected, targetId);
    mode = null;
    const m = man(selected);
    if (m && m.moved) closeMenu();
    afterChange();
  }

  function onCell(cell) {
    if (!st || st.over || busy || Board.moving()) return;
    // picking where to throw a stone
    if (mode === "stone") {
      if (Rules.throwStone(st, selected, cell.c, cell.r)) { mode = null; afterChange(); }
      else { mode = null; refresh(); }
      return;
    }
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
    // clicking one of the squad picks him and opens his menu (clicking him again closes it)
    const m = st.squad.find(x => x.alive && x.c === cell.c && x.r === cell.r);
    if (m) {
      if (m.id === selected && menuOpen) { closeMenu(); return; }
      select(m.id);
      openMenu();
      return;
    }
    // otherwise walk there
    if (Rules.previewMove(st, selected, cell.c, cell.r)) {
      closeMenu();
      Rules.moveCommando(st, selected, cell.c, cell.r);
      hoverCell = null;
      reopenAfterMove = true;
      afterChange();
      return;
    }
    // a click on nothing closes the menu
    closeMenu();
  }

  function onHover(cell) {
    hoverCell = cell;
    if (!busy) refreshOverlay();
  }

  function endTurn() {
    if (!st || busy || st.over || Board.moving()) return;
    mode = null;
    closeMenu();
    busy = true;
    hoverCell = null;
    banner("The guards move");
    refresh();
    setTimeout(() => {
      // the rules work out the whole turn, keeping the game after each guard's go
      Rules.endTurn(st, { steps: true });
      const steps = st.steps;
      st.steps = [];
      // then the board shows the guards one at a time
      playGuardSteps(steps, 0, guardsDone);
    }, 600);
  }

  // Show one guard's go: the board as he left it, and what he set off; then the next guard
  function playGuardSteps(steps, i, done) {
    // all shown: the board as the turn ends (the searchlight, men from the barracks)
    if (i >= steps.length) {
      eventLimit = Infinity;
      afterChange();
      waitUntilStill(done);
      return;
    }
    // this guard's go
    const step = steps[i];
    eventLimit = step.events;
    Board.sync(step.snap);
    refresh();
    // once he has stopped and his events have played, the next guard
    waitUntilStill(() => playGuardSteps(steps, i + 1, done));
  }

  // The guards have all moved: your turn again
  function guardsDone() {
    busy = false;
    if (!st.over) {
      banner("Round " + st.round + ": your move", false);
      // the selected man was killed: pick the next one alive
      if (!man(selected).alive) {
        const next = st.squad.find(x => x.alive);
        if (next) selected = next.id;
      }
    }
    refresh();
  }

  // Wait until nobody is walking and the events so far have played, then a short pause
  function waitUntilStill(done) {
    const check = () => {
      const eventsDue = Math.min(eventLimit, st.events.length);
      if (Board.moving() || evDone < eventsDue || performance.now() < holdUntil) { setTimeout(check, 120); return; }
      setTimeout(done, STEP_PAUSE_MS);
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
      if (k === "escape") { if (mode) { mode = null; refresh(); } else closeMenu(); return; }
      if (["1", "2", "3", "4"].includes(k)) { const m = st.squad[+k - 1]; if (m && m.alive) { select(m.id); openMenu(); } return; }
      if (k === "c") setPace("crawl");
      if (k === "s") setPace("sneak");
      if (k === "r") setPace("run");
      if (k === "k") { openMenu(); act("knife"); }
      if (k === "f") { openMenu(); act("shoot"); }
      if (k === "e" || k === "enter") endTurn();
    });
  }

  function setTopView(top) {
    Board.setView(top);
    closeMenu();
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
    Board.onThud(() => Sound.play("thud"));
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
      closeMenu();
      $("startScreen").hidden = false;
    });
    $("again").addEventListener("click", newGame);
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
    newGame, endTurn, select, setPace, act, strike, onCell, openMenu, closeMenu,
    move: (id, c, r) => { selected = id; onCell({ c, r }); }
  };
})();
