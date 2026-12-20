import assert from "node:assert/strict";
import { once } from "node:events";
import { randomBytes } from "node:crypto";
import { chromium } from "playwright";
import { createOwnerServer } from "../../backend/src/render.js";

const server = createOwnerServer({
  origin: "https://example.invalid",
  password: randomBytes(36).toString("hex"),
});
server.listen(0, "127.0.0.1");
await once(server, "listening");
let browser;
try {
  const base = "http://127.0.0.1:" + server.address().port;
  browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_BROWSER_CHANNEL || undefined });
  const page = await browser.newPage({ reducedMotion: "reduce" });
  page.setDefaultTimeout(5500);
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("response", r => { if (r.status() >= 400) errors.push(r.url()); });
  await page.goto(base);
  await page.evaluate(() => document.fonts.ready);
  const button = name => page.getByRole("button", { name, exact: true });
  const link = name => page.getByRole("link", { name, exact: true });
  for (const width of [1585, 1440, 1280, 1024, 981, 980, 768, 721, 601, 600, 390, 366, 360, 320, 304, 289]) {
    await page.setViewportSize({ width, height: width >= 981 ? Math.round(width * .626) : 844 });
    if (process.env.CAPTURE_DIR && [1585, 1280, 981, 768, 390, 320, 304, 289].includes(width)) {
      await page.screenshot({ path: process.env.CAPTURE_DIR + "/" + width + ".png", fullPage: true });
    }
    const issues = await page.evaluate(() => {
      const checks = [...document.querySelectorAll("html, h1, .line, .actions, .participant, .window-head, .nav, .output")];
      const overflow = checks.filter(el => el.scrollWidth > el.clientWidth + 1).map(el =>
        [el.className || el.nodeName, el.clientWidth, el.scrollWidth]);
      const logo = document.querySelector(".nav .brand").getBoundingClientRect();
      const access = document.querySelector(".access").getBoundingClientRect();
      const signIn = document.querySelector(".signin");
      if (access.left < logo.right + 6) overflow.push("crowded header");
      if (signIn.offsetHeight > parseFloat(getComputedStyle(signIn).fontSize) * 3) overflow.push("sign-in wrap");
      return overflow;
    });
    if (issues.length) errors.push({ width, issues });
  }
  await button("Navigation").click();
  await link("GitHub ↗").waitFor();
  await link("FAQ").click();
  await page.locator("summary").first().click();
  assert.equal(await page.locator("details[open]").count(), 1);
  await button("Run code").click();
  assert.equal(await page.locator("#results strong").count(), 3);
  assert.ok((await page.locator("#results strong").allTextContents()).every(text => text.includes("✓")));
  await page.keyboard.press("Escape");
  await page.locator("#file").click();
  await button("Open solution.js").click();
  await button("Mute demo microphone").click();
  await button("Turn demo camera off").click();
  await button("End demo").click();
  await button("Restart demo").click();
  await button("Mute demo microphone").waitFor();
  assert.equal(await link("Create host ID").getAttribute("href"), "/register");
  assert.equal(await link("Sign in").getAttribute("href"), "/sign-in");
  assert.equal(await link("Owner sign-in").getAttribute("href"), "/owner");
  await button("Join room").click();
  assert.equal(await page.locator("#invite:invalid").count(), 1);
  assert.deepEqual(errors, []);
  console.log("Landing page layout, mobile navigation, FAQ, example results, demo controls and entry points passed.");
} finally {
  await browser?.close();
  server.close();
}
