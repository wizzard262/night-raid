// Makes the harriercarrier.com home page banner from the real game, in a visible browser:
// node tools/make-banner.js  ->  ..\..\Azure\HarrierCarrierWebsite\assets\night_raid_banner.webp (2400x900) and _1440.webp
// It borrows Playwright from ..\harrier-carrier-playwright-tests
const fs = require("fs");
const path = require("path");
const { chromium } = require(path.join(__dirname, "..", "..", "harrier-carrier-playwright-tests", "node_modules", "playwright"));

const OUT = path.join(__dirname, "..", "..", "..", "Azure", "HarrierCarrierWebsite", "assets");

(async () => {
  const browser = await chromium.launch({ headless: false, slowMo: 40 });
  const page = await browser.newPage({ viewport: { width: 1200, height: 450 }, deviceScaleFactor: 2 });
  await page.goto("file:///" + path.join(__dirname, "..", "index.html").replace(/\\/g, "/"));
  await page.waitForTimeout(2500);
  await page.click("#start");

  // only the board, filling the window
  await page.addStyleTag({ content: `
    header, .panel, #ver, .banner { display: none !important; }
    .app { padding: 0; grid-template-rows: 1fr; gap: 0; }
    .main { grid-template-columns: 1fr; gap: 0; }
    .stage { border: 0; border-radius: 0; }
    .title-card { position: fixed; left: 0; top: 0; bottom: 0; width: 38%; padding: 34px 0 0 36px; pointer-events: none;
      background: linear-gradient(90deg, rgba(11,16,13,.9) 0%, rgba(11,16,13,.6) 55%, rgba(11,16,13,0) 100%); }
    .title-card h1 { font-family: "Special Elite", monospace; font-size: 68px; white-space: nowrap; color: #e1e4d6; margin: 0; line-height: 1; letter-spacing: .04em; }
    .title-card p { font-family: "Barlow Condensed", sans-serif; font-weight: 600; font-size: 21px; color: #8fc76f; margin: 14px 0 0; letter-spacing: .06em; text-transform: uppercase; }
    .title-card small { display: block; font-family: "Special Elite", monospace; font-size: 14px; color: #8f998c; margin-top: 10px; }
  ` });
  await page.evaluate(() => {
    const card = document.createElement("div");
    card.className = "title-card";
    card.innerHTML = "<h1>Night Raid</h1><p>Four commandos. One radar post. No alarm.</p><small>Normandy coast · 02:40</small>";
    document.body.appendChild(card);
    // a moment mid-raid: Doyle creeping up behind Sentry 1, Sentry 2 heard something
    const st = Game.state;
    const put = (id, c, r, pace) => { const m = st.squad.find(x => x.id === id); m.c = c; m.r = r; m.pace = pace; m.moveSeq++; m.path = []; };
    put("D", 6, 11, "crawl");
    put("A", 8, 11, "sneak");
    put("M", 4, 12, "crawl");
    put("R", 3, 9, "sneak");
    const g2 = st.guards.find(g => g.id === "2");
    g2.state = "suspicious";
    g2.spot = [11, 12];
    g2.face = 220;
    st.beam = 166;
    Board.resize();
    Board.sync(st);
    Board.setOverlay({});
    Board.hidePapersLabel(true);
  });
  await page.waitForTimeout(3500);

  // screenshot, then turn it into webp in the page
  const png = await page.screenshot({ type: "png" });
  const webps = await page.evaluate(async b64 => {
    const img = new Image();
    img.src = "data:image/png;base64," + b64;
    await img.decode();
    const out = {};
    for (const w of [2400, 1440]) {
      const c = document.createElement("canvas");
      c.width = w;
      c.height = Math.round(w * 900 / 2400);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      out[w] = c.toDataURL("image/webp", 0.9).split(",")[1];
    }
    return out;
  }, png.toString("base64"));
  fs.writeFileSync(path.join(OUT, "night_raid_banner.webp"), Buffer.from(webps[2400], "base64"));
  fs.writeFileSync(path.join(OUT, "night_raid_banner_1440.webp"), Buffer.from(webps[1440], "base64"));
  fs.writeFileSync(path.join(__dirname, "..", "screenshots", "01-banner.png"), png);
  console.log("saved to " + OUT);
  await page.waitForTimeout(1000);
  await browser.close();
})();
