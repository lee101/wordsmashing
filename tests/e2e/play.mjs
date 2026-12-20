// E2E: play real moves in the browser. Usage: BASE=http://127.0.0.1:9811 node tests/e2e/play.mjs
import assert from "node:assert/strict";
import { chromium } from "playwright";

const BASE = process.env.BASE || "http://127.0.0.1:9811";
const browser = await chromium.launch({ channel: "chromium" });
const results = [];
const pending = [];
function test(name, vp, fn) { pending.push(runTest(name, vp, fn)); }
async function runTest(name, vp, fn) {
  const ctx = await browser.newContext({ viewport: vp, isMobile: vp.width < 500, hasTouch: vp.width < 500 });
  await ctx.route(/googlesyndication|twohelixes|googleapis\.com\/wordsmashing/, (r) => r.abort());
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const t0 = Date.now();
  try {
    await fn(page);
    assert.deepEqual(errors, [], "no page errors");
    results.push(`ok   ${name} (${Date.now() - t0}ms)`);
  } catch (e) {
    results.push(`FAIL ${name}: ${e.message.split("\n")[0]}`);
    await page.screenshot({ path: `visualbench/shots/FAIL-${name.replace(/\W+/g, "_")}.png` });
  }
  await ctx.close();
}
const cell = (page, y, x) => page.locator(".gameon-board table").locator(`tr:nth-child(${y + 1}) > td:nth-child(${x + 1})`);
async function tap(page, y, x) {
  const box = await cell(page, y, x).boundingBox();
  // tap near the cell corner: the whole cell must be a tap target
  const px = box.x + box.width * 0.15, py = box.y + box.height * 0.85;
  if (page.context()._options?.hasTouch) await page.touchscreen.tap(px, py); else await page.mouse.click(px, py);
}
const ready = (page) => page.waitForFunction(() => window.wordsReady && document.querySelector(".gameon-board table"));

for (const vp of [{ width: 390, height: 844 }, { width: 1366, height: 800 }]) {
  test(`level 1 make WORD @${vp.width}`, vp, async (page) => {
    await page.goto(BASE + "/campaign/easy/1");
    await ready(page);
    const cellPx = await page.evaluate(() => document.querySelector(".gameon-board td").offsetWidth);
    assert.ok(cellPx >= 40, `cells should be finger sized, got ${cellPx}`);
    await tap(page, 0, 0);
    await page.waitForSelector("td.ws-reach");
    const reach = await page.locator("td.ws-reach").count();
    assert.ok(reach >= 10, `reach hints shown (${reach})`);
    await tap(page, 3, 3);
    await page.waitForSelector(".ws-fx__word", { timeout: 3000 });
    const msg = await page.locator(".ws-fx__word").first().textContent();
    assert.match(msg, /WORD/);
    await page.waitForSelector("#mm-next-level", { timeout: 5000 });
    assert.equal(await page.locator(".ws-result__star.is-on").count(), 3, "3 stars on results screen");
    assert.ok(await page.locator("#mm-next-level.ws-next-primary").isVisible(), "Next is the primary action");
  });
}

test("invalid move shakes, valid move ends turn", { width: 390, height: 844 }, async (page) => {
  await page.goto(BASE + "/campaign/easy/3");
  await ready(page);
  // level 3: R at (0,3) is boxed in by A? find a selectable red tile and an unreachable empty cell via game state
  const plan = await page.evaluate(() => {
    const b = APP.game.board;
    for (const t of b.tiles) {
      if (!t.letter || t.halfgrown || !t.isRed) continue;
      const reach = new Set(b.getAllReachableTilesFrom(t).map((r) => r.yPos + "," + r.xPos));
      const bad = b.tiles.find((e) => !e.letter && e.canPassThrough && !reach.has(e.yPos + "," + e.xPos));
      const good = b.tiles.find((e) => reach.has(e.yPos + "," + e.xPos));
      if (bad && good) return { src: [t.yPos, t.xPos], bad: [bad.yPos, bad.xPos], good: [good.yPos, good.xPos] };
    }
    return null;
  });
  assert.ok(plan, "found a tile with an unreachable empty cell");
  await tap(page, ...plan.src);
  await tap(page, ...plan.bad);
  await page.waitForSelector("td.ws-nope", { timeout: 1000 });
  const stillSelected = await page.evaluate(() => !!APP.game.currentSelected);
  assert.ok(stillSelected, "selection kept after invalid move");
  const movesBefore = await page.locator(".mm-end-condition").textContent();
  await tap(page, ...plan.good);
  await page.waitForFunction((b) => document.querySelector(".mm-end-condition").textContent !== b, movesBefore, { timeout: 3000 });
});

test("versus AI replies", { width: 820, height: 1180 }, async (page) => {
  await page.goto(BASE + "/versus/1player");
  await ready(page);
  const plan = await page.evaluate(() => {
    const b = APP.game.board;
    for (const t of b.tiles) {
      if (!t.letter || t.halfgrown || !t.isRed) continue;
      const r = b.getAllReachableTilesFrom(t);
      if (r.length) return { src: [t.yPos, t.xPos], dst: [r[0].yPos, r[0].xPos] };
    }
  });
  await tap(page, ...plan.src);
  const blueBefore = await page.evaluate(() => APP.game.board.tiles.filter((t) => t.letter && !t.isRed).map((t) => t.yPos + "," + t.xPos).sort().join("|"));
  await tap(page, ...plan.dst);
  await page.waitForFunction(() => APP.game.players_turn === 2, null, { timeout: 3000 });
  await page.waitForFunction(() => APP.game.players_turn === 1 && !APP.game.isAnimating, null, { timeout: 5000 });
  const blueAfter = await page.evaluate(() => APP.game.board.tiles.filter((t) => t.letter && !t.isRed).map((t) => t.yPos + "," + t.xPos).sort().join("|"));
  assert.notEqual(blueAfter, blueBefore, "blue moved");
});

await Promise.all(pending);
await browser.close();
console.log(results.join("\n"));
if (results.some((r) => r.startsWith("FAIL"))) process.exit(1);
