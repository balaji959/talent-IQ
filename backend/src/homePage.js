import { twoSum, checkSolution } from "../welcome/solution.js";

const icons = {
  arrow: "M3 12h18m-7-7 7 7-7 7",
  north: "M5 19 19 5M6 5h13v13",
  keyboard: "M3 4h18q2 0 2 2v12q0 2-2 2H3q-2 0-2-2V6q0-2 2-2ZM5 8h.1M9 8h.1M13 8h.1M17 8h.1M6 12h.1M10 12h.1M14 12h.1M18 12h.1M8 16h8",
  shield: "M12 2Q7 5 3 5v6q0 7 9 11 9-4 9-11V5q-4 0-9-3Zm-4 10 3 3 5-6",
  code: "M6 7 1 12l5 5m12-10 5 5-5 5M15 3 9 21",
  clock: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 6v6l5 3",
  wifi: "M1 8a17 17 0 0 1 22 0M5 12a11 11 0 0 1 14 0M8.5 16a5.5 5.5 0 0 1 7 0M12 19.5h.01",
  video: "M3 5h11q2 0 2 2v10q0 2-2 2H3q-2 0-2-2V7q0-2 2-2Zm13 5 7-4v12l-7-4",
  microphone: "M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0ZM5 11v1a7 7 0 0 0 14 0v-1M12 19v3m-3 0h6",
  mute: "M9 9V5a3 3 0 0 1 6 0v2M9 12a3 3 0 0 0 5 2M5 11v1q0 2 1 3M9 18a7 7 0 0 0 10-6v-1M12 19v3m-3 0h6M3 21 21 3",
  check: "M4 12l5 5L20 6",
  close: "M5 5 19 19M5 19 19 5",
  menu: "M3 6h18M3 12h18M3 18h18",
  phone: "M1 13q11-10 22 0l-3 4-4-2v-3q-4-1-8 0v3l-4 2Z",
  play: "M7 3v18l14-9Z",
  github: "M12 .7a11.6 11.6 0 0 0-3.67 22.6c.58.1.8-.25.8-.56v-2.15c-3.26.71-3.95-1.38-3.95-1.38-.53-1.36-1.3-1.72-1.3-1.72-1.06-.73.08-.71.08-.71 1.18.08 1.8 1.21 1.8 1.21 1.04 1.8 2.74 1.28 3.41.98.11-.76.41-1.28.74-1.57-2.6-.3-5.33-1.31-5.33-5.81 0-1.29.45-2.33 1.21-3.16-.12-.3-.52-1.49.11-3.11 0 0 .98-.32 3.21 1.2a11.2 11.2 0 0 1 5.84 0c2.23-1.52 3.21-1.2 3.21-1.2.63 1.62.23 2.81.11 3.11a4.55 4.55 0 0 1 1.21 3.16c0 4.52-2.74 5.5-5.34 5.8.42.37.8 1.08.8 2.18v3.17c0 .31.21.68.8.56A11.6 11.6 0 0 0 12 .7Z",
};
function icon(name) {
  const paint = ["play", "phone", "github"].includes(name) ? 'fill="currentColor"' :
    'fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"';
  return `<svg aria-hidden="true" viewBox="0 0 24 24" ${paint}><path d="${icons[name]}"/></svg>`;
}

const tokenColors = new Map([
  ["keyword", ["function", "const", "let", "for", "if", "new", "return"]],
  ["fn", ["twoSum", "Map", "has", "get", "set"]],
  ["variable", ["seen", "nums", "complement", "i", "length"]],
  ["number", ["0"]],
].flatMap(([color, tokens]) => tokens.map(token => [token, color])));

// The code comes only from the bundled sample. Never interpolate visitor input here.
const lines = twoSum.toString().split(/\r?\n/).map((source, index) => {
  const html = source.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replace(/\b\w+\b/g, token => tokenColors.has(token) ? `<b class="${tokenColors.get(token)}">${token}</b>` : token);
  const caret = source.includes("seen.set") ? '<i class="caret" aria-hidden="true">Arjun</i>' : "";
  return `<span class="line" data-num="${index + 1}">${html}${caret}</span>`;
}).join("");

