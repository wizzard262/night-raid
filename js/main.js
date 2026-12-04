// Night Raid: start-up, the bottom bar, the menu on a man, clicks, keys and the turn flow.
// Layout (Steve, 2026-11-30, v20): everything but the board is in a column down the left; the board fills the rest,
// and every order is on a menu in the top left corner, with a thin pointer to the man you click.
const VERSION = 32;

var Game = (function () {
  const D = DATA;
  const $ = id => document.getElementById(id);

  let st = null;          // the game state (js/rules.js)
  let selected = "K";     // the man whose orders are shown
  let mode = null;        // null, or "knife" / "shoot" while picking a target, or "stone" while picking where to throw
  let menuOpen = false;   // the menu for the selected man (top left, with a pointer to him)
  let pointerLoop = 0;    // the animation frame that keeps the pointer on the man
  const POINTER_HEIGHT = 0.9;     // the pointer aims at the man's chest (board units above the ground)
  const POINTER_TIP_GAP = 14;     // the point stops this many pixels short of him
  const POINTER_HALF_WIDTH = 4;   // half the pointer's width where it leaves the menu, in pixels
  const KNIFE_REACH_MS = 250;     // a knife man reaches his target this long after he lunges
  const BUBBLE_TIP_GAP = 10;      // a target bubble's pointer stops this many pixels short of him
  const TOWER_CHEST = 3.9;        // the tower guard's chest, in board units above the ground
  const FIGURE_HALF_WIDTH = 16;   // half a figure's width on screen, for keeping bubbles off him
  const STEP_PAUSE_MS = 300;      // the pause after each guard's go, before the next guard moves
  let hoverCell = null;   // the square under the mouse
  let evDone = 0;         // how many of st.events have been shown
  let busy = false;       // true while the guards' turn plays out
  let reopenAfterMove = false;
  let gameNumber = 0;      // goes up with each new game or load, so a guards' turn from the old one stops (v31)
  let movesHidden = false; // a click on empty ground hides his move squares until a man is clicked (Steve, v25)

  // =====================================================================
  // Starting and ending
  // =====================================================================
  function newGame() {
    startFrom(Rules.newGame(Date.now() & 0xffffffff), "Round 1: your move");
  }

  // Play on from a game state: a new game, or a save loaded
  function startFrom(state, message) {
    st = state;
    // a guards' turn still playing out belongs to the old game: it stops
    gameNumber++;
    // the knife man, or the first man still alive
    const first = st.squad.find(m => m.id === "K" && m.alive) || st.squad.find(m => m.alive);
    selected = first ? first.id : "K";
    picked = null;
    movesHidden = false;
    shownOnCard = "";
    mode = null;
    hoverCell = null;
    evDone = st.events.length;
    eventLimit = Infinity;
    // the rules keep a step wherever something happens, so the guards react on screen there and then
    st.recordSteps = true;
    busy = false;
    closeMenu();
    $("endScreen").hidden = true;
    Board.hidePapersLabel(false);
    // everything on the table goes and comes back where it is now, nobody walking there
    Board.clear();
    Board.sync(st);
    refresh();
    banner(message);
  }

  // =====================================================================
  // Saving (Steve, v31): one save at a time, kept in the browser; saving again replaces it
  // =====================================================================
  const SAVE_KEY = "nightRaid.save";
  const LOAD_ON_START = "nightRaid.loadOnStart"; // set while the page opens a save's level, so the save loads then

  // =====================================================================
  // The levels (Steve, v32): all three open; picking another one opens the page on it
  // =====================================================================
  function openLevel(n) {
    location.search = "?level=" + n;
  }

  // The level cards on the start screen, and the picked level's briefing under them
  function renderLevels() {
    const here = Levels.get(D.level);
    $("levels").innerHTML = Levels.list.map(l => `<button type="button" class="${l.id === here.id ? "on" : ""}" data-level="${l.id}">
      <b>${l.id}. ${l.name}</b><span>${l.title}</span><span>${l.place}</span><span>${l.weather.name}</span></button>`).join("");
    [...$("levels").querySelectorAll("button")].forEach(b => b.addEventListener("click", () => {
      const n = Number(b.dataset.level);
      // the level being played: nothing to change
      if (n === D.level) return;
      // a raid under way is lost (unless it was saved): ask first
      const underWay = st && !st.over && st.round > 1;
      if (underWay && !window.confirm("Leave this raid for level " + n + "? Anything since your last save is lost.")) return;
      openLevel(n);
    }));
    $("levelOp").textContent = here.title + " · " + here.place;
    // the top of the left column: short, without the weather (it's on the level card)
    $("topOp").textContent = here.title + " · " + here.place.split(", ")[0];
    $("levelBrief").textContent = here.brief;
  }

  // The saved game's text, or null if there's none (or the browser won't keep one)
  function readSave() {
    try { return localStorage.getItem(SAVE_KEY); } catch (err) { return null; }
  }

  // Which level and round the save is, as "the bridge, round 12", or "" if there's no save this game can load
  function saveLabel() {
    // what's kept, if anything
    const text = readSave();
    if (!text) return "";
    // a save from another version of the game can't be loaded
    const info = Rules.saveInfo(text);
    if (!info) return "";
    const level = Levels.get(info.level);
    return level.name.toLowerCase() + ", round " + info.round;
  }

  // Can we save or load right now? Not while a turn or an order is still playing out
  // (a man still walking is fine: the rules have already worked out where he ends up)
  function quiet() {
    return !!st && !busy;
  }

  // Keep the raid as it is now, replacing any save
  function saveGame() {
    if (!quiet() || !Rules.canSave(st)) return;
    // the game as text
    const text = Rules.saveGame(st);
    // into the browser's storage
    try { localStorage.setItem(SAVE_KEY, text); } catch (err) { banner("The browser wouldn't keep the save", true); return; }
    banner("Saved: " + saveLabel());
    refresh();
  }

  // Back to the save
  function loadGame() {
    // not part-way through a turn, unless the raid is over (the end screen's button)
    if (st && !st.over && busy) return;
    const text = readSave() || "";
    // a save of another level: open that level, which then loads the save as it starts (v32)
    const level = Rules.savedLevel(text);
    if (level && level !== D.level) {
      try { sessionStorage.setItem(LOAD_ON_START, "1"); } catch (err) { /* no session storage: just open the level */ }
      openLevel(level);
      return;
    }
    // the save, with fresh dice
    const loaded = Rules.loadGame(text);
    if (!loaded) { banner("There's no save to load", true); return; }
    // play on from there
    startFrom(loaded, "Loaded: round " + loaded.round + ", your move");
  }

  // The Save and Load buttons (and the end screen's Load button): on or off, and which round the save is
  function renderSaveButtons() {
    const label = saveLabel();
    // save: only in our turn, while the raid is on
    $("save").disabled = !(quiet() && Rules.canSave(st));
    // load: only if there's a save
    $("load").disabled = !label || (busy && !st.over);
    // the end screen: the next level after a win
    $("nextLevel").hidden = !(st.over && st.over.win && D.level < Levels.list.length);
    $("load").title = label ? "Back to the save: " + label : "Nothing saved yet";
    $("loadEnd").hidden = !label;
    $("loadEnd").querySelector("b").textContent = label ? "Load save (" + label + ")" : "Load save";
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
    // the Load button shows if there's a save to go back to
    renderSaveButtons();
    $("endScreen").hidden = false;
  }

  // =====================================================================
  // After anything changes: redraw the board, the bars and the menu
  // =====================================================================
  function afterChange() {
    // something happened in stages (a man walking into view, a stone in the air, a shot): show it stage by stage
    if (st.steps && st.steps.length) {
      playOrder();
      return;
    }
    Board.sync(st);
    refresh();
  }

  // Show an order's stages one after another, then the end result; no other orders until it's done
  function playOrder() {
    const steps = st.steps;
    // these steps belong to this game (a load part-way stops them)
    steps.game = gameNumber;
    st.steps = [];
    const reopen = menuOpen;
    busy = true;
    playSteps(steps, 0, () => {
      busy = false;
      refresh();
      // his menu again if it was open
      if (reopen) openMenu();
    });
  }

  function refresh() {
    renderBars();
    renderSaveButtons();
    if (menuOpen) renderMenu();
    renderBubbles();
    refreshOverlay();
    renderInfo();
  }

  // =====================================================================
  // The info card (Steve, v21; v22: by clicking): a picture of whoever you last clicked (or the selected man),
  // and all about him. It bounces when it changes to someone else
  // =====================================================================
  let picked = null;        // the man or guard last clicked: { kind: "man" or "guard", id }
  let shownOnCard = "";     // who the card shows now ("man:A", "guard:3"), so it bounces only when that changes

  // Clicking a man or guard: Hedgerow's pick-up sound, he hops on his base, and his card comes up
  function pick(kind, id) {
    picked = { kind, id };
    Sound.play("select");
    Board.bounce(kind, id);
    renderInfo();
  }

  // Is the one picked still on the board?
  function pickedAlive() {
    if (!picked) return false;
    if (picked.kind === "man") return !!(man(picked.id) && man(picked.id).alive);
    const g = st.guards.find(x => x.id === picked.id);
    return !!(g && g.state !== "dead");
  }

  // Who is on a board square: a man, a guard (the tower guard on any of the tower's squares), or nobody
  function figureAt(cell) {
    if (!cell || !st) return null;
    const m = st.squad.find(x => x.alive && x.c === cell.c && x.r === cell.r);
    if (m) return { kind: "man", id: m.id };
    const onTower = !!D.tower && D.tower.some(([c, r]) => c === cell.c && r === cell.r);
    const g = st.guards.find(x => x.state !== "dead" && (x.tower && !x.boat ? onTower : (x.c === cell.c && x.r === cell.r)));
    if (g) return { kind: "guard", id: g.id };
    return null;
  }

  function renderInfo() {
    const card = $("info");
    if (!st) { card.hidden = true; return; }
    // the man or guard last clicked; else (or once he's dead) the selected man
    let who = pickedAlive() ? picked : null;
    if (!who && selected) who = { kind: "man", id: selected };
    const html = who ? (who.kind === "man" ? manCard(man(who.id)) : guardCard(st.guards.find(g => g.id === who.id))) : "";
    if (!html) { card.hidden = true; shownOnCard = ""; return; }
    card.classList.add("info");
    card.classList.toggle("de", who.kind === "guard");
    card.innerHTML = html;
    card.hidden = false;
    // someone new on the card: it bounces, so you see it change
    const key = who.kind + ":" + who.id;
    if (key !== shownOnCard) bump(card);
    shownOnCard = key;
  }

  // Play the card's bounce from the start (taking the class off and on again restarts it)
  function bump(card) {
    card.classList.remove("bump");
    void card.offsetWidth;
    card.classList.add("bump");
  }

  // A commando's card: his picture, role and weapon with its odds, and what he's doing now
  function manCard(m) {
    if (!m || !m.alive) return "";
    const wet = Rules.swimming(m);
    const pose = m.dragging || wet ? "prone" : ({ crawl: "prone", sneak: "crouch", run: "run" }[m.pace] || "crouch");
    const rows = [];
    // his weapon and its odds
    if (m.weapon) {
      const w = D.weapons[m.weapon];
      rows.push(`<b>${w.name}</b>, silenced: ${weaponOdds(w)}; heard ${w.noise} squares away`);
    }
    const behind = Rules.knifeChance(m, true);
    const front = Rules.knifeChance(m, false);
    rows.push(`<b>Knife${m.knife ? " +" + m.knife : ""}</b>: ${behind}% from behind (silent), ${front}% from the front`);
    if (m.binoculars) rows.push("<b>Binoculars</b>: sees where the guards will go next");
    // the charges still to set
    const left = D.targets.filter(t => !st.charges[t.id]).map(t => t.name);
    if (m.charge && left.length) rows.push(`<b>Carries the charge${left.length > 1 ? "s" : ""}</b> for ${left.join(", ")}`);
    if (m.disguised) rows.push(`<b>In a German uniform</b>: walking, guards further than ${D.DISGUISE_CLOSE} squares off take him for one of theirs`);
    // what he's doing
    const now = [];
    const carrier = st.papers.where === "carried" && st.papers.carrier === m.id;
    now.push(!m.moved && !m.acted ? "Ready" : (m.moved && m.acted ? "Done this turn" : (m.moved ? "Has moved" : "Has acted")));
    now.push(wet ? "swimming" : { prone: "lying flat", crouch: "crouching", run: "on his feet" }[pose]);
    if (m.frozen) now.push("frozen still");
    if (m.overwatch) now.push("on overwatch");
    if (m.dragging) now.push("dragging a body");
    if (carrier) now.push("carrying the papers");
    if (Rules.isOutside(m.c, m.r)) now.push(D.outName);
    // his name greys out once he has moved and acted
    const name = Rules.isDone(m) ? `${m.name}<span class="idone"> · done</span>` : m.name;
    return cardHtml(Board.portrait(m.disguised ? "de" : "uk", pose, Models.kitOfMan(m), "uk"), name, m.role, `<span class="istate calm">${now[0]}</span> · ${now.slice(1).join(", ")}`, rows, Rules.isDone(m));
  }

  // A guard's card: his picture, his rifle, how worried he is and what that means, and how far he sees
  function guardCard(g) {
    if (!g || g.state === "dead") return "";
    const state = st.alarm && g.state !== "dead" ? "hunting" : g.state;
    const what = {
      calm: g.boat ? "Chugging along the river, the searchlight turning" : (g.tower ? "Watching the yard with the searchlight" : (g.turns ? "Standing watch, turning to look about" : "On his rounds")),
      suspicious: `Heard or saw something; going to look (gives up after ${g.look || D.LOOK_TURNS} more turn${(g.look || D.LOOK_TURNS) === 1 ? "" : "s"})`,
      alerted: "Has seen someone: he'll fire his rifle in his turn",
      hunting: "The alarm is up: he shoots anyone he sees"
    }[state] || "";
    const rows = [];
    rows.push(`<b>Kar98k rifle</b>: once the alarm is up, shoots anyone he sees: ${Rules.rifleChance(1)}% to kill at 1 square, ${Rules.rifleChance(D.ENEMY_RANGE)}% at ${D.ENEMY_RANGE}`);
    if (g.dog) rows.push("<b>His dog</b> smells anyone 2 squares away, any direction");
    if (g.tower) rows.push("<b>Searchlight</b>: anyone in its beam is lit");
    const ranges = Rules.sightRanges(st);
    rows.push(`<b>Sees</b> anyone within ${ranges.close} squares (lying flat ${ranges.crawl}), runners or lit men within ${ranges.mid}, ahead of him only; faces ${compass(g.face)}`);
    rows.push(`<b>Spots</b> a man moving in view: ${Rules.chance(D.SEEN_CLOSE)}% close up, ${Rules.chance(D.SEEN_FAR)}% further off`);
    const title = { calm: "Calm", suspicious: "Suspicious", alerted: "Alerted", hunting: "Hunting" }[state];
    const kit = Models.kitOfGuard(g, st.guards.indexOf(g));
    return cardHtml(Board.portrait("de", state === "alerted" || state === "hunting" ? "aim" : "guard", kit), g.name, g.boat ? "On the patrol boat" : (g.tower ? "Up the watchtower" : (g.dog ? "Dog handler" : "Sentry")),
      `<span class="istate ${state}">${title}</span> · ${what}`, rows);
  }

  // Which way a facing (0 east, 90 south, as the rules have it) points, in words
  function compass(face) {
    const names = ["east", "south-east", "south", "south-west", "west", "north-west", "north", "north-east"];
    const i = Math.round((((face % 360) + 360) % 360) / 45) % 8;
    return names[i];
  }

  // The card itself: picture on the left, words on the right; done greys his name
  function cardHtml(img, name, role, status, rows, done) {
    return `<img src="${img}" alt="">
      <div class="itext"><div class="iname${done ? " done" : ""}">${name}</div><div class="irole">${role}</div>
      <div>${status}</div>${rows.map(r => `<div class="irow">${r}</div>`).join("")}</div>`;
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
    if (reopenAfterMove && !st.over && !busy) {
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

  // A guard's rifle shot lands: the roll floats up (and a ricochet if he missed)
  function rifleResult(e, arrives) {
    holdFor(arrives + 0.1);
    setTimeout(() => {
      Board.flash("Bang! " + rolled(e, e.hit ? "hit" : "miss"), e.tc, e.tr, e.hit ? "#e15c44" : "#e9b13c");
      if (!e.hit) Sound.play("miss");
    }, arrives * 1000);
  }

  // A roll as it floats up over the board: a kill roll out of 100 (v24), or a die for spotting
  function rolled(e, outcome) {
    if (e.pct) return `Rolled ${e.roll}, needed ${e.pct} or less: ${outcome}`;
    return `Rolled ${e.roll}, needed ${e.need}+: ${outcome}`;
  }

  function playEvent(e) {
    switch (e.type) {
      case "noise": Board.ripple(e.x, e.y, e.radius); break;
      // the guards' reactions, said out loud and in a speech bubble over them
      case "suspicious": Board.speak("Huh?", e.c, e.r, "#e9b13c"); Sound.say("Huh?", "wonder"); break;
      case "alert": Board.speak("Achtung!", e.c, e.r, "#e15c44", e.tower); Sound.say("Achtung!", "shout"); break;
      case "bark": Board.flash("Woof!", e.c, e.r, "#e15c44"); Sound.play("bark"); break;
      case "alarm": banner("ALARM!", true); Sound.play("alarm"); break;
      case "knife": playKnife(e, rolled(e, e.silent ? "silent kill" : "kill"), "#8fc76f"); break;
      // a shot: tracers fly to the target (a burst for the Sten); what happens waits until they get there
      case "shot": holdFor(Board.muzzle(e.c, e.r, e.tc, e.tr, true, e.weapon === "sten" ? 4 : 1)); Sound.play(e.weapon); break;
      case "kill": Board.flash(e.roll ? rolled(e, "down") : "Down", e.c, e.r, "#8fc76f"); break;
      case "miss":
        if (e.knife) { playKnife(e, rolled(e, "he fights you off"), "#e9b13c"); break; }
        Board.flash(e.pct || e.need ? rolled(e, "miss") : "Miss", e.c, e.r, "#e9b13c"); Sound.play("miss"); break;
      case "rifle":
        // his tracer flies to the man he fired at; the result floats up as it gets there
        Sound.play("rifle");
        rifleResult(e, Board.muzzle(e.c, e.r, e.tc, e.tr, false, 1));
        break;
      // (the thud comes as he lands)
      case "dead": Board.flash("Killed", e.c, e.r, "#e15c44"); break;
      case "papers": Board.flash("Papers taken", e.c, e.r, "#e1e4d6"); Board.hidePapersLabel(true); Sound.play("papers"); break;
      case "charge": Board.flash("Charge set", e.c, e.r, "#8fc76f"); Sound.play("charge"); break;
      case "boom": Sound.play("boom"); break;
      case "stone": playStone(e); break;
      case "lampout": Board.flash(rolled(e, "lamp out"), e.c, e.r, "#8fc76f"); Sound.play("glass"); break;
      case "overwatch": Board.flash("Overwatch", e.c, e.r, "#e9b13c"); Sound.play("watch"); break;
      case "freeze": Board.flash("Frozen", e.c, e.r, "#84c0e2"); break;
      case "door": Board.flash("Creak", e.c, e.r, "#e9b13c"); Sound.play("door"); break;
      case "uniform": Board.flash("In disguise", e.c, e.r, "#8fc76f"); Sound.play("papers"); break;
      case "binoculars": Board.flash("Watching the camp", e.c, e.r, "#84c0e2"); break;
      case "unseen": Board.flash("Guard " + rolled(e, "unseen"), e.c, e.r, "#8fc76f"); break;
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
    const until = D.deadline.name;
    $("dawn").textContent = left > 1 ? until + " in " + left + " rounds" : "Last round before " + until.toLowerCase();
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
    // each level's job: the papers (if it has them), a charge on each target, everyone out
    const job = [];
    if (st.papers.where !== "none") {
      const papers = D.papersName.charAt(0).toUpperCase() + D.papersName.slice(1);
      job.push([st.papers.where === "carried", st.papers.where === "ground" ? papers + ": lying where a man fell" : papers]);
    }
    D.targets.forEach(t => job.push([!!st.charges[t.id], "Charge on " + t.name + " (sapper)"]));
    job.push([!!(allOut && Rules.allCharged(st) && (st.papers.where === "none" || carrier)), D.jobOut]);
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
      // a man who has moved and acted goes grey (Steve, v22)
      return `<button type="button" class="man${m.id === selected ? " sel" : ""}${m.alive ? "" : " gone"}${Rules.isDone(m) ? " done" : ""}" data-id="${m.id}" ${m.alive ? "" : "disabled"}>
        <span class="tok">${m.id}</span>
        <span class="who"><b>${m.name}</b><span>${m.role} · ${w}</span><span class="tags">${tags.join("")}</span></span></button>`;
    }).join("");
    [...$("squad").querySelectorAll(".man")].forEach(b => {
      b.addEventListener("click", () => {
        // his card, the pick-up sound and a hop, then his orders
        pick("man", b.dataset.id);
        select(b.dataset.id);
        openMenu();
      });
    });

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
      // the targets and their odds are in bubbles beside them
      const list = mode === "knife" ? a.knife : a.shoot;
      const what = mode === "knife" ? "Knife who?" : "Fire the " + w.name + " at who?";
      const how = list.length === 1 ? "Click his bubble or the red ring, or press Enter" : "Click a bubble or a red ring";
      parts.push(`<div class="mnote">${what} ${how}. The odds are in each bubble.</div>`);
      parts.push('<button type="button" data-act="cancel"><b>Cancel</b><span>Esc</span></button>');
    } else {
      // moving: the coloured squares on the board say how (no pace to pick first)
      if (!m.moved) {
        const how = m.dragging ? "green squares only while he drags the body" : "green crawl, yellow sneak, orange run";
        parts.push(`<div class="mnote">To move, click a coloured square: ${how}. Hover one for the odds.</div>`);
      }
      // actions he can take here
      const acts = [];
      if (a.knife.length) acts.push(["knife", "🗡️ Knife", a.knife.length === 1 ? cap(a.knife[0].name) + ": " + oddsText(m, a.knife[0], "knife") : a.knife.length + " in reach: pick one"]);
      if (a.shoot.length) acts.push(["shoot", "🎯 " + w.name, a.shoot.length === 1 ? cap(a.shoot[0].name) + ": " + oddsText(m, a.shoot[0], "shoot") : a.shoot.length + " in range: pick one"]);
      if (a.binoculars) acts.push(["binoculars", "🔭 Binoculars", "see where the guards within " + D.BINOCULAR_RANGE + " squares will go next"]);
      if (a.freeze) {
        // a guard 3 or more squares off: the base chance; closer is worse, right beside him is certain
        // he drops flat to freeze, so it's always the lying-flat chance
        let need = D.FREEZE_SPOT + 1 - (Rules.isLit(st, m.c, m.r) ? 1 : 0);
        need = Math.max(2, Math.min(6, need));
        acts.push(["freeze", "✋ Freeze", `his whole turn. A guard who looks his way: ${Rules.chance(need)}% to spot him, ${Rules.chance(Math.max(2, need - 2))}% within 2 squares or right beside him`]);
      }
      if (a.overwatch) acts.push(["overwatch", "👁️ Overwatch", `shoots the first guard who steps into view: ${weaponOdds(w)}; a miss alerts him`]);
      if (a.stone) acts.push(["stone", "🪨 Throw a stone", "lures guards to where it lands"]);
      if (a.papers) acts.push(["papers", "📄 Take the papers", heardText(m, D.PAPERS_NOISE, "the safe door")]);
      if (a.charge) {
        const target = D.targets.find(t => t.id === a.chargeTarget);
        acts.push(["charge", "💣 Set the charge", "on " + target.name + "; it all goes off when you're clear"]);
      }
      if (a.uniform) acts.push(["uniform", "🪖 Put on his uniform", `walking, guards further than ${D.DISGUISE_CLOSE} squares off take him for one of theirs`]);
      // after moving, dragging is his action and gives him a second move, crawling (Steve, v22)
      if (a.drag) acts.push(["drag", "Drag the body", a.dragForAction ? "instead of acting: crawl again, pulling it" : "crawl only"]);
      // beside a body but he has moved and acted: next turn
      if (a.dragLater) parts.push('<div class="mnote">Beside a body: he can drag it next turn</div>');
      if (a.drop) acts.push(["drop", "Drop the body", ""]);
      acts.forEach(([id, label, note]) => parts.push(`<button type="button" data-act="${id}"><b>${label}</b><span>${note}</span></button>`));
      if (!acts.length && m.moved) parts.push('<div class="mnote">' + (m.acted ? "Nothing more this turn" : "Nothing to do here") + "</div>");
      if (!a.can && !m.acted) { /* nothing */ }
      if (m.acted && !m.moved) parts.push('<div class="mnote">He has acted; he can still move</div>');
      if (a.can && Rules.swimming(m)) parts.push('<div class="mnote">In the river he can only swim (a crawl). No fighting in the water.</div>');
      else if (!a.knife.length && !a.shoot.length && a.can) {
        parts.push(`<div class="mnote">${w ? "Nobody in range of his " + w.name : "Nobody beside him to knife"}</div>`);
      }
    }
    menu.innerHTML = parts.join("");
    menu.querySelectorAll("[data-act]").forEach(b => b.addEventListener("click", ev => { ev.stopPropagation(); act(b.dataset.act); }));
    menu.querySelectorAll("[data-t]").forEach(b => b.addEventListener("click", ev => { ev.stopPropagation(); strike(b.dataset.t); }));
    menu.hidden = false;
    placeMenu(m);
  }

  // Odds for a knife or a shot at a target: the chance it works (it falls with distance, v24), what a failure
  // means, who would hear it
  function oddsText(m, t, kind) {
    const p = t.pct;
    if (kind === "knife") {
      if (t.quiet) return `${p}% silent kill from behind, ${100 - p}% he struggles and shouts`;
      return `${p}% kill, ${100 - p}% he fights you off and shouts` + heardSuffix(m, D.SCUFFLE, t.name);
    }
    const w = D.weapons[m.weapon];
    const away = `${t.range} square${t.range === 1 ? "" : "s"} away`;
    if (t.lamp) return `${p}% to put it out, ${away}` + heardSuffix(m, w.noise);
    return `${p}% kill, ${100 - p}% he's alerted; ${away}` + heardSuffix(m, w.noise, t.name);
  }

  // A weapon's odds in words: "70% at 1 square, 40% at 4"
  function weaponOdds(w) {
    return `${Rules.weaponChance(w, 1)}% to kill at 1 square, ${Rules.weaponChance(w, w.range)}% at ${w.range}`;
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

  // The menu sits in the left column; a thin pointer runs from it across to the man
  function placeMenu(m) {
    // draw the pointer now, then keep it on the man while the menu is open
    drawPointer();
    followMan();
  }

  // Where the board is on the page: the pointers are drawn over the whole page, the board works in its own pixels
  function stageOffset() {
    const r = $("stage").getBoundingClientRect();
    return { x: r.left, y: r.top };
  }

  // A board point or box, moved to page pixels
  function onPage(p, off) {
    return { x: p.x + off.x, y: p.y + off.y };
  }
  function boxOnPage(b, off) {
    return { left: b.left + off.x, top: b.top + off.y, width: b.width, height: b.height };
  }

  // Redraw the pointers every frame while the menu or the target bubbles are up (the view can turn and men can move)
  function followMan() {
    // one loop at a time
    if (pointerLoop) return;
    // each frame: redraw, or stop once there's nothing to point from
    const step = () => {
      if (!menuOpen && !bubblesUp()) { pointerLoop = 0; hidePointer(); return; }
      drawPointer();
      pointerLoop = requestAnimationFrame(step);
    };
    pointerLoop = requestAnimationFrame(step);
  }

  // The pointers: a thin green wedge from the menu to the man, and a red one from each target's bubble to him
  function drawPointer() {
    const shapes = [];
    const off = stageOffset();
    // the menu's: wide at the menu's edge, coming to a point just short of the man
    const m = man(selected);
    if (m && menuOpen) {
      const to = onPage(Board.screenPos(m.c, m.r, POINTER_HEIGHT), off);
      const shape = Pointer.wedge(menuBox(), to, { tipGap: POINTER_TIP_GAP, halfWidth: POINTER_HALF_WIDTH });
      // (none when he's under the menu or right beside it)
      if (shape) shapes.push({ d: shape, kind: "" });
    }
    // each target bubble's, after moving the bubbles to where they cover nobody
    placeBubbles().forEach(b => {
      const shape = Pointer.wedge(boxOnPage(b.box, off), onPage(b.to, off), { tipGap: BUBBLE_TIP_GAP, halfWidth: POINTER_HALF_WIDTH });
      if (shape) shapes.push({ d: shape, kind: "aim" });
    });
    // nothing to draw
    if (!shapes.length) { hidePointer(); return; }
    // draw them
    const svg = $("pointer");
    svg.innerHTML = shapes.map(s => `<path class="${s.kind}" d="${s.d}"/>`).join("");
    // (an svg has no "hidden" property, so it's the attribute itself)
    svg.removeAttribute("hidden");
  }

  // =====================================================================
  // Picking a target: a bubble beside each one with the odds, pointing at him
  // =====================================================================
  // The targets on offer, while picking one for the knife or a gun
  function targetList() {
    if (busy || !st || st.over) return [];
    if (mode !== "knife" && mode !== "shoot") return [];
    const a = Rules.actions(st, selected);
    return mode === "knife" ? a.knife : a.shoot;
  }

  function bubblesUp() {
    return $("bubbles").children.length > 0;
  }

  // One bubble a target: his name and the odds; click it to strike
  function renderBubbles() {
    const box = $("bubbles");
    const list = targetList();
    const m = man(selected);
    // nothing to pick: no bubbles
    if (!list.length || !m) {
      box.innerHTML = "";
      return;
    }
    // the bubbles
    box.innerHTML = list.map(t => `<button type="button" class="bubble" data-t="${t.id}"><b>${cap(t.name)}</b><span>${oddsText(m, t, mode)}</span></button>`).join("");
    // a click on one strikes him
    box.querySelectorAll("[data-t]").forEach(b => b.addEventListener("click", ev => {
      ev.stopPropagation();
      strike(b.dataset.t);
    }));
    // put them in place now, and keep them there as the view turns
    drawPointer();
    followMan();
  }

  // Move each bubble to a spot near its target that covers no other man, guard or bubble, or the tip.
  // Gives each bubble's box and its target's point, in the board's pixels.
  function placeBubbles() {
    const list = targetList();
    const bubbles = [...$("bubbles").children];
    if (!list.length || bubbles.length !== list.length) return [];
    const stage = $("stage");
    const bounds = { width: stage.clientWidth, height: stage.clientHeight };
    // what not to cover: every man and guard, and the tip at the foot of the board
    const avoid = figureBoxes();
    if (!$("tip").hidden) avoid.push(boxOf($("tip")));
    if (!$("info").hidden) avoid.push(boxOf($("info")));
    // each target in turn; each bubble placed is one more thing for the next to avoid
    const placed = [];
    list.forEach((t, i) => {
      const bubble = bubbles[i];
      const to = targetPoint(t.id);
      const size = { width: bubble.offsetWidth, height: bubble.offsetHeight };
      const box = Pointer.placeBubble(to, size, avoid, bounds);
      bubble.style.left = box.left + "px";
      bubble.style.top = box.top + "px";
      avoid.push(box);
      placed.push({ box, to });
    });
    return placed;
  }

  // Where a target's chest is on the screen (the tower guard is up his tower)
  function targetPoint(id) {
    const s = targetSpot(id);
    const height = s.tower ? TOWER_CHEST : POINTER_HEIGHT;
    return Board.screenPos(s.c, s.r, height);
  }

  // A box round every living man, guard and the dog on screen, from his feet to above his head
  function figureBoxes() {
    const boxes = [];
    // one figure: from his feet up to his badge
    const add = (c, r, low, high) => {
      const foot = Board.screenPos(c, r, low);
      const head = Board.screenPos(c, r, high);
      const left = Math.min(foot.x, head.x) - FIGURE_HALF_WIDTH;
      const width = Math.abs(foot.x - head.x) + FIGURE_HALF_WIDTH * 2;
      boxes.push({ left, top: head.y - 10, width, height: foot.y - head.y + 20 });
    };
    // the squad
    st.squad.filter(m => m.alive).forEach(m => add(m.c, m.r, 0, 1.4));
    // the guards (the tower guard up on his platform)
    st.guards.filter(g => g.state !== "dead").forEach(g => {
      if (g.tower) {
        const s = targetSpot(g.id);
        add(s.c, s.r, TOWER_CHEST - 0.9, TOWER_CHEST + 1.2);
      } else add(g.c, g.r, 0, 1.9);
    });
    // the dogs
    st.dogs.filter(dg => dg.alive).forEach(dg => add(dg.c, dg.r, 0, 0.6));
    return boxes;
  }

  // An element's box on the stage, in pixels
  function boxOf(el) {
    return { left: el.offsetLeft, top: el.offsetTop, width: el.offsetWidth, height: el.offsetHeight };
  }

  // Enter while picking a target, with only one on offer: strike him
  function fireAtOnlyTarget() {
    const list = targetList();
    if (list.length !== 1) return false;
    strike(list[0].id);
    return true;
  }

  // The menu's box on the page, in pixels
  function menuBox() {
    const r = $("menu").getBoundingClientRect();
    return { left: r.left, top: r.top, width: r.width, height: r.height };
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
    // binoculars used this turn: ghosts of the guards' next move (worked out again as your men move)
    if (!busy) opts.ghosts = Rules.forecast(st);
    // clicked off him onto empty ground: no ring, no move squares, until a man is clicked again
    if (movesHidden && !mode) {
      tip(busy ? "Watch the guards…" : "Click a man for his orders.");
      Board.setOverlay(opts);
      return;
    }
    if (m && m.alive) opts.selected = { c: m.c, r: m.r };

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
      tip("Pick a target: click his bubble or his red ring. <kbd>Esc</kbd> cancels.");
      Board.setOverlay(opts);
      return;
    }

    // where he can walk, and the hovered path
    const canMove = m && m.alive && !m.moved && !busy && !st.over;
    if (canMove) {
      // every square he can reach, coloured by the quietest pace that gets him there
      const reach = Rules.reachByPace(st, m);
      opts.reach = [...reach.values()].map(n => ({ c: n.c, r: n.r, pace: n.pace, lit: Rules.isLit(st, n.c, n.r) }));
      const p = hoverCell ? Rules.previewAt(st, m.id, hoverCell.c, hoverCell.r) : null;
      if (p) {
        opts.path = [[m.c, m.r]].concat(p.path);
        opts.noise = p.noise;
        opts.danger = p.seen.length > 0 || p.smelled;
        const pace = D.paces[p.pace];
        const sound = pace.noise ? `heard ${pace.noise} square${pace.noise === 1 ? "" : "s"} away` : "silent";
        const bits = [`<b>${m.name}: ${pace.label.toLowerCase()} ${p.steps} square${p.steps === 1 ? "" : "s"}</b> (${sound}).`];
        if (p.seen.length) bits.push(`<span class="bad">In view of ${p.seen.map(n => n + " (" + p.spotChance[n] + "% he spots you)").join(", ")}.</span>`);
        if (p.smelled) bits.push('<span class="bad">100%: the dog will smell you.</span>');
        if (p.heard.length) bits.push(`<span class="warn">100% heard by ${p.heard.join(", ")}: he'll turn round to look, and may spot you (83% close up).</span>`);
        if (p.lit) bits.push('<span class="warn">That square is lit.</span>');
        if (p.door) bits.push('<span class="warn">Through a door: it creaks.</span>');
        if (p.swim) bits.push("Into the river: from there he can only swim.");
        if (p.outside) bits.push(D.outName.charAt(0).toUpperCase() + D.outName.slice(1) + ".");
        if (!p.seen.length && !p.heard.length && !p.smelled) bits.push('<span class="good">Nobody should notice.</span>');
        tip(bits.join(" "), opts.danger ? "bad" : (p.heard.length ? "warn" : ""));
      } else {
        tip(`<b>${m.name}</b>: <span class="good">green</span> crawl (silent, seen only 2 away), <span class="pace-sneak">yellow</span> sneak (heard 1 away), <span class="pace-run">orange</span> run (heard 3 away, seen further). Hover a square for the odds, click to go.` +
          (opts.ghosts.length ? ' <span class="good">Blue ghosts: where the guards will go next, if your men stay put.</span>' : ""));
      }
    } else if (m && m.alive && !st.over) {
      tip(busy ? (st.phase === "guards" ? "The guards are moving." : "Watch the guards…") : `<b>${m.name}</b> has moved. Click another man, or <b>End turn</b>.`);
    } else tip("");
    Board.setOverlay(opts);
  }

  // Where a target stands on the board
  function targetSpot(id) {
    const dg = st.dogs.find(d => d.id === id);
    if (dg) return { c: dg.c, r: dg.r };
    if (id === "lamp") return { c: Math.floor(D.lamp.x), r: Math.floor(D.lamp.y) };
    const g = st.guards.find(x => x.id === id);
    if (g.tower && !g.boat) return { c: D.searchlight.x - 0.5, r: D.searchlight.y - 0.5, tower: true };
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
    // his move squares show again
    movesHidden = false;
    // his card comes up too (a guard clicked since stays until then)
    picked = { kind: "man", id };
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
      // show each target's bubble with the odds; click one to strike (picking the weapon again cancels)
      if (!list.length) return;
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
    if (id === "uniform") Rules.putOnUniform(st, selected);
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
    if (!st || st.over) return;
    // while the guards move, a click on a man or guard still brings up his card
    if (busy || Board.moving()) {
      const who = figureAt(cell);
      if (who) pick(who.kind, who.id);
      return;
    }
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
      pick("man", m.id);
      select(m.id);
      openMenu();
      return;
    }
    // clicking a guard brings up his card; the man's menu stays open
    const who = figureAt(cell);
    if (who && who.kind === "guard") {
      pick("guard", who.id);
      return;
    }
    // otherwise walk there (only onto a move square he can see)
    if (!movesHidden && Rules.previewAt(st, selected, cell.c, cell.r)) {
      closeMenu();
      Rules.moveAt(st, selected, cell.c, cell.r);
      hoverCell = null;
      reopenAfterMove = true;
      afterChange();
      return;
    }
    // a click on empty ground: his menu closes and his move squares go, so the light and the sight cones show
    // (Steve, v25)
    closeMenu();
    movesHidden = true;
    hoverCell = null;
    refreshOverlay();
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
    const thisGame = gameNumber;
    setTimeout(() => {
      // a save was loaded meanwhile: this turn is gone
      if (thisGame !== gameNumber) return;
      // the rules work out the whole turn, keeping the game after each guard's go
      Rules.endTurn(st, { steps: true });
      const steps = st.steps;
      steps.game = thisGame;
      st.steps = [];
      // then the board shows the guards one at a time
      playSteps(steps, 0, guardsDone);
    }, 600);
  }

  // Show one step (a guard's go, or a moment in an order): the board as it was then, and what had happened by then;
  // then the next step
  function playSteps(steps, i, done) {
    // a save was loaded (or a new game started) part-way through: stop showing the old turn
    if (steps.game !== gameNumber) return;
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
    waitUntilStill(() => playSteps(steps, i + 1, done));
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
      if (k === "k") { openMenu(); act("knife"); }
      if (k === "f") { openMenu(); act("shoot"); }
      if (k === "enter" && fireAtOnlyTarget()) return;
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
    // his footsteps as he walks: quiet crawling, medium sneaking, loud running (Steve, v26)
    Board.onStep(id => {
      const m = man(id);
      if (!m) return;
      const pace = m.dragging ? "crawl" : m.pace;
      Sound.play({ crawl: "stepCrawl", sneak: "stepSneak", run: "stepRun" }[pace] || "stepSneak");
    });
    bindKeys();
    $("endTurn").addEventListener("click", endTurn);
    $("viewTilt").addEventListener("click", () => setTopView(false));
    $("viewTop").addEventListener("click", () => setTopView(true));
    $("start").addEventListener("click", () => {
      Sound.init();
      $("startScreen").hidden = true;
      // a raid that's over starts again
      if (!st || st.over) newGame();
      Board.resize();
    });
    $("help").addEventListener("click", () => {
      $("start").querySelector("b").textContent = st ? "Back to the raid" : "Start the raid";
      closeMenu();
      $("startScreen").hidden = false;
    });
    $("again").addEventListener("click", newGame);
    $("save").addEventListener("click", saveGame);
    $("load").addEventListener("click", loadGame);
    $("loadEnd").addEventListener("click", loadGame);
    $("nextLevel").addEventListener("click", () => openLevel(D.level + 1));
    $("pickLevel").addEventListener("click", () => {
      $("endScreen").hidden = true;
      $("start").querySelector("b").textContent = "Play this level again";
      $("startScreen").hidden = false;
    });
    $("sound").addEventListener("click", () => {
      Sound.init();
      Sound.setMuted(!Sound.isMuted());
      $("sound").querySelector("b").textContent = Sound.isMuted() ? "Sound off" : "Sound on";
    });
    // the levels to pick from, and a game behind the briefing
    renderLevels();
    newGame();
    // opened to load a save of this level: load it and go straight in
    let loadNow = false;
    try { loadNow = sessionStorage.getItem(LOAD_ON_START) === "1"; sessionStorage.removeItem(LOAD_ON_START); } catch (err) { loadNow = false; }
    if (loadNow) {
      $("startScreen").hidden = true;
      loadGame();
    }
    setInterval(pumpEvents, 100);
  }

  window.addEventListener("load", () => {
    const ready = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
    Promise.race([ready, new Promise(r => setTimeout(r, 1500))]).then(boot);
  });

  return {
    get state() { return st; },
    newGame, saveGame, loadGame, endTurn, select, setPace, act, strike, onCell, openMenu, closeMenu,
    move: (id, c, r) => { selected = id; onCell({ c, r }); }
  };
})();
