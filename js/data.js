// Night Raid: every number to tune (each level's map is in js/levels.js).
// The board is 24 x 16 squares; c is the column (0 on the left), r the row (0 at the top).
var DATA = {
  COLS: 24,
  ROWS: 16,

  // ---- The map, the guards, the job, the weather and the deadline: one set a level, in js/levels.js ----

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

  // ---- Time (the start, the deadline and dawn are a level's, in js/levels.js) ----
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

  // ---- Doors, swimming and disguise (Steve, v32) ----
  DOOR_NOISE: 1,       // a door creaking as one of our men opens it
  DISGUISE_CLOSE: 2,   // a man in a German uniform is only seen for what he is this close (while he walks)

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