const examples = checkSolution();
const repository = "https://github.com/balaji959/talent-IQ/tree/talent-iq-render";
const preview = `
<section aria-label="Interactive interview room demo" class="preview" id="preview">
  <div class="window">
    <header class="window-head">
      <h2>${icon("code")} Interview room</h2>
      <span class="live"><i></i>Live demo</span>
      <span class="timer">${icon("clock")}<span id="time">24:18</span></span>
    </header>
    <div class="workspace">
      <div class="editor">
        <div class="files"><button id="file" aria-expanded="true" aria-controls="code">
          <span>JS</span>solution.js ${icon("close")}
        </button></div>
        <div class="source"><code id="code">${lines}</code>
          <button id="reopen" hidden>Open solution.js</button>
        </div>
        <div class="output">
          <span class="passed"><i>${icon("check")}</i>${examples.filter(x => x.passed).length} tests passed</span>
          <button id="run" aria-haspopup="dialog">${icon("play")} Run code</button>
        </div>
      </div>
      <div class="call">
        <div class="participant maya"><span>Maya</span>
          <div class="waveform" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>${icon("mute")}
        </div>
        <div class="participant arjun"><span>Arjun</span>${icon("mute")}</div>
        <div class="call-controls">
          <button id="mic" aria-label="Mute demo microphone" title="Mute demo microphone">${icon("microphone")}</button>
          <button id="camera" aria-label="Turn demo camera off" title="Turn demo camera off">${icon("video")}</button>
          <button id="hangup" aria-label="End demo" title="End demo">${icon("phone")}</button>
        </div>
      </div>
    </div>
    <div id="ended" hidden><p>Demo ended</p><button id="restart">Restart demo</button></div>
    <span class="sr-only" role="status" id="feedback"></span>
  </div>
</section>`;

const features = [
  ["code", "Shared editor", "Write and run code together."],
  ["video", "Video & chat", "Talk through your approach."],
  ["wifi", "Connection recovery", "Keep typing if your internet drops."],
];
const faqs = [
  ["Do I need an account to join?", "Only the host needs a host ID. Follow the invite link or enter the room code above, type your name and wait for the host to admit you."],
  ["What’s the difference between the two codes?", "Your private host code and name let you sign in. Save them when you register. A room code opens the waiting room for one interview. Share only the room code or invitation link."],
  ["How many people can join a room?", "Two people can work in a room at once, one host and one guest. As a host, you can have up to four active rooms."],
  ["What happens if my connection drops?", "Keep the original tab open. Pending edits can sync when you reconnect to the same active room. Once you’re both back, the host can restore up to 30 minutes of lost time. A server restart or an expired room ends the session."],
  ["Will the demo use my camera or microphone?", "The demo uses illustrated avatars and simulated call controls. In a real interview, you choose when to enable your own microphone or camera."],
];

