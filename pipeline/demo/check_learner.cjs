// Headless check of a learner page: no errors, no sideways scroll, steps and subtitles present, navigation works.
// Usage: node demo/check_learner.cjs <url of learner.html> <chromium executable> [screenshot.png]
// Serve the page over HTTP first (python3 -m http.server), since browsers block media from file:// pages.
const { chromium } = require(require("path").resolve(__dirname, "../../node_modules/playwright-core"));
(async () => {
  const [url, exe, shot] = process.argv.slice(2);
  const browser = await chromium.launch({ executablePath: exe });
  const out = {}, errors = [];
  for (const w of [1360, 390]) {
    const page = await browser.newPage({ viewport: { width: w, height: 900 } });
    page.on("pageerror", (e) => errors.push(`${w}: ${e.message}`));
    page.on("console", (m) => { if (m.type() === "error") errors.push(`${w}: ${m.text()}`); });
    await page.goto(url); await page.waitForTimeout(800);
    await page.click("#next"); await page.click("#navbar button:nth-child(10)");
    out[w] = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth - innerWidth, steps: document.querySelectorAll("#list button").length,
      cues: document.querySelector("#video").textTracks[0].cues.length, selected: document.querySelector("#list .on .ttl").textContent,
      detail: document.querySelector("#detail h2").textContent }));
    if (w === 1360 && shot) await page.screenshot({ path: shot });
    await page.close();
  }
  console.log(JSON.stringify({ out, errors }));
  await browser.close();
})();
