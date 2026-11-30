# Night Raid: prompts

Each of Steve's prompts about the game, in short, and what was done.

## 1. A stealth game: what rules might work?

- Steve: I'd like to make a stealth game, like Hedgerow but with a small, close squad of commandos against a German camp or base. The stealth rules might be complicated: moving quietly, line-of-sight angles, alerting people and them alerting others. Silenced pistol or SMG, silent hand-to-hand takedowns, enemy rifles set off the alarm, a dog's bark or a shout alerts nearer enemies. What ruleset might work?
- Claude's draft: three paces (crawl, sneak, run); a 90° sight cone with close, mid and far ranges; noise measured in squares; a guard alert ladder (calm, suspicious, alerted, alarm) with one go to silence an alerted guard; knife and silenced-weapon rules; dogs; four roles; win by doing the job and getting out
- Steve: record it as an idea for now (turn order not decided)

## 2. A mock-up

- Steve: make a mock-up of how it might look
- A flat top-down mock-up page (private artifact): the camp at night, sight cones, noise rings, an orders panel

## 3. Top-down or tilted like Hedgerow?

- Steve picked Hedgerow's tilted 3D camera, with hut roofs that fade when someone is behind them and a key for a flat top-down view
- A 3D mock-up page (three.js) showed it

## 4. A first playable version (v1)

- Steve: commandos then guards for turn order. Make a first version, let's see how it plays. New repo, live on GitHub Pages, and add it to the links on the harriercarrier.com home page
- Built: the radar post (HQ, barracks, radar hut and dish, tower with a sweeping searchlight, a lamp, crates, the wire with a cut gap), five sentries, a dog and its handler, a tower guard; four commandos with their own weapons
- Your turn: click a man, pick a pace, hover a square (it says who would see, hear or smell you), click to go; then knife, shoot, take the papers, set the charge or drag a body. End turn and every guard moves: patrols, goes to look at noises, fires his rifle if he saw you last turn
- Briefing screen, end screen with a rating (Ghosts, Quiet, Loud), sounds made in code, a log of what happened
- Tests: 23 rule tests, including 200 games of random moves (nobody inside walls, no two men on one square)
- Assumptions: every number (ranges, dice, how far guards walk, reinforcements) is a first guess to tune once Steve has played; the papers are taken standing at the HQ door; the charge goes off when you're clear; the searchlight sweeps 14° each guards' turn
