// Capture mid-animation frames of a word smash (level 1) for visual review.
import { chromium } from "playwright";
const BASE = process.env.BASE || "http://127.0.0.1:9811";
const b = await chromium.launch({ channel: "chromium" });
for (const vp of [{ name: "phone", width: 390, height: 844 }, { name: "desktop", width: 1366, height: 800 }]) {
  const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: 1 });
  await ctx.route(/googlesyndication|twohelixes|googleapis\.com\/wordsmashing/, (r) => r.abort());
  const p = await ctx.newPage();
  await p.goto(BASE + "/campaign/easy/1");
  await p.waitForFunction(() => window.wordsReady && document.querySelector(".gameon-board table"));
  await p.waitForTimeout(600);
  await p.screenshot({ path: `visualbench/shots/fx-${vp.name}-0-start.png` });
  const c = (y, x) => p.locator(`.gameon-board tr:nth-child(${y + 1}) > td:nth-child(${x + 1})`);
  await c(0, 0).click();
  await p.waitForTimeout(250);
  await p.screenshot({ path: `visualbench/shots/fx-${vp.name}-1-selected.png` });
  await c(3, 3).click();
  for (const t of [420, 700]) { await p.waitForTimeout(t === 420 ? 420 : 280); await p.screenshot({ path: `visualbench/shots/fx-${vp.name}-2-smash-${t}.png` }); }
  await ctx.close();
}
await b.close();
