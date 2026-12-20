// Screenshot the results screen after winning level 1 (phone + desktop).
import { chromium } from "playwright";
const BASE = process.env.BASE || "http://127.0.0.1:9811";
const b = await chromium.launch({ channel: "chromium" });
for (const vp of [{ name: "phone-se", width: 320, height: 568 }, { name: "phone", width: 390, height: 844 }, { name: "desktop", width: 1366, height: 800 }]) {
  const ctx = await b.newContext({ viewport: vp });
  await ctx.route(/googlesyndication|twohelixes/, (r) => r.abort());
  const p = await ctx.newPage();
  await p.goto(BASE + "/campaign/easy/1");
  await p.waitForFunction(() => window.wordsReady && document.querySelector(".gameon-board table"));
  const c = (y, x) => p.locator(`.gameon-board tr:nth-child(${y + 1}) > td:nth-child(${x + 1})`);
  await c(0, 0).click(); await c(3, 3).click();
  await p.waitForSelector(".ws-result", { timeout: 6000 });
  await p.waitForTimeout(1500);
  await p.screenshot({ path: `visualbench/shots/done-${vp.name}.png` });
  await ctx.close();
}
await b.close();
