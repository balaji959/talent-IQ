const nameField = `<label for="name">Your name</label>
<input id="name" name="name" autocomplete="username" maxlength="48" required placeholder="Full name" />`;

function joinForm(invalid) {
  return `<form method="post" action="/join">
<label for="invite">Room code or invite link</label>
<input id="invite" name="invite" maxlength="256" required autocomplete="off" spellcheck="false" placeholder="XXXXX-XXXXX" />
${invalid ? '<small role="alert">Room unavailable. Check the code or ask the host for a new link.</small>' : ""}
<button class="outline">Join room <span aria-hidden="true">→</span></button>
</form>`;
}

export function homePage(restricted = false) {
  return page("Practice coding together", `<div class="intro">
<div class="eyebrow">1:1 coding interviews</div>
<h1>Practice coding<br><em>together.</em></h1>
<p>Pick a problem, invite a partner and work in one live editor with chat and video.</p>
${restricted ? '<p role="status">Sign in to open your dashboard.</p>' : ""}
<div class="actions"><a class="primary" href="/register">Create host ID</a>
<a class="secondary" href="/sign-in">Sign in</a></div>
</div>
<section>
<div class="eyebrow"><span class="dot"></span> Guest access</div>
<h2>Got an invitation?</h2>
<p>Join with your name. The host will let you in.</p>
${joinForm(false)}
</section>`, true);
}

export function joinPage(invalid = false) {
  return page("Join a room", `<p>Enter the code or link your host shared. You can join as a guest without a host ID.</p>${joinForm(invalid)}`);
}

export function hostForm(register, invalid = false) {
  return page(register ? "Create host ID" : "Host sign-in", `<p>${register
    ? "Choose a name to get a private sign-in code. You’ll use both to manage your rooms."
    : "Enter the same name and private code you saved when you created your ID."}</p>
<form method="post" action="/hosts/${register ? "create" : "login"}">
${nameField}
${register ? "" : `<label for="code">Private host code</label>
<input type="password" name="code" id="code" required maxlength="128" autocomplete="current-password" placeholder="TIQ-…" />`}
${invalid ? `<small role="alert">${register
    ? "Use a personal name of up to 48 characters starting with a letter or number."
    : "The name and private host code don’t match. Check the spelling and capitalization."}</small>` : ""}
<button>${register ? "Create host ID" : "Sign in"}</button>
</form>
<aside>${register ? 'Already have an ID? <a href="/sign-in">Sign in</a>'
    : 'Lost your code? <a href="/register">Create a new host ID</a>'}</aside>`);
}

export function newHost(name, code) {
  // Both values are generated or allow-listed in hosts.js.
  return page("Save your host ID", `<p>Sign in again with the name <strong>${name}</strong> and this private code. Store both in a password manager.</p>
<label for="privateCode">Private host code</label>
<textarea id="privateCode" rows="3" spellcheck="false" readonly>${code}</textarea>
<button id="copy" class="outline" aria-live="polite">Copy private code</button>
<aside>Shown once. We can’t recover it. Only share the room code or invite link with your guest.</aside>
<a class="primary" href="/dashboard">Open dashboard</a>
<script>
const field = document.getElementById("privateCode");
const copy = document.getElementById("copy");
copy.onclick = async () => {
  field.select();
  try {
    await navigator.clipboard.writeText(field.value);
    copy.textContent = "Copied";
  } catch { copy.textContent = "Selected · copy manually"; }
};
addEventListener("pagehide", () => { field.value = ""; field.textContent = ""; });
addEventListener("pageshow", e => { if(e.persisted) location.replace("/"); });
</script>`);
}

export function expiredInvite() {
  return page("Invitation expired", "<p>This interview has ended or the link is invalid. Ask the host for a new invitation.</p>");
}

export function signInPage(invalid = false, next = "/dashboard") {
  return page("Owner sign-in", `<p>Enter your password to open your private practice dashboard and interview rooms.</p>
<form method="post" action="/sign-in">
<input type="hidden" name="next" value="${next}"/>
<label for="password">Password</label>
<input type="password" id="password" name="password" autocomplete="current-password" required maxlength="256"/>
${invalid ? '<small role="alert">Incorrect password. Please try again.</small>' : ""}
<button>Sign in</button>
</form>`);
}

