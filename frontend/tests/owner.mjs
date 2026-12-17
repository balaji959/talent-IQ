import assert from "node:assert/strict";
import { once } from "node:events";
import { chromium } from "playwright";
import { randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { createServer } from "node:tls";
import { createOwnerServer } from "../../backend/src/render.js";

// Ephemeral loopback HTTPS endpoint to exercise the production Secure cookie.
const pem = execFileSync(
  process.env.OPENSSL_BIN || "openssl",
  [
    "req",
    "-x509",
    "-nodes",
    "-subj",
    "/CN=localhost",
    "-newkey",
    "rsa:2048",
    "-days",
    "1",
    "-keyout",
    "-",
  ],
  { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], windowsHide: true },
);
const password = randomBytes(32).toString("base64");
const tls = createServer({ key: pem, cert: pem }, (stream) =>
  server.emit("connection", stream),
);
tls.listen(0, "127.0.0.1");
await once(tls, "listening");
const url = "https://127.0.0.1:" + tls.address().port;
const server = createOwnerServer({ origin: url, password });
let browser;
const errors = [];
let host, guest;
const button = (page, name) => page.getByRole("button", { name, exact: true });
const capture = async (page, name) => {
  if (process.env.CAPTURE_DIR && page && !page.isClosed())
    await page.screenshot({
      path: process.env.CAPTURE_DIR + "/" + name + ".png",
      fullPage: true,
    });
};
function syntheticDevices() {
  // Test-only tracks. Never open hardware or speakers.
  if (!navigator.mediaDevices) return;
  window.tracks = [];
  Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
    value: async (constraints) => {
      let track;
      if (constraints.video) {
        const canvas = document.createElement("canvas");
        canvas.width = 320;
        canvas.height = 180;
        const ctx = canvas.getContext("2d");
        setInterval(() => {
          ctx.fillStyle = "#29644d";
          ctx.fillRect(0, 0, 320, 180);
          ctx.fillStyle = "white";
          ctx.fillText(String(Date.now()), 32, 30);
        }, 80);
        track = canvas.captureStream(10).getVideoTracks()[0];
      } else {
        const context = new AudioContext();
        const oscillator = context.createOscillator();
        const dest = context.createMediaStreamDestination();
        oscillator.connect(dest);
        oscillator.start();
        track = dest.stream.getAudioTracks()[0];
      }
      window.tracks.push(track);
      return new MediaStream([track]);
    },
  });
}
const watch = (page) => {
  page.setDefaultTimeout(18000);
  page.on("pageerror", (e) => {
    errors.push(e.message);
    console.log("Page error", e.message.slice(0, 120));
  });
  return page;
};
const editor = (page) => page.locator(".monaco-editor .view-lines").first();
const type = async (page, where, source) => {
  await editor(page).click({ position: { x: 22, y: 13 } });
  await page.keyboard.press("ControlOrMeta+" + where);
  await page.keyboard.insertText(source);
};
const contains = (page, text) =>
  page.waitForFunction(
    (text) => document.querySelector(".view-lines")?.textContent.includes(text),
    text,
  );
