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

## 5. More realistic figures, bases and scenery: show options

- Steve: can you show me some more accurate figures on bases for the game, more realistic than in Hedgerow? Same for the scenery, ground and so on; show options
- `tools/looks.html`: three turning pictures, each with a Close up and a Game camera button
  - Figures: A now, B simple sculpt (jointed, posed), C painted miniature (M35 helmet, jackboots, pouches, Kar98k; Denison smock, cap comforter, blackened face, webbing, silenced Sten), D as C but 1.4 times bigger
  - Bases: 1 black round with a rim in the side's colour, 2 flocked round with tufts, 3 square scenic mud, 4 no base with a faint ring
  - Ground and scenery: A now, B wargames table (flocked mat, wooden barrack hut, wooden posts, layered pines, crates), C realistic (muddy gravel with puddles, brick and plaster HQ with sandbags, concrete posts with concertina wire, pines and a birch, oil drums)
- Steve picked: figures C (painted miniatures, true scale), bases 2 (flocked round), scenery B (wargames table)

## 6. The picked looks in the game (v2)

- Built into the game: `js/models.js` (the men, bases, huts, crates, pines, posts and wire); `board3d.js` uses it
- Commandos: crawling lies flat with the Sten ahead, sneaking crouches, running strides. Guards: rifle slung while calm or wondering, at the shoulder once alerted. Bodies lie face down with no base
- The board: a flocked mat with worn dirt paths (`paths` in data.js, just to look at) and grass tufts, darker grass outside the wire; wooden barrack huts with lit windows (the HQ's door by the safe, the barracks' where men come out); rough wooden posts with sagging barbed wire; layered pines; wooden crates; a lamp with a shade
- Rules unchanged: 23 rule tests pass; screenshots 03 from a visible browser

## 7. Menus at the bottom, orders on a menu on the man (v3)

- Steve: like Hedgerow: menus to the bottom, all actions on a context menu on the man
- The board fills the screen; along the bottom: the camp alert and the job, the squad (four chips: click one for his orders), what happened, and a big End turn
- Click a man (on the board or his chip): a menu pops up beside him with his pace (crawl, sneak, run) before he moves, then whatever he can do where he stands (knife, his gun, take the papers, set the charge, drag or drop a body). With several targets the menu lists them with their odds; with one, it just happens
- After a man walks somewhere his menu opens again if there's something he can do there. Clicking him again, an empty square, Esc, or turning the camera closes it
- The hover tip (who would see, hear or smell you) sits at the foot of the board
- Rules unchanged: 23 rule tests pass; screenshots 04 from a visible browser

## 8. More stealth (v4)

