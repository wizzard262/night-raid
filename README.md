# Night Raid

A turn-based stealth game in the browser. Four commandos slip through the wire of a German radar post on the Normandy coast at night: take the papers from the HQ safe, set a charge on the radar dish, and get back out before the alarm goes up.

Three levels, all open from the start: the radar post, a river bridge at dusk (swim the river past a patrol boat), and a rocket site in a rainy forest (two dog teams, a bunker with doors). Every level has its own weather, and a man can put on a dead guard's uniform.

Play it: https://wizzard262.github.io/night-raid/

- Your turn, then the guards' turn
- Crawl, sneak or run: each is louder and easier to spot
- Guards see in a cone, hear noises and turn to look, shout when they see you, and fire their rifles (the alarm) a turn later
- Knife from behind, or use a silenced Welrod, Sten or De Lisle
- A dog that smells you, a searchlight that sweeps the yard

Plain JavaScript and three.js, made with Claude Code. Run the tests with `node tests/rules.test.js` and `node tests/levels.test.js`.
