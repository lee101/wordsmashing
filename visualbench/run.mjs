// Visual bench: screenshot key pages + game states at 4 viewports and flag layout problems.
// Usage: BASE=http://127.0.0.1:9811 node visualbench/run.mjs [filter]
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";

const BASE = process.env.BASE || "http://127.0.0.1:9811";
const OUT = "visualbench/shots";
const FILTER = process.argv[2] || "";
const PAGES = ["/", "/campaign", "/campaign/easy", "/campaign/easy/1", "/campaign/easy/7", "/campaign/medium/3", "/campaign/hard/8", "/versus/1player", "/learn-english", "/how-to-play", "/blog"]
  .filter((p) => p.includes(FILTER));
const VIEWPORTS = [
  { name: "phone-se", width: 320, height: 568, mobile: true },
  { name: "phone", width: 390, height: 844, mobile: true },
  { name: "tablet", width: 820, height: 1180, mobile: true },
  { name: "desktop", width: 1366, height: 800, mobile: false },
];
await mkdir(OUT, { recursive: true });
const browser = await chromium.launch({ channel: "chromium" });
const problems = [];
for (const vp of VIEWPORTS) {
  const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: vp.mobile, hasTouch: vp.mobile, deviceScaleFactor: 1 });
  await ctx.route(/googlesyndication|twohelixes|googleapis\.com\/wordsmashing/, (r) => r.abort());
  for (const path of PAGES) {
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(BASE + path, { waitUntil: "load" });
    await page.waitForTimeout(900);
    const r = await page.evaluate((mobile) => {
      const de = document.documentElement;
      const small = [];
      if (mobile) {
        for (const el of document.querySelectorAll("a, button, .gameon-board td")) {
          if (el.closest(".gameon-board td") && el.tagName !== "TD") continue;
          const b = el.getBoundingClientRect();
          if (!b.width || !b.height || getComputedStyle(el).visibility === "hidden") continue;
          if (el.closest("p, li, footer, #footerbody") && el.tagName === "A") continue;
          const min = el.tagName === "TD" ? 33 : 36;
          if (b.height < min || b.width < min) small.push(`${el.tagName.toLowerCase()}.${(el.className || "").toString().slice(0, 20)}:${(el.textContent || "").trim().slice(0, 12)} ${Math.round(b.width)}x${Math.round(b.height)}`);
        }
      }
      const board = document.querySelector(".gameon-board");
      const bb = board && board.getBoundingClientRect();
      return { overflow: de.scrollWidth - de.clientWidth, small, boardBottom: bb ? Math.round(bb.bottom) : null, boardW: bb ? Math.round(bb.width) : null };
    }, vp.mobile);
    const tag = `${vp.name} ${path}`;
    if (r.overflow > 0) problems.push(`${tag}: horizontal overflow ${r.overflow}px`);
    if (r.small.length) problems.push(`${tag}: ${r.small.length} small tap targets e.g. ${r.small.slice(0, 3).join("; ")}`);
    if (r.boardBottom && r.boardBottom > vp.height) problems.push(`${tag}: board bottom ${r.boardBottom} > viewport ${vp.height} (board w ${r.boardW})`);
    if (errors.length) problems.push(`${tag}: JS errors ${errors.slice(0, 2).join(" | ")}`);
    await page.screenshot({ path: `${OUT}/${vp.name}${path.replace(/\//g, "_") || "_"}.png`, fullPage: false });
    await page.close();
  }
  await ctx.close();
}
await browser.close();
console.log(problems.length ? problems.join("\n") : "no problems");