- Steve: I've got no time to look; what else might we do for stealth? He picked all four ideas offered
- **Throw a stone** (any man, his action): up to 6 squares, not onto a roof. It clatters (noise 3) where it lands; guards who hear it turn and go to look. Hovering shows who would hear it
- **Shoot out the lamp** (Welrod or De Lisle, the lamp is on the target list): the yard goes dark, so nobody there is lit any more. The glass breaking is heard 2 squares off, and calm guards who can see the lamp turn suspicious
- **Overwatch** (a man with a gun, his action): in the guards' turn he fires at the first guard who steps into his gun's range and view (one shot); a miss alerts that guard. It ends when your next turn starts
- **Guards hunt, not know**: once the alarm is up, guards shoot only men they can see; otherwise they go to the nearest place someone was last seen or heard (`st.leads`: what alerted guards saw, the dog's barks, noises), search it, and drop it if nobody's there; with no leads they walk their rounds or look about. The searchlight swings to the nearest lead
- Tests: 28 rule tests pass (5 new), the random games now throw stones and use overwatch too; screenshots 05 from a visible browser
- Assumptions: the numbers (stone range 6, noise 3, the lamp shot needing the gun's usual roll) are first guesses

## 9. Dawn is coming (v5)

- Steve: no time to look, what else can we do? Of four ideas (dawn, sentries checking in, stealing a uniform, weather) he picked dawn
- The raid has 20 rounds, 8 minutes each from 02:40 (the top bar shows the round, the clock and "Dawn in N rounds"). Not out by the end of round 20 and the mission fails
- Over the last 5 rounds the sky lightens (the picture brightens too) and a guard sees anyone 1 square further each round: 4 squares in round 16, up to 8 in round 20. His close cone on the board grows with it
- Also: the briefing card now centres safely however tall it is
- Tests: 31 rule tests pass (3 new); screenshots 06 from a visible browser
- Assumptions: 20 rounds, 5 of them lightening, 8 minutes a round; the ideas not picked (sentries checking in, stealing a uniform, weather) are kept on the to-do list

## 10. Every guard shows his alert level (v6)

- Steve: what levels of alert do the guards have? Then: show the alert level icon above each guard
- Every guard now has an icon over his head, in the camp alert box's colours: green – calm, amber ? suspicious, red ! alerted, dark red !! hunting (the alarm is up)
- Tests: 31 rule tests pass; screenshots 07

## 11. Freezing (v7)

- Steve: when a guard is suspicious and may turn to see us, can we freeze in position and hope he can't see us as we're not moving? It mustn't always work: there must be some risk. He picked: a Freeze order with a dice roll
- **Freeze** (on the man's menu, before he moves): it takes his whole turn, no move and no action. Until his next turn, a guard who would see him rolls instead: he spots him on 4+, one easier if the man is lit, two easier within 2 squares, one harder if he's lying flat (crawl pace); right beside him he's always found. One roll per guard per freeze. The log gives each roll; "Unseen" floats over him when it misses
- Tests: 36 rule tests pass (5 new); screenshots 08

## 12. Binoculars (v8)

- Steve: can we add binoculars, what would they do? He picked: see the guards' next move
- **Binoculars** (Ashby's action, on his menu): for the rest of the turn, every guard within 10 squares of where he looked shows a blue ghost: the path he'll walk, where he'll end up, which way he'll face and his sight cone from there. It's worked out by playing the guards' turn on a copy of the game, so it changes as your men move ("if your men stay put")
- Tests: 38 rule tests pass (2 new, and the random games use them too); screenshots 09

## 13. Odds as percentages, and every roll shown (v9)

- Steve: are there any other dice rolls shown in the game? Can we show percentages on an action in the menu: 50% likely to succeed, 30% of alerting a guard, and so on? Do we see the odds resolved on a dice roll?
- The menu now gives the odds on every choice: knife (100% from behind, or e.g. 50% kill / 50% he fights you off and shouts), each shot (kill %, else he's alerted, the range, and who else would hear it), the lamp, freeze (spotted % at range, within 2 squares, and 100% right beside him), overwatch (kill %), taking the papers (who would hear the safe door). The move tip says 100% seen / heard / smelled where it's certain
- Every roll now floats up over the board as it happens: "Rolled 5, needed 4+: kill", for knives, shots, the lamp, overwatch, freeze spotting rolls, and the guards' rifle shots (which weren't shown before); the log has the same numbers
- Tests: 42 rule tests pass (4 new); screenshots 10

## 14. Nothing is 100% (v10)

- Steve: should anything be 100%? Not a knife kill; maybe not a guard right next to us if we lie down. Every move should be a risk we can take. He picked: a 1 always fails, like Hedgerow
- Every roll needs at least 2+ (`needOf` in rules.js): a 1 always fails
- Knife from behind a guard who isn't alerted: 2+ (83%), silent; on a 1 he struggles and shouts. From the front: 4+ (Doyle 3+) as before
- Freeze: no more sure find right beside him. Within 2 squares (beside him included) a guard needs 2+ (83%), 3+ (67%) if the man is lying flat; a guard who feels someone beside him at the start of his move rolls for a frozen man too
- Being seen or heard while moving stays certain: the hover tip shows it before you click
- Tests: 45 rule tests pass (3 new); screenshots 11

## 15. Spotted on the move is a roll too (v11)

- Steve: yes, every move should be a risk we can take. He picked: being seen while moving is a roll, being heard stays certain
- A guard who could see a man as he moves rolls once that move to spot him: 2+ (83%) within close range (3 squares, more at dawn), 4+ (50%) further off (runners or men in the light). That includes a guard who turns round at a footstep. A man standing still in plain view in the guards' turn is still seen; that's what Freeze is for
- The hover tip gives the chance for each guard: "In view of Sentry 3 (50% he spots you)"; noise stays "100% heard by …"
- Tests: 48 rule tests pass (3 new); screenshots 12

## 16. The menu goes to the top left corner, with a pointer (v12)

- Steve: put the context menu up in the top left corner, out of the way; make a tiny, pointy, thin arrow from the word bubble to the man
- The man's menu now always sits in the board's top left corner. A thin green wedge runs from the menu's nearest edge to the man, coming to a point just short of him. It follows him every frame, so the menu now stays open while you turn the view or resize the window
- Assumed: the pointer hides when the man is under the menu or right beside it (there's no room for one)
- Tests: 48 rule tests and 4 new pointer tests pass; screenshots 13

## 17. You can see a stone and a knife happen (v13)

- Steve: when I threw a stone or used the knife I saw no effect, on my turn or the guards'. It needs some sound, and we need to see what happens with some movement. (Then: there is some sound; my sound was off)
- **Stone**: it flies from the thrower's hand in an arc, spinning, lands with a puff of dust, bounces twice and lies there a few seconds. A whoosh as it's thrown; the clatter, the noise ring and "Clatter" come as it lands, and the guards' reactions wait until then
- **Knife**: the knife man darts at his target and back, with a scuffle sound; the roll floats up as he gets there
- **Anyone killed** (knife, shot, dog, commando) now topples over and lands with a thud before his body shows, instead of just swapping for a body
- Assumed: the guard who hears the stone still turns his head as it's thrown (his turn to look comes from the rules at once)
- Tests: 51 rule tests pass (3 new: the knife and stone events say where they came from); screenshots 14 (14-stone-and-knife shows the stone in the air, landing, and a guard falling)

## 18. The guards move one at a time (v14)

- Steve: make the guards move one at a time, so we can see what they do better
- The rules still work out the whole guards' turn at once, but now keep the game after each guard's go (`st.steps`, from `Rules.endTurn(st, { steps: true })`). The page shows them in order: one guard walks, his shouts, shots and rolls play, a short pause, then the next. The dog goes with his handler. The searchlight and men from the barracks come last
- Assumed: a guard who neither walks nor sets anything off doesn't get a pause of his own (he turns along with the next guard), so the turn doesn't drag
- `tools/shot.js` now waits for the guards to finish instead of a fixed time
- Tests: 53 rule tests pass (2 new); screenshots 15 (15-guards-one-at-a-time: six moments of one guards' turn)

## 19. Each target gets a bubble with the odds (v15)

- Steve: when we pick a weapon, put the dialog and percentages next to each character, with a long pointy arrow word bubble if we need to move it so it doesn't block any other characters or actions
- Picking the knife or a gun now puts a red bubble beside each target with his name and the odds (kill %, what happens on a miss, the range). A thin red pointer runs from the bubble to him. Click a bubble (or his red ring) to strike
- Each bubble goes as close to its target as it can without covering any man, guard, the dog, another bubble, the menu or the tip; when it has to move further out, the pointer just gets longer (`Pointer.placeBubble` in `js/pointer.js`)
- The menu just says what to do, with Cancel; the list of targets has moved into the bubbles
- Changed: with only one target, picking the weapon no longer fires at once; it shows his bubble first (click it, or press **Enter**). Assumed this is wanted, since Steve asked to see the odds beside each target when picking a weapon
- Tests: 53 rule tests and 9 pointer tests pass (5 new); screenshots 16

## 20. Red bases for guards, blue for commandos (v16)

- Steve: it needs to be clearer who the guards and commandos are; give one a red ring on the base, the other blue
- Every guard's base now has a bold, softly glowing **red** ring and edge; every commando's is **blue** (the thin grey and green rims were too faint at night)
- Assumed: guards red (the enemy), commandos blue; the letter and number badges stay as they were
- Tests: 53 rule tests and 9 pointer tests pass; screenshots 17

## 21. "Huh?", "Achtung!", real shots and tracers (v17)

- Steve: make it clear when someone is suspicious: they go "Huh?"; if they see someone they shout "Achtung!". There are bing-bong noises: these should be proper shots (see Hedgerow) or proper reactions from the guards. Then: for shooting we need to see the shot travel from the shooter to the target, one, or more for a machine gun: a glowing yellow rod? (And: he does say Achtung, he shouts it)
- **Voices**: a guard who hears something says "Huh?" (a speech bubble with an amber edge pops up over him); a guard who spots someone shouts "Achtung!" (red edge). Both are spoken with the browser's own speech, in a German voice when the computer has one, low and puzzled or sharp and loud
- **Shots**: the guards' rifles are now real recordings (four CC0 bolt-action takes from Hedgerow, built into `js/sound-files.js` so the game still runs from the file), then the bolt being worked. The silenced Welrod, De Lisle and Sten are a muffled thump and the clack of the action; a miss zips off with a ricochet
- **Tracers**: every shot is a glowing yellow rod flying from the muzzle to the target, with a muzzle flash (a small pale puff for the silenced guns). The Sten fires a burst of four. The roll, and the target falling, wait until the tracer gets there
- **Bing-bongs gone**: no more tones for suspicious, spotted, unseen rolls or deaths (a death is the thud as he lands); overwatch is a bolt being worked; the alarm is a rising and falling siren wail instead of a two-tone beep
- Assumed: the timer beeps when the charge is set stay (they're a timer)
- Tests: 53 rule tests and 9 pointer tests pass; screenshots 18 (18-huh-and-achtung, 18-tracers: a De Lisle shot and a Sten burst in flight)

## 22. Guards react the moment something happens (v18)

- Steve: guards can't wait for their turn to react; we must see them react immediately (alert status, noise and turn) as soon as an event occurs
- The rules already had guards react at once, but the screen showed it at the wrong moment: a guard turned and got his "?" the instant you clicked, before your man had even walked there, and his "Huh?" only came once the man had stopped
- Now every order is shown in stages (`checkpoint` in rules.js keeps the game at each moment; `playOrder` in main.js plays them):
  - **Walking**: your man walks up to the square where a guard notices him, stops; then the guard says "Huh?" (or shouts "Achtung!"), turns and his alert icon changes; then the man walks on
  - **Stone**: it flies and lands first; then the guards who hear it turn and say "Huh?"
  - **Shot** and **knife**: the tracer or the lunge first; then the target falls and anyone who heard it reacts
- While an order plays out the other orders wait (the tip says "Watch the guards…"); the man's menu comes back afterwards if it was open
- Tests: 57 rule tests pass (4 new); 9 pointer tests pass; screenshots 19 (19-guard-reacts-mid-walk: Sentry 1 stays calm until Ashby reaches him, then "Huh?")

## 23. Coloured squares instead of picking a pace (v19)

- Steve: instead of offering crawl, sneak and run, highlight three different coloured movement squares on the map; as we mouse over any, it tells us which it is and its chances of alarm etc., the same info
- No more Crawl / Sneak / Run buttons (or the C, S, R keys). Pick a man and every square he can reach lights up in the colour of the quietest pace that gets him there: **green** crawl (up to 2, silent), **yellow** sneak (up to 4, heard 1 away), **orange** run (up to 8, heard 3 away, seen further). A lit square shows a little brighter
- Hovering a square tells you the pace and the same odds as before (who would see him and the chance to spot him, who would hear him, the dog, lit squares); clicking it goes at that pace (`reachByPace`, `previewAt`, `moveAt` in rules.js)
- Dragging a body: green squares only
- Assumed: **Freeze** now always drops him flat (it used to depend on the pace you'd picked), so it gets the lying-flat chance
- Tests: 60 rule tests pass (3 new, 2 freeze tests updated); 9 pointer tests pass; screenshots 20

## 24. Everything down the left; a bigger board (v20)

- Steve: put the menu on the left and zoom in some more to make the board bigger on screen; with the menu on the left the board can fill down and to the right of the screen; put the top menu at the top of the new left menu too, so we get even more game board on the screen
- A column down the left now holds everything that isn't the board, top to bottom: the title, round and dawn, the view, sound and help buttons, the squad, the selected man's orders, **End turn**, the camp alert and what happened (it scrolls if the window is short)
- The board fills the whole rest of the screen, top to bottom and out to the right, and the camera comes in a little closer (`ZOOM` in board3d.js; kept at 0.95 so the men starting outside the wire stay in view)
- The thin green pointer now runs from the orders in the left column across to the man; the target bubbles still sit on the board beside each target
- On a narrow screen the board comes first and the column goes below it
- Tests: 60 rule tests and 9 pointer tests pass; screenshots 21

## 25. A picture and details of whoever you point at (v21)

- Steve: show an image of each figure when highlighted, with their details, both for guards and commandos, detailing their status, weapon etc.
- A card in the board's top right corner shows whoever the mouse is on (a man or guard on the board, or a man's chip in the squad list); with the mouse on nobody, it shows the selected man
- On the card: a picture of the figure (drawn from the same 3D model, in his pose: lying flat, crouching or running; a guard with his rifle slung or up), his name and role, and:
  - **Commando**: ready / moved / acted, lying flat or crouching, frozen, on overwatch, dragging a body, carrying the papers, outside the wire; his silenced weapon with its range, kill chance and how far it's heard; his knife odds from behind and in front; binoculars; the charge
  - **Guard**: calm / suspicious / alerted / hunting in his alert colour, and what that means (on his rounds, going to look and when he'll give up, about to fire, shooting on sight); his rifle; the dog or the searchlight; how far he sees and which way he faces; his chance to spot a moving man
- Target bubbles keep clear of the card
- Tests: 60 rule tests and 9 pointer tests pass; screenshots 22 (22-info-cards: Doyle and Sentry 1)

## 26. Click for the card, Hedgerow's pick sound and hop, a weapon in every hand, grey when done, walking straight (v22)

- Steve: click on a piece to see its info top right, the panel bounces to show it's changed; vary the pose and preferably the weapons we can see each model holding
- Steve: when we select each piece give it the same select noise we get on Hedgerow, enemies and our men, and they bounce like in Hedgerow
- Steve: when a character has done all his moves the green circle over their head and on the left panel greys out; also their name in the card greys out
- Steve: can the lying-down character be up on his elbows, head up; put the dead bodies on their back with legs spread so we know what the characters are doing
- Steve: I don't seem to be able to drag the body, is this because we are in a crawl?
- Steve: when the player moves, instead of going in a straight line he zig-zags 45° up to the next square and back; go in a straight line unless going round obstacles
- **The card now follows clicks**, not the mouse: click a man (on the board or his chip) or a guard (on the board, even while the guards move) and his card comes up top right; it **bounces** when it changes to someone else. Clicking a guard leaves the man's orders open
- **Hedgerow's pick-up sound** (`pieceUp.mp3`, Steve's own from Future City Battle) plays on every click of a man or guard, built into `js/sound-files.js` as text (still no `fetch`); the figure **hops** on his base (Hedgerow's 340 ms hop, `Board.bounce`)
- **Every man holds his own weapon**: Ashby a Welrod pistol, Doyle his Fairbairn-Sykes knife, Mackay the silenced Sten, Rees the De Lisle carbine (new models); the pistol and knife sit in his hand and point along the arm. The card's picture shows the same
- **The guards stand in different ways** (by their place in the list): rifle slung on the shoulder, port arms across the chest, at the hip on patrol, slung across the back with hands behind; the dog handler has a hand out for the lead. Once alerted, every other guard aims **kneeling**
- **Done for the turn** (moved and acted, or frozen): his circle over his head, his chip's circle and name in the left column, and his name on the card (with "· done") all go grey
- **Lying flat**: up on his elbows, head up, weapon ahead in his hands. **The dead** lie on their backs, arms flung out, legs spread, and now topple over backwards
- **Dragging a body**: it isn't the crawl. He has to take hold of the body **before he moves** that turn (he must be on or beside it). If he has already moved, his orders now say "Beside a body: he can drag it next turn"
- **Walking straight**: of all the shortest ways to a square, he now takes the one closest to the straight line, so he only steps aside to get round something (a man, a guard, a hut). The guards walk the same way (`straightest` in rules.js)
- Assumed: hovering the board no longer changes the card (Steve said click); the card's picture camera was moved back a little so a standing guard's helmet fits
- Tests: 68 rule tests (8 new: done, dragging, walking straight), 9 pointer tests and 7 new kit tests (`tests/kit.test.js`) pass; screenshots 23 (23-poses: every pose and weapon; 23-guard-clicked; 23-doyle-done; 23-body-on-back)

## 27. Grab a body after moving (v23)

- Steve (asked whether a man should grab a body after moving): if we moved, instead of binoculars or shoot he can drag, so he gets a second move, crawl distance only
- Before he moves: taking hold of a body is free, as before (he can still act)
- After he has moved, if he hasn't acted: **Drag the body** takes his action and gives him a second move, crawling, pulling the body (`dragForAction` in `Rules.actions`; `Rules.drag`)
- Moved and acted: his orders say he can drag it next turn
- Tests: 70 rule tests (dragging tests rewritten), 9 pointer and 7 kit tests pass; screenshots 24

## 28. Kill chances by distance, in percent (v24)

- Steve: knifing must have better odds than the Welrod, and distance must also matter; I think the dice roll is too crude, we need something more based on distance
- Steve picked (from three): a percentage that drops each square
- **Kills are now a roll of 1–100** that works on the chance or less; the floating roll says "Rolled 42, needed 65 or less"
- **Guns lose a set amount each square away** (`close` and `drop` on each weapon in `data.js`; `Rules.weaponChance`):
  - Welrod: 70% at 1 square, −10% a square, 40% at 4
  - Silenced Sten: 80% at 1, −8%, 48% at 5
  - De Lisle: 85% at 1, −5%, 30% at 12
- **Knife**: 95% from behind (silent), 75% from the front, Doyle +10% (85%); always better than the Welrod (`Rules.knifeChance`)
- **The guards' rifles** too: 70% at 1 square, −6% a square, 28% at 8 (`Rules.rifleChance`)
- Nothing is ever above 95% or below 5% (`PCT_MAX`, `PCT_MIN`)
- The target bubbles, menu, overwatch note, cards and How to play all give the new odds
- Assumed: spotting and freezing rolls stay on the die for now (Steve's ask was about kills)
- Tests: 75 rule tests (5 new; the kill tests now force a 1–100 roll with `st.forcePct`), 9 pointer and 7 kit tests pass; screenshots 25 (25-shoot-odds: the bubbles by distance)

## 29. Click off a man to clear his squares; stronger light and sight cones (v25)

- Steve: if we click off a man (any dead space that is not a move or on Germans), de-highlight the movement squares; they make the light and sight beams obscured. Make the light and sight cones a bit more obvious
- **Clicking empty ground** (not a square he can move to, not a man, not a guard) closes his orders and hides his move squares and his white ring; the tip says "Click a man for his orders". Clicking a man (on the board or his chip) brings them back. While they're hidden, clicking a square doesn't walk him there (`movesHidden` in main.js)
- **Sight cones** are about twice as strong, and each has its edge drawn as a line (the inner "sees anyone" cone brighter than the outer "runners and lit men" one)
- **The lamp's pool** is brighter, with a ring where the light stops; **the searchlight's beam** is a little stronger
- **Drawn on top**: the light and the cones are now drawn over the move squares (`LAYER` in board3d.js), and the move squares are a little fainter, so even with a man picked you can see them
- Tests: 75 rule, 9 pointer and 7 kit tests pass; checked in the browser (clicking off hides them, a click on a hidden square doesn't walk, clicking him brings them back); screenshots 26 (26-squares-showing, 26-clicked-off)

## 30. Hear our men move (v26)

- Steve: can we hear our character move, either quiet, medium or loud if crawl, sneak or run
- Each of our men now makes a footstep sound for every square he walks onto, made in code (`stepCrawl`, `stepSneak`, `stepRun` in sound.js; the board calls `Board.onStep` as he reaches each square):
  - **Crawl**: quiet, a soft rustle of cloth through the grass (also when dragging a body)
  - **Sneak**: medium, a soft footfall and a light crunch
  - **Run**: loud, two boots a square, each a thump and a crunch of gravel
- Each step wobbles a little in pitch and loudness so they don't sound the same
- Assumed: only our men (the guards walk quietly as before)
- Tests: 75 rule, 9 pointer and 7 kit tests pass; checked in the browser that a crawl of 2 plays 2 rustles, a sneak of 3 plays 3 footfalls, a run of 7 plays 7 running steps; screenshots 27

## 31. Where the sapper sets the charge (v27)

- Steve: the sapper seems to be 4–5 squares from the target but can set the charge, is this correct?
- The rule was right: he sets it from any square next to the radar dish (one square all round its 2×2 squares). The marker was wrong: the red "CHARGE (sapper)" ring floated 1.4 high and 1.6 squares north of the dish, so in the tilted view it looked 3–4 squares away from where he can set it
- Now a **red frame on the ground** round the squares next to the dish shows exactly where he can stand (it turns green once the charge is set), with "CHARGE: sapper, from inside the red line" just below it (`flatFrame`, `dishSurround` in board3d.js)
- Steve also asked: when can I shoot the light? Answered (no change): any man with a silenced gun (Ashby, Mackay, Rees; not Doyle) who hasn't acted, with the lamp in his gun's range and in clear sight; pick his gun and the lamp has its own bubble
- Tests: 77 rule tests (2 new: the charge from next to the dish only, and only the sapper), 9 pointer and 7 kit tests pass; screenshots 28

## 32. Let go of the body after a drag (v28)

- Steve: after dragging a body we auto drop it; we can drag it again next go
- At the end of a move with a body he lets go of it (it stays one square behind him) and the log says so
- He can't take hold of it again that turn; his orders say "Beside a body: he can drag it next turn". Next turn he can (free before he moves, or as his action after moving, as before) (`draggedThisTurn` in rules.js)
- So a body moves at most one crawl a turn
- Tests: 78 rule tests (1 new), 9 pointer and 7 kit tests pass; screenshots 29

## 33. Crawling is harder to see (v29)

- Steve: what are the speeds for stand, crawl and crouch, and how do they change the view cone? Then: yes, make crawling shrink the cone
- Answered first (no change): crawl 2 squares (silent), sneak 4 (crouched, heard 1 away), run 8 (upright, heard 3 away); there's no separate "stand" pace. Only running changed what a guard sees
- Now a man lying flat (crawling, frozen, or dragging a body) is seen only **2 squares** away instead of 3 (`CRAWL_CLOSE` in data.js, `closeRange` in rules.js). Dawn still adds a square a round
- Assumed: men in the light are still seen at mid range even lying flat; the cones on the board are drawn as before (the near cone still shows 3 squares)
- A frozen man 3 squares off now isn't seen at all (he used to get a 5+ roll)
- Tests: 80 rule tests (2 new, 1 moved closer), 9 pointer and 7 kit tests pass; screenshots 30

## 34. Each man's letter is his weapon's (v30)

- Steve: give each man a name starting with his weapon (Welrod, knife, Sten, De Lisle), so each has that as his letter
- The men are now **W** Capt. Walsh (Welrod, leader), **K** Cpl. Kerr (knife), **S** Spr. Shaw (Sten, sapper) and **D** Pte. Drummond (De Lisle, marksman). Their letter on the board and in the squad list is their id (`squad` in data.js)
- Assumed: Steve meant the first letter of the weapon; ranks, roles and order (keys 1–4) stay the same; the new surnames are Claude's picks
- Tests: 80 rule, 9 pointer and 7 kit tests pass; screenshots 31

## 35. Save and load (v31)

- Steve: add a save, only one at a time; I keep succeeding at the start but it's too hard at the end. Then push
- **Save** (top buttons) keeps the raid as it is now, in your turn; there's one save, and saving again replaces it. It stays when the page is closed (kept in the browser)
- **Load** goes back to it, as often as you like; it's also on the end screen ("Load save (round 12, 04:08)") so a failed raid can go back
- Assumed: the dice are fresh on each load, so trying the same move again can go differently; you can't save in the guards' turn or once the raid is over
- Tests: 85 rule tests (5 new), 9 pointer and 7 kit tests pass; checked in a visible browser: saved in round 1, played to round 3, loaded back to round 1 with Kerr where he was; still there after reloading the page; on the end screen; screenshots 32

## 36. Two more levels, a level picker, weather, doors and disguise (v32)

- Steve: build 2 more levels, different and varied from the first; allow selecting the 3 levels; give me options for the next 2 levels and features
- Options given; Steve picked: level 2 **the bridge at dusk**, level 3 **the rocket site in a forest**, features **weather per level**, **doors and rooms** and **disguise**, and **all levels open from the start**
- **Level 2, the bridge (Operation Kingfisher):** blow the road bridge by charging the piers at both ends; the river splits the map (swim it: silent, slow, no fighting; the sapper can charge a pier from the water); a patrol boat's searchlight turns as it chugs along the river; a guardhouse with rooms; river mist and the last of the dusk light; the convoy crosses at round 18
- **Level 3, the rocket site (Operation Woodcock):** wreck three launch ramps and take the firing tables from the control bunker; dense trees block sight; two dog teams; heavy rain halves every sound; dawn at round 24
- **Weather**, **doors** (walk through, block sight, creak) and **disguise** (a dead guard's uniform: walking, seen only within 2 squares) work on every level
- **Picking a level:** cards on the start screen; the end screen has Next level and Choose a level; saves remember their level
- Assumed: level 1 stays exactly as it was; the swimming, door, disguise and weather numbers are first guesses; the bridge's patrol boat keeps to the south stretch of the river
- Tests: 85 rule tests, 32 new level tests (200 random games on each level), 9 pointer and 7 kit tests pass; checked each level in a visible browser, a save on level 2 loading from level 3, swimming and the disguise; screenshots 33 (33-L1-…, 33-L2-…, 33-L3-…)