function page(title, body, home = false) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"/><title>${title} · Talent IQ</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="icon" href="data:,">
<style>
*{box-sizing:border-box}body{margin:0;background:radial-gradient(circle at top,#15362f,transparent 65%),#101719;color:#eff9f5;display:grid;place-items:center;min-height:100svh;font:16px/1.55 "Segoe UI",Arial,sans-serif;padding:20px}
main{background:#162225;border:1px solid #324844;padding:clamp(24px,6vw,38px);width:min(100%,430px);border-radius:20px;box-shadow:0 24px 100px #0003}header{display:flex;gap:11px;align-items:center;font-weight:700;font-size:22px;margin-bottom:33px}svg{padding:6px;background:#8cf5ba;border-radius:10px;width:35px;height:35px}
h1{font-size:30px;line-height:1.2;letter-spacing:-.8px;margin:0 0 10px}
p{color:#b6ccc5;margin:0 0 26px}label{display:block;margin-bottom:8px;font-size:14px;font-weight:600}
button,input{width:100%;border-radius:10px;padding:13px;font:inherit}input{background:#0e1719;color:#fff;border:1px solid #416059}input:focus,button:focus-visible{outline:2px solid #8cf5ba;outline-offset:3px}
button{background:#8cf5ba;color:#102d20;cursor:pointer;font-weight:650;margin-top:20px;border:0}button:hover{background:#abffce}small{display:block;color:#ffb5a4;margin-top:10px;font-size:14px}
body{background:radial-gradient(ellipse at 12% 22%,#19483977,transparent 58%),radial-gradient(ellipse at 99% 94%,#17443866,transparent 46%),#0d1517}
main{width:min(100%,448px);min-width:0}
header a,.actions,.primary,.secondary,.eyebrow{display:flex;align-items:center;gap:12px}
a{color:#8cf5ba;text-underline-offset:4px}header a,.primary,.secondary{color:inherit;text-decoration:none}
.primary,.secondary{justify-content:center;border-radius:10px;padding:13px 19px;font-weight:650;min-height:50px}
.primary{background:#8cf5ba;color:#0d2b1d}aside+.primary{margin-top:22px}
.primary:hover{background:#bcffda}.secondary,.outline{background:transparent;color:#e2fff0;border:1px solid #527369}
.secondary:hover,.outline:hover{background:#1c3b32;border-color:#83d4ad}
.outline span{margin-left:6px}textarea{display:block;resize:none;width:100%;border:1px solid #416059;background:#0e1719;color:#8cf5ba;border-radius:10px;padding:10px;font:14px/1.45 Consolas,monospace;word-break:break-all}
textarea+button{margin-top:10px}input+label,aside{margin-top:18px}aside,footer{font-size:14px;color:#b8c9c5}
footer{margin-top:26px;display:flex;justify-content:space-between;gap:18px}footer a{color:#b8c9c5}
strong{overflow-wrap:anywhere;color:#fff}
.landing{width:min(100%,1020px);background:none;border:0;box-shadow:none;padding:0}
.landing header{margin-bottom:clamp(40px,9vh,96px)}
.landing footer{margin-top:clamp(40px,9vh,96px);border-top:1px solid #334842;padding-top:21px}
.split{display:grid;grid-template-columns:1.18fr 1fr;gap:clamp(30px,5vw,88px);align-items:center}
.eyebrow{letter-spacing:1.8px;text-transform:uppercase;color:#8cf5ba;font-size:12px;font-weight:650}
.intro h1{font-size:clamp(44px,5.6vw,70px);line-height:1.04;letter-spacing:-.054em;margin:20px 0}
em{font-style:normal;color:#8cf5ba}.intro p{max-width:395px;font-size:18px}
section{background:linear-gradient(135deg,#1b312e,#162225 76%);border-radius:22px;padding:clamp(24px,3.6vw,40px);border:1px solid #3b554c;box-shadow:0 28px 80px #0003}
.dot{height:8px;width:8px;border-radius:50%;background:#8cf5ba;box-shadow:0 0 0 4px #8cf5ba18}
h2{font-size:28px;letter-spacing:-1px;margin:14px 0 6px;line-height:1.2}
@media(max-width:760px){.landing{max-width:480px;padding:10px 0}.split{grid-template-columns:1fr;gap:32px}.landing header{margin-bottom:30px}.intro h1{margin:12px 0}.intro p{font-size:16px;margin-bottom:19px}.landing footer{margin-top:30px}.actions a{padding:12px 15px}.actions .primary{flex:1}section p{margin-bottom:16px}section button{margin-top:14px}}
</style></head><body><main class="${home ? "landing" : ""}">
<header><a href="/"><svg viewBox="0 0 24 24" fill="none" stroke="#0a291d" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m4 6 6 6-6 6m9 0h7"/></svg>Talent IQ</a></header>
${home ? `<div class="split">${body}</div>` : `<h1>${title}</h1>${body}`}
<footer>${home ? '<a href="/owner">Owner sign-in</a>' : '<a href="/">← Back to Talent IQ</a>'}
${home ? '<span>One host · One guest</span>' : '<a href="/join">Join a room</a>'}</footer>
</main>
<script>
// A closed invitation or expired owner session may return HTML before the app boots.
try {
  const match = location.pathname.match(/^\\/(join|interview)\\/([A-Za-z0-9_-]{32})$/);
  if (match) sessionStorage.removeItem("talentiq:pending:v1:" +
    (match[1] === "join" ? "guest:" : "host:") + match[2]);
} catch {}
</script></body></html>`;
}