const wave = `<svg class="ribbon" aria-hidden="true" viewBox="0 0 1585 245" preserveAspectRatio="none">
  <defs><linearGradient id="ink" x1="0" x2="1">
    <stop stop-color="#00d097"/><stop offset=".35" stop-color="#0fbf86"/>
    <stop offset=".63" stop-color="#0ab37b"/><stop offset="1" stop-color="#06866a" stop-opacity=".32"/>
  </linearGradient></defs>
  <g fill="none" stroke="url(#ink)" stroke-width=".9">
  ${Array.from({ length: 23 }, (_, n) => {
    const t = n / 22;
    const y = (top, bottom) => Math.round(top + (bottom - top) * t);
    return `<path opacity="${(.83 - t * .68).toFixed(2)}" d="M-20 ${y(119,265)}
      C 122 ${y(80,158)}, 235 ${y(104,177)}, 400 131
      C 625 ${y(168,68)}, 730 ${y(245,160)}, 1000 210
      C 1220 ${y(181,251)}, 1450 ${y(108,199)}, 1605 ${y(-5,144)}"/>`;
  }).join("")}</g></svg>`;

export function homePage(restricted = false) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#031113">
  <title>Talent IQ · Practice coding interviews together</title>
  <meta name="description" content="Practice a one-on-one coding interview with a partner. Share a JavaScript editor, run examples, and talk over video or chat. Guests can join by invitation.">
  ${restricted ? '<meta name="robots" content="noindex">' : ""}
  <link rel="icon" href="/welcome/talent.svg">
  <link rel="preload" href="/welcome/geist.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="preload" href="/welcome/avatars.webp" as="image">
  <link rel="stylesheet" href="/welcome/home.css">
  <script type="module" src="/welcome/home.js"></script>
</head>
<body>
  <header class="mast" id="top">
    <div class="wrap nav">
      <a class="brand" href="/"><img src="/welcome/talent.svg" alt="">Talent IQ</a>
      <nav id="links" aria-label="On this page">
        <a href="#features">Features</a><a href="#how">How it works</a><a href="#faq">FAQ</a>
        <a class="mobile-repo" href="${repository}" target="_blank" rel="noopener noreferrer">GitHub ↗</a>
      </nav>
      <div class="access">
        <a class="repo" href="${repository}" target="_blank" rel="noopener noreferrer" aria-label="Talent IQ on GitHub">${icon("github")}</a>
        <a class="signin" href="/sign-in">Sign in ${icon("north")}</a>
        <button class="menu" aria-label="Navigation" aria-expanded="false" aria-controls="links">${icon("menu")}</button>
      </div>
    </div>
  </header>
  <main>
    <div class="hero">
      ${wave}
      <div class="wrap columns">
        <section class="intro" aria-labelledby="title">
          <p class="eyebrow"><i></i>1:1 interview practice</p>
          <h1 id="title">Code together.<br><em>Interview better.</em></h1>
          <p class="lead">Practice technical interviews with a partner in a shared code editor with built-in video and chat.</p>
          ${restricted ? '<p class="notice" role="status"><a href="/sign-in">Sign in</a> to open your dashboard.</p>' : ""}
          <div class="actions">
            <a href="/register" class="create">Create host ID ${icon("arrow")}</a>
            <form method="post" action="/join" aria-label="Join an interview">
              ${icon("keyboard")}
              <label class="sr-only" for="invite">Room code or invite link</label>
              <input id="invite" name="invite" placeholder="Room code or link" autocomplete="off" spellcheck="false" required maxlength="256">
              <button aria-label="Join room">Join ${icon("arrow")}</button>
            </form>
          </div>
          <p class="hint">${icon("shield")} Guests can join without an account.</p>
        </section>
        ${preview}
      </div>
    </div>
    <section class="features" id="features" aria-label="Features">
      ${features.map(([symbol, name, copy]) => `<div class="feature"><span>${icon(symbol)}</span>
        <div><h2>${name}</h2><p>${copy}</p></div></div>`).join("")}
    </section>
    <section class="guide wrap" id="how" aria-labelledby="guide-title">
      <h2 id="guide-title">How it works</h2>
      <ol>
        <li><h3>Choose a problem</h3><p>Create a host ID or sign in. On your dashboard, select <strong>Create room</strong> and choose a coding problem.</p></li>
        <li><h3>Invite a partner</h3><p>Send the room code or invite link. Check your partner’s name in the waiting room and select <strong>Admit</strong>.</p></li>
        <li><h3>Practice together</h3><p>Explain your approach as you edit. Use <strong>Run code</strong> to check examples and compare results before ending the room.</p></li>
      </ol>
    </section>
    <section class="faq wrap" id="faq" aria-labelledby="questions">
      <h2 id="questions">FAQ</h2>
      <div>${faqs.map(([question, answer]) => `<details><summary>${question}</summary><p>${answer}</p></details>`).join("")}</div>
    </section>
  </main>
  <footer class="wrap"><a class="brand" href="/"><img src="/welcome/talent.svg" alt="">Talent IQ</a>
    <a href="/owner">Owner sign-in</a><a href="#top">Back to top ↑</a></footer>
  <dialog aria-labelledby="results-title">
    <form method="dialog"><button aria-label="Close results">${icon("close")}</button></form>
    <p class="eyebrow">JavaScript demo</p><h2 id="results-title">Two Sum</h2>
    <p>Find two numbers that add up to the target and return their positions.</p>
    <div id="results"></div>
    <a class="create" href="/register">Host an interview ${icon("arrow")}</a>
  </dialog>
</body></html>`;
}
