// Night Raid: the three levels (Steve, v32). Each one is a map, its guards, its job, its weather and its deadline.
// Levels.apply(DATA, n) copies level n's map onto DATA, so the rules and the board read it as they always have.
// In the page the level comes from the address (?level=2); Node's tests pick one with Rules.useLevel(n).
//
// Levels 2 and 3 are drawn as text, one string a row (24 across, 16 down):
//   .  open ground          T  a tree (blocks sight and movement)    c  crates     s  sandbags
//   ~  river (men swim)     =  the bridge's deck                      #  barbed wire (blocks movement only)
//   W  a wall of a room     D  a door (walk through it; it blocks sight, and creaks when one of our men opens it)
//   H  a hut (solid, listed in huts too)   1 2 3  the targets for the charges
var Levels = (function () {
  // Every map key a level sets; one a level leaves out is cleared, so nothing carries over from another level
  const MAP_KEYS = [
    "huts", "crates", "sandbags", "trees", "water", "deck", "walls", "doors", "wire", "fence", "gap", "outsideX",
    "lamp", "bell", "hqDoor", "papersName", "papersLabel", "barracksDoor", "paths", "searchlight", "tower", "guards",
    "starts", "targets", "weather", "START_TIME", "DAWN_ROUND", "DAWN_LIGHT_ROUNDS", "dawn", "deadline", "woods",
    "id", "name", "title", "place", "brief", "opening", "jobOut", "outName", "winText"
  ];
  // What a key is when a level doesn't set it
  const EMPTY = { huts: [], crates: [], sandbags: [], trees: [], water: [], deck: [], walls: [], doors: [], wire: [], paths: [], targets: [], guards: [], woods: [] };

  // Read a map drawn as text: the squares of each kind, and each target's squares
  function parse(rows) {
    const out = { trees: [], crates: [], sandbags: [], water: [], deck: [], walls: [], doors: [], wire: [], huts: [], targetCells: {} };
    // each character a square
    rows.forEach((row, r) => {
      [...row].forEach((ch, c) => {
        const at = [c, r];
        if (ch === "T") out.trees.push(at);
        if (ch === "c") out.crates.push(at);
        if (ch === "s") out.sandbags.push(at);
        if (ch === "~") out.water.push(at);
        if (ch === "=") out.deck.push(at);
        if (ch === "W") out.walls.push(at);
        if (ch === "D") out.doors.push(at);
        if (ch === "#") out.wire.push(at);
        if (ch === "H") out.huts.push(at);
        // a target's squares, by its number
        if (ch >= "1" && ch <= "9") {
          if (!out.targetCells[ch]) out.targetCells[ch] = [];
          out.targetCells[ch].push(at);
        }
      });
    });
    return out;
  }

  // =====================================================================
  // Level 1: the radar post (the first level, unchanged)
  // =====================================================================
  const radar = {
    id: 1,
    name: "The radar post",
    title: "Operation Nightjar",
    place: "Normandy · 02:40",
    opening: "The wire is cut. Get the papers, set the charge, get out.",
    brief: "Slip through the cut wire into a German radar post. Take the radar papers from the HQ safe, set a charge on the dish, and get everyone back out through the gap.",
    // ---- The camp ----
    huts: [
      { x: 8, y: 2, w: 5, h: 4, name: "Kommandantur", doorAt: 10 },
      { x: 15, y: 2, w: 6, h: 3, name: "Kaserne", doorAt: 17 },
      { x: 15, y: 10, w: 4, h: 3, name: "Funkmess" }
    ],
    crates: [[9, 10], [10, 10], [10, 11], [5, 5], [6, 5], [12, 12]],
    targets: [{ id: "dish", name: "the radar dish", model: "dish", cells: [[19, 10], [20, 10], [19, 11], [20, 11]] }],
    tower: [[19, 6], [20, 6], [19, 7], [20, 7]],
    fence: { x0: 2, x1: 22, y0: 1, y1: 15 },
    gap: [[2, 10], [2, 11]],          // where the sapper cut the wire before the game starts
    outsideX: 1,                      // a man in column 0 or 1 is outside the wire
    lamp: { x: 12.5, y: 8.5, r: 2.5 }, // a lamp post: squares this close are lit
    bell: [13, 7],                    // the alarm bell (just to look at)
    hqDoor: [10, 6],                  // stand here to take the papers from the safe
    papersName: "the radar papers",
    papersLabel: "PAPERS: take them at this door",
    barracksDoor: [17, 5],            // where more men come out once the alarm is up
    // worn dirt paths on the ground, in squares (just to look at)
    paths: [
      [[0.5, 10.5], [2.5, 10.8], [5, 9.5], [8, 8.2], [10.5, 6.8]],
      [[7, 6.6], [14.5, 6.6], [17.5, 5.6]],
      [[14.5, 6.6], [14.5, 13.6]],
      [[6.5, 12], [6.5, 14.5], [18.5, 14.5]],
      [[14.5, 9.5], [18.6, 9.3]]
    ],
    // the woods round the camp, just to look at: the outside columns (but not the way in) and the top row
    woods: woodsOfRadar(),
    // The searchlight on the tower sweeps to and fro between two angles (degrees, 0 = east, 90 = south)
    searchlight: { x: 20, y: 7, from: 148, to: 204, step: 14, start: 176, half: 7, range: 11 },
    // ---- The guards ----
    // route: the squares he walks to and fro along; turns: he stands still and turns between these
    guards: [
      { id: "1", name: "Sentry 1", c: 6, r: 12, face: 90, route: [[6, 12], [6, 14], [9, 14]] },
      { id: "2", name: "Sentry 2", c: 14, r: 8, face: 90, route: [[14, 8], [14, 13]] },
      { id: "3", name: "Sentry 3", c: 14, r: 6, face: 180, route: [[14, 6], [7, 6]] },
      { id: "4", name: "Dog handler", c: 18, r: 14, face: 180, route: [[18, 14], [12, 14]], dog: true, dogAt: [19, 14] },
      { id: "5", name: "Sentry 5", c: 16, r: 9, face: 180, turns: [180, 0] },
      { id: "T", name: "Tower guard", c: 19, r: 6, face: 180, tower: true }
    ],
    starts: [[1, 9], [1, 10], [1, 11], [1, 12]],
    weather: { name: "Clear night", midCut: 0, farCut: 0, noiseScale: 1, duskRounds: 0 },
    // ---- Dawn (Steve, 2026-11-30) ----
    START_TIME: 160,       // 02:40, in minutes after midnight
    DAWN_ROUND: 20,        // out by the end of this round, or the mission fails
    DAWN_LIGHT_ROUNDS: 5,  // over the last this-many rounds the sky lightens: guards see anyone 1 square further each round
    dawn: true,
    deadline: { name: "Dawn", fail: "Dawn breaks over the camp and the squad is caught inside. The raid has failed.", last: "Last round before dawn: get everyone out now." },
    jobOut: "Everyone out through the wire",
    outName: "outside the wire",
    winText: "The dish goes up behind you as you slip into the woods with the papers."
  };

  // Level 1's woods: columns 0-1 (but not rows 8-13, the way in), column 23 and the top row
  function woodsOfRadar() {
    const cells = [];
    for (let r = 0; r < 16; r++) {
      if (r < 8 || r > 13) { cells.push([0, r]); cells.push([1, r]); }
      cells.push([23, r]);
    }
    for (let c = 2; c < 23; c++) cells.push([c, 0]);
    return cells;
  }

  // =====================================================================
  // Level 2: the bridge at dusk (Steve's pick, 2026-12-04)
  // =====================================================================
  const bridgeMap = parse([
    "TTTTTTTTTT~~~~TTTTTTTTTT",
    "TT........~~~~.........T",
    "TT........~~~~.WWWWWWW.T",
    "TT..TT....~~~~.W..W..W.T",
    "....T...s.~~~~.W..D..D.T",
    "........s.~~~~.W..W..W.T",
    "..T.......1~~2.WDWWWWW.T",
    ".....c....====.........T",
    ".....c....====.........T",
    "..........1~~2.s...cc..T",
    "...TT...s.~~~~.s.......T",
    "....T...s.~~~~....TT...T",
    "..........~~~~....T...cT",
    "TT........~~~~.........T",
    "TT........~~~~.........T",
    "TTTTTTTTTT~~~~TTTTTTTTTT"
  ]);
  const bridge = {
    id: 2,
    name: "The bridge",
    title: "Operation Kingfisher",
    place: "The river Orne · 21:20, dusk",
    opening: "Dusk on the river. Charge both piers, then get back to the west edge.",
    brief: "Blow the road bridge before the convoy crosses. The sapper sets a charge on the piers at both ends: cross the bridge, or swim the river. Swimming is silent but slow, and a patrol boat sweeps its searchlight over the water. River mist shortens how far the guards see, but the light only fades over the first rounds.",
    trees: bridgeMap.trees, crates: bridgeMap.crates, sandbags: bridgeMap.sandbags, water: bridgeMap.water, deck: bridgeMap.deck,
    walls: bridgeMap.walls, doors: bridgeMap.doors,
    rooms: [{ name: "Wachhaus", x: 15, y: 2, w: 7, h: 5 }],
    targets: [
      { id: "west", name: "the west pier", model: "pier", cells: bridgeMap.targetCells["1"] },
      { id: "east", name: "the east pier", model: "pier", cells: bridgeMap.targetCells["2"] }
    ],
    outsideX: 1,
    lamp: { x: 14.5, y: 6.5, r: 2.2 },
    barracksDoor: [16, 7],
    paths: [
      [[0.5, 7.5], [5, 7.5], [10, 7.5]],
      [[14, 7.5], [22.5, 7.5]],
      [[16.5, 7], [16.5, 6.5]],
      [[22.5, 7.5], [22.5, 1.5]]
    ],
    // the patrol boat's searchlight turns all the way round, a step each guards' turn; it shines from the boat
    searchlight: { boat: true, spin: true, step: 45, start: 180, half: 8, range: 8 },
    guards: [
      { id: "1", name: "Bridge guard W", c: 9, r: 7, face: 180, turns: [180, 270, 180, 90] },
      { id: "2", name: "Bridge guard E", c: 14, r: 8, face: 180, turns: [180, 90, 180, 270] },
      { id: "3", name: "Bank patrol", c: 7, r: 1, face: 90, route: [[7, 1], [7, 14]] },
      { id: "4", name: "Road patrol", c: 17, r: 8, face: 0, route: [[17, 8], [22, 8], [22, 1]] },
      { id: "5", name: "Dog handler", c: 16, r: 13, face: 0, route: [[16, 13], [22, 13]], dog: true, dogAt: [15, 13] },
      { id: "6", name: "Sergeant", c: 17, r: 4, face: 90, turns: [90, 180] },
      { id: "7", name: "Sentry 7", c: 19, r: 10, face: 180, turns: [180, 90] },
      { id: "B", name: "Patrol boat", c: 12, r: 10, face: 90, tower: true, boat: true, route: [[12, 10], [12, 14]] }
    ],
    starts: [[1, 6], [1, 7], [1, 8], [1, 9]],
    weather: { name: "River mist at dusk", midCut: 2, farCut: 2, noiseScale: 1, duskRounds: 3 },
    START_TIME: 1280,      // 21:20
    DAWN_ROUND: 18,        // the convoy crosses then
    DAWN_LIGHT_ROUNDS: 0,
    dawn: false,
    deadline: { name: "Convoy", fail: "The convoy rolls onto the bridge before it blows. The raid has failed.", last: "Last round before the convoy: get everyone back now." },
    jobOut: "Everyone back to the west edge",
    outName: "back at the west edge",
    winText: "The bridge drops into the river behind you as you slip back into the trees."
  };

  // =====================================================================
  // Level 3: the rocket site in the forest, in heavy rain (Steve's pick, 2026-12-04)
  // =====================================================================
  const rocketMap = parse([
    "TTTTTTTTTTTTTTTTTTTTTTTT",
    "T.T####################T",
    "...#.TT....TT.......TT#T",
    "........TT...c222.....#T",
    ".........T...T....HHHH#T",
    "...#..............HHHH#T",
    "...#.TT.T.WWWWW.T.HHHH#T",
    "TTT#..T...D...W.T.....#T",
    "TTT#...T..W...WT....T.#T",
    "TTT#T.....WWDWW..T...T#T",
    "TTT#..................#T",
    "TTT#..111c.......c333.#T",
    "TTT#.......TTT..T.....#T",
    "TTT#.TT..T......T..TT.#T",
    "TTT####################T",
    "TTTTTTTTTTTTTTTTTTTTTTTT"
  ]);
  const rockets = {
    id: 3,
    name: "The rocket site",
    title: "Operation Woodcock",
    place: "Forêt d'Éawy · 02:00, heavy rain",
    opening: "Rain in the forest. Wreck the three ramps, take the firing tables, get out.",
    brief: "Wreck three rocket launch ramps hidden in a dark forest, and take the firing tables from the control bunker. The trees block sight, the rain muffles every sound, and two dog teams patrol the woods.",
    trees: rocketMap.trees, crates: rocketMap.crates, walls: rocketMap.walls, doors: rocketMap.doors, wire: rocketMap.wire,
    rooms: [{ name: "Leitstand", x: 10, y: 6, w: 5, h: 4 }],
    huts: [{ x: 18, y: 4, w: 4, h: 3, name: "Baracke", doorAt: 19 }],
    hutCells: rocketMap.huts,
    targets: [
      { id: "ramp1", name: "ramp 1", model: "ramp", cells: rocketMap.targetCells["1"] },
      { id: "ramp2", name: "ramp 2", model: "ramp", cells: rocketMap.targetCells["2"] },
      { id: "ramp3", name: "ramp 3", model: "ramp", cells: rocketMap.targetCells["3"] }
    ],
    outsideX: 2,
    lamp: { x: 12.5, y: 10.5, r: 2.2 },
    hqDoor: [12, 7],
    papersName: "the firing tables",
    papersLabel: "FIRING TABLES: in the bunker",
    barracksDoor: [19, 7],
    paths: [
      [[0.5, 3.5], [3.5, 3.6], [7, 4.5], [12.5, 5.2], [12.5, 10.5]],
      [[4.5, 10.5], [21.5, 10.5]],
      [[19.5, 7.2], [19.5, 10.5]]
    ],
    guards: [
      { id: "1", name: "Sentry 1", c: 7, r: 2, face: 90, route: [[7, 2], [7, 7]] },
      { id: "2", name: "Bunker sentry", c: 8, r: 10, face: 0, route: [[8, 10], [16, 10]] },
      { id: "3", name: "Ramp guard", c: 15, r: 4, face: 90, turns: [90, 180] },
      { id: "4", name: "Dog handler 1", c: 5, r: 12, face: 0, route: [[5, 12], [10, 12]], dog: true, dogAt: [4, 12] },
      { id: "5", name: "Dog handler 2", c: 13, r: 5, face: 0, route: [[13, 5], [17, 5]], dog: true, dogAt: [12, 5] },
      { id: "6", name: "Officer", c: 13, r: 8, face: 180, turns: [180, 270] },
      { id: "7", name: "Ramp 3 guard", c: 19, r: 10, face: 180, turns: [180, 90] },
      { id: "8", name: "Sentry 8", c: 17, r: 8, face: 0, turns: [0, 180] }
    ],
    starts: [[1, 2], [1, 3], [1, 4], [1, 5]],
    weather: { name: "Heavy rain", midCut: 0, farCut: 2, noiseScale: 0.5, duskRounds: 0 },
    START_TIME: 120,       // 02:00
    DAWN_ROUND: 24,
    DAWN_LIGHT_ROUNDS: 5,
    dawn: true,
    deadline: { name: "Dawn", fail: "Dawn comes grey through the rain and the squad is caught inside. The raid has failed.", last: "Last round before dawn: get everyone out now." },
    jobOut: "Everyone out through the wire",
    outName: "outside the wire",
    winText: "The ramps go up one after another behind you as you slip into the dripping woods with the firing tables."
  };

  const list = [radar, bridge, rockets];

  // Level n (1 to 3), or level 1 if there's no such level
  function get(n) {
    return list.find(l => l.id === Number(n)) || radar;
  }

  // Copy level n's map onto DATA, clearing anything the level doesn't set
  function apply(D, n) {
    const level = get(n);
    MAP_KEYS.concat(["rooms", "hutCells"]).forEach(k => {
      // the level's value, or empty
      if (level[k] !== undefined) D[k] = level[k];
      else D[k] = EMPTY[k] !== undefined ? EMPTY[k] : null;
    });
    // the squad stands where this level starts them
    D.squad.forEach((m, i) => { m.c = level.starts[i][0]; m.r = level.starts[i][1]; });
    D.level = level.id;
    return level;
  }

  // The level asked for in the page's address (?level=2), or 1
  function fromAddress() {
    if (typeof location === "undefined") return 1;
    const asked = new URLSearchParams(location.search).get("level");
    return get(asked).id;
  }

  return { list, get, apply, parse, fromAddress };
})();

// In the page: the level in the address goes onto DATA before anything else reads it
if (typeof DATA !== "undefined" && typeof module === "undefined") Levels.apply(DATA, Levels.fromAddress());
if (typeof module !== "undefined") module.exports = Levels;
