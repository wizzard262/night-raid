// Takes screenshots of the game in a visible browser, and plays a few moves to check the page works.
// node tools/shot.js <number> [plan]   e.g. node tools/shot.js 01
// It borrows Playwright from ..\harrier-carrier-playwright-tests
const path = require("path");
const { chromium } = require(path.join(__dirname, "..", "..", "harrier-carrier-playwright-tests", "node_modules", "playwright"));

(async () => {
  const num = process.argv[2] || "01";
  const browser = await chromium.launch({ headless: false, slowMo: 40 });
  const page = await browser.newPage({ viewport: { width: 1600, height: 950 } });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  const file = "file:///" + path.join(__dirname, "..", "index.html").replace(/\\/g, "/");
  // the guards move one at a time, so wait until it's the commandos' move again
  const guardsDone = async () => {
    for (let i = 0; i < 60; i++) {
      if (/commandos/i.test(await page.textContent("#phase"))) break;
      await page.waitForTimeout(500);
    }
    await page.waitForTimeout(600);
  };
  const shot = async name => page.screenshot({ path: path.join(__dirname, "..", "screenshots", name + ".png") });

  await page.goto(file);
  await page.waitForTimeout(2500);
  await shot(num + "-briefing");
  await page.click("#start");
  await page.waitForTimeout(1500);

  // Doyle crawls through the gap; hover a square to show the preview
  await page.evaluate(() => Game.move("D", 3, 11));
  await page.waitForTimeout(1500);
  await page.evaluate(() => { Game.select("A"); Game.setPace("sneak"); });
  await page.evaluate(() => Game.move("A", 3, 9));
  await page.waitForTimeout(1500);
  await page.evaluate(() => { Game.select("M"); Game.openMenu(); });
  await page.mouse.move(800, 600);
  await page.waitForTimeout(800);
  await shot(num + "-first-moves");

  // the guards' turn
  await page.evaluate(() => Game.endTurn());
  await guardsDone();
  await shot(num + "-after-guards");

  // a few more rounds of doing nothing, to see the patrols
  for (let i = 0; i < 2; i++) {
    await page.evaluate(() => Game.endTurn());
    await guardsDone();
  }
  await page.keyboard.press("t");
  await page.waitForTimeout(1500);
  await shot(num + "-top-down");

  const st = await page.evaluate(() => ({ round: Game.state.round, alarm: Game.state.alarm, log: Game.state.log.slice(-6).map(l => l.text) }));
  console.log(JSON.stringify(st, null, 1));
  console.log(errors.join("\n") || "no errors");
  await page.waitForTimeout(1000);
  await browser.close();
})();