try {
  browser = await chromium.launch({
    channel: process.env.PLAYWRIGHT_BROWSER_CHANNEL || undefined,
    args: ["--use-fake-device-for-media-stream", "--mute-audio"],
  });
  const context = await browser.newContext({
    ignoreHTTPSErrors: true,
    viewport: { width: 1366, height: 850 },
  });
  await context.addInitScript(syntheticDevices);
  host = watch(await context.newPage());
  await host.goto(url);
  await host.getByText("Owner sign-in").waitFor();
  await capture(host, "render-login");
  await host.getByLabel("Password").fill(password);
  await button(host, "Sign in").click();
  await host.getByText("Practice dashboard").waitFor();
  await capture(host, "pair-dashboard");
  await host.getByRole("link", { name: "Start interview" }).click();
  await button(host, "Create room").click();
  await editor(host).waitFor();
  await host.getByText("Waiting for partner").waitFor();
  await button(host, "Copy invite link").waitFor();
  const invite = await host.getByText("Open guest tab").getAttribute("href");
  assert.ok(invite.startsWith(url + "/join/"));
  await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: url });
  await button(host, "Copy invite link").click();
  await button(host, "Copied").waitFor();
  assert.equal(await host.evaluate(() => navigator.clipboard.readText()), invite);
  await capture(host, "room-alone");
  const outside = await browser.newContext({ ignoreHTTPSErrors: true, viewport: {width: 390, height: 820} });
  await outside.addInitScript(syntheticDevices);
  guest = watch(await outside.newPage());
  await guest.goto(invite);
  await guest.getByLabel("Your name").fill("Ada Patel");
  await capture(guest, "guest-invite");
  await button(guest, "Join interview").click();
  await guest.getByText("Waiting for approval").waitFor();
  await host.getByText("Ada Patel").waitFor();
  assert.equal(await guest.locator(".monaco-editor").count(), 0);
  assert.equal(await guest.getByLabel("Message", { exact: true }).count(), 0);
  await capture(host, "admit");
  await button(host, "Decline").click();
  await guest.getByText("The host declined your request.").waitFor();
  await button(guest, "Back to invitation").click();
  await button(guest, "Join interview").click();
  await guest.getByText("Waiting for approval").waitFor();
  await button(guest, "Cancel request").click();
  await button(host, "Admit").waitFor({ state: "hidden" });
  await button(guest, "Join interview").click();
  await guest.getByText("Waiting for approval").waitFor();
  await guest.setViewportSize({width: 1280, height: 850});
  await host.reload();
  await button(host, "Admit").click();
  await editor(guest).waitFor();
  for (const page of [host, guest]) {
    await page.getByText("2 of 2 connected").waitFor();
    assert.equal(await page.evaluate(() => window.tracks.length), 0);
  }
  console.log("Host and invited tab connected. No hardware requested.");
  const third = watch(await outside.newPage());
  await third.goto(url + "/dashboard");
  await third.getByText("Owner sign-in").waitFor();
  await third.goto(invite);
  await third.getByLabel("Your name").fill("Ada Patel");
  await button(third, "Join interview").click();
  await third.getByText("Both seats in this interview are taken.").waitFor();
  assert.equal(await third.locator(".monaco-editor").count(), 0);
  await third.close();
  console.log("Third visitor blocked");
  const message = "Try a hash map & handle duplicates.";
  await guest.getByLabel("Message", { exact: true }).fill(message);
  await button(guest, "Send message").click();
  await host.getByText(message).waitFor();
  await Promise.all([
    type(host, "Home", "//hostEdit\n"),
    type(guest, "End", "\n//guestEdit"),
  ]);
  for (const page of [host, guest]) {
    await contains(page, "hostEdit");
    await contains(page, "guestEdit");
  }
  await button(guest, "Run code").click();
  await guest.getByText("Output differs").waitFor();
  await guest.reload();
  await guest.getByText(message).waitFor();
  await contains(guest, "guestEdit");
  await contains(guest, "hostEdit");
  await host.getByText("2 of 2 connected").waitFor();
  console.log("Chat, simultaneous edits, code run, reload and rejoin OK");
  await capture(host, "room");
  for (const page of [host, guest]) {
    await button(page, "Start video").click();
    await button(page, "Stop video").waitFor();
    await button(page, "Unmute").click();
    await button(page, "Mute").waitFor();
  }
  for (const page of [host, guest]) {
    await page.waitForFunction(() => {
      const remote = document.querySelector('.ti-feed:not(.self) video');
      return (
        document.querySelector('video[aria-label="You"]').videoWidth > 0 &&
        remote.videoWidth > 0 &&
        remote.currentTime > 0 &&
        remote.srcObject.getAudioTracks().some((t) => !t.muted)
      );
    });
  }
  await button(host, "Stop video").click();
  await host.waitForFunction(() => window.tracks[0].readyState === "ended");
  await guest.setViewportSize({ width: 375, height: 800 });
  await capture(guest, "room-mobile");
  assert.equal(
    await guest.evaluate(() => document.documentElement.scrollWidth),
    375,
  );
  assert.equal(await button(guest, "End room").count(), 0);
  console.log(
    "Bidirectional synthetic media, camera stop and mobile layout OK",
  );
  await button(host, "End room").click();
  await button(host, "End for both").click();
  for (const page of [host, guest]) {
    await page.getByText("The host ended this interview.").waitFor();
    assert.ok(
      await page.evaluate(() =>
        window.tracks.every((t) => t.readyState === "ended"),
      ),
    );
  }
  assert.equal((await guest.goto(invite)).status(), 410);
  await guest.getByText("Invitation expired").waitFor();
  await host.getByRole("link", { name: "Back to dashboard" }).click();
  await button(host, "Sign out").click();
  await host.getByText("Owner sign-in").waitFor();
  await host.goto(url + "/dashboard");
  await host.getByText("Owner sign-in").waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "Host approval, isolated guest, decline, cancel, expired room and logout passed.",
  );
} catch (e) {
  for (const page of [host, guest])
    if (page && !page.isClosed())
      console.log(
        await page.evaluate(() =>
          [...document.querySelectorAll("video")].map((el) => [
            el.videoWidth,
            el.paused,
            el.currentTime,
            el.srcObject?.getTracks().map((t) => t.kind + "-" + t.muted),
          ]),
        ),
      );
  await capture(host, "failure-host");
  await capture(guest, "failure-guest");
  throw e;
} finally {
  await browser?.close();
  server.close();
  tls.close();
}
