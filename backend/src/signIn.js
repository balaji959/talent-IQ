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

function page(title, body) {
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
</style></head><body><main>
<header><svg viewBox="0 0 24 24" fill="none" stroke="#0a291d" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m4 6 6 6-6 6m9 0h7"/></svg>Talent IQ</header>
<h1>${title}</h1>${body}</main></body></html>`;
}
