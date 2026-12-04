// Night Raid: the map and every number to tune.
// The board is 24 x 16 squares; c is the column (0 on the left), r the row (0 at the top).
var DATA = {
  COLS: 24,
  ROWS: 16,

  // ---- The camp ----
  huts: [
    { x: 8, y: 2, w: 5, h: 4, name: "Kommandantur" },
    { x: 15, y: 2, w: 6, h: 3, name: "Kaserne" },
    { x: 15, y: 10, w: 4, h: 3, name: "Funkmess" }
  ],
  crates: [[9, 10], [10, 10], [10, 11], [5, 5], [6, 5], [12, 12]],
  dish: [[19, 10], [20, 10], [19, 11], [20, 11]],
  tower: [[19, 6], [20, 6], [19, 7], [20, 7]],
  fence: { x0: 2, x1: 22, y0: 1, y1: 15 },
  gap: [[2, 10], [2, 11]],          // where the sapper cut the wire before the game starts
  outsideX: 1,                      // a man in column 0 or 1 is outside the wire
  lamp: { x: 12.5, y: 8.5, r: 2.5 }, // a lamp post: squares this close are lit
  bell: [13, 7],                    // the alarm bell (just to look at)
  hqDoor: [10, 6],                  // stand here to take the papers from the safe
  barracksDoor: [17, 5],            // where more men come out once the alarm is up
  // worn dirt paths on the ground, in squares (just to look at)
  paths: [
    [[0.5, 10.5], [2.5, 10.8], [5, 9.5], [8, 8.2], [10.5, 6.8]],
    [[7, 6.6], [14.5, 6.6], [17.5, 5.6]],
    [[14.5, 6.6], [14.5, 13.6]],
    [[6.5, 12], [6.5, 14.5], [18.5, 14.5]],
    [[14.5, 9.5], [18.6, 9.3]]
  ],

  // The searchlight on the tower sweeps to and fro between two angles (degrees, 0 = east, 90 = south)
  searchlight: { x: 20, y: 7, from: 148, to: 204, step: 14, start: 176, half: 7, range: 11 },

  // ---- The guards ----
  // route: the squares he walks to and fro along; turns: he stands still and turns between these
  guards: [
    { id: "1", name: "Sentry 1", c: 6, r: 12, face: 90, route: [[6, 12], [6, 14], [9, 14]] },
    { id: "2", name: "Sentry 2", c: 14, r: 8, face: 90, route: [[14, 8], [14, 13]] },
    { id: "3", name: "Sentry 3", c: 14, r: 6, face: 180, route: [[14, 6], [7, 6]] },
    { id: "4", name: "Dog handler", c: 18, r: 14, face: 180, route: [[18, 14], [12, 14]], dog: true },
    { id: "5", name: "Sentry 5", c: 16, r: 9, face: 180, turns: [180, 0] },
    { id: "T", name: "Tower guard", c: 19, r: 6, face: 180, tower: true }
  ],
  dogStart: [19, 14],

  // ---- The squad ----
  squad: [
    { id: "W", name: "Capt. Walsh", role: "Leader", weapon: "welrod", binoculars: true, c: 1, r: 9 },
    { id: "K", name: "Cpl. Kerr", role: "Knife man", weapon: null, knife: 1, c: 1, r: 10 },
    { id: "S", name: "Spr. Shaw", role: "Sapper", weapon: "sten", charge: true, c: 1, r: 11 },
    { id: "D", name: "Pte. Drummond", role: "Marksman", weapon: "delisle", c: 1, r: 12 }
  ],
  weapons: {
    // close: % to kill one square away; drop: % less for each square further (Steve, v24)
    welrod: { name: "Welrod", range: 4, close: 70, drop: 10, noise: 2 },
    sten: { name: "Silenced Sten", range: 5, close: 80, drop: 8, noise: 4 },
    delisle: { name: "De Lisle", range: 12, close: 85, drop: 5, noise: 2 }
  },
  paces: {
    crawl: { label: "Crawl", sq: 2, noise: 0 },
    sneak: { label: "Sneak", sq: 4, noise: 1 },
    run: { label: "Run", sq: 8, noise: 3 }
  },

  // ---- Sight (squares) ----
  SIGHT_HALF: 45, // a guard sees 45° either side of where he faces (a 90° cone)
  CLOSE: 3,       // sees anyone this close
  CRAWL_CLOSE: 2, // ...but a man lying flat (crawling, frozen or dragging) only this close (Steve, v29)
  MID: 8,         // sees runners, or anyone lit, this close
  FAR: 14,        // sees lit squares this far

  // ---- Noise (squares) ----
  SHOUT: 8,
  BARK: 6,
  SMELL: 2,          // the dog smells anyone this close, any direction
  PAPERS_NOISE: 1,   // opening the safe
  SCUFFLE: 1,        // a knife kill from the front

  // ---- Dawn (Steve, 2026-11-30) ----
  DAWN_ROUND: 20,        // out by the end of this round, or the mission fails
  DAWN_LIGHT_ROUNDS: 5,  // over the last this-many rounds the sky lightens: guards see anyone 1 square further each round
  START_TIME: 160,       // 02:40, in minutes after midnight
  ROUND_MINUTES: 8,      // each round

  // ---- Spotted on the move (Steve, 2026-11-30): a guard who'd see a man as he moves rolls, once a move ----
  SEEN_CLOSE: 2,     // within close range (3 squares, more at dawn)
  SEEN_FAR: 4,       // further off (only runners, or men in the light)

  // ---- Freezing (Steve, 2026-11-30) ----
  // A frozen man spends his whole turn still. A guard who would see him rolls instead: he spots him on FREEZE_SPOT+,
  // one less if the man is lit, two less within FREEZE_CLOSE squares (right beside him too), one more if he's lying flat.
  FREEZE_SPOT: 4,
  FREEZE_CLOSE: 2,

  // ---- Binoculars (Steve, 2026-11-30): the leader looks, and sees where the guards near him will go next ----
  BINOCULAR_RANGE: 10,

  // ---- Tricks (Steve, 2026-11-30) ----
  STONE_RANGE: 6,    // squares a man can throw a stone
  STONE_NOISE: 3,    // how far its clatter carries: guards who hear it go to look
  LAMP_NOISE: 2,     // the lamp's glass breaking

  // ---- Fighting ----
  // Kills are a roll of 1-100 that works on the chance or less, and the chance falls with distance (Steve, v24:
  // the die was too crude; a knife always beats the Welrod). Nothing is ever sure (Steve, 2026-11-30)
  PCT_MAX: 95,       // the best chance of anything
  PCT_MIN: 5,        // the worst chance of anything
  KNIFE_BEHIND: 95,  // a knife from behind on a guard who isn't alerted: silent
  KNIFE_FRONT: 75,   // a knife from the front, or on a guard who is alerted
  KNIFE_SKILL: 10,   // each point of a man's knife skill (Kerr +1) adds this
  ENEMY_CLOSE: 70,   // a guard's rifle shot at a man one square away
  ENEMY_DROP: 6,     // % less for each square further
  ENEMY_RANGE: 8,

  // ---- Guards' moves ----
  GUARD_WALK: 2,     // squares a calm guard walks a turn
  GUARD_LOOK: 3,     // squares a suspicious guard walks to look
  GUARD_HUNT: 4,     // squares a guard moves once the alarm is up
  LOOK_TURNS: 2,     // turns a suspicious guard looks about before he gives up
  REINFORCE_EACH: 2, // men out of the barracks each turn after the alarm
  REINFORCE_MAX: 6
};

if (typeof module !== "undefined") module.exports = DATA;
