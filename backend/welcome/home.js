import { checkSolution } from "./solution.js";

const byId = id => document.getElementById(id);

// The sign-in gate also handles a host reopening an expired room.
try {
  const match = location.pathname.match(/^\/interview\/([A-Za-z0-9_-]{32})$/);
  if (match) sessionStorage.removeItem("talentiq:pending:v1:host:" + match[1]);
} catch {}

const menu = document.querySelector(".menu");
const links = byId("links");
function showMenu(open) {
  menu.setAttribute("aria-expanded", String(open));
  links.classList.toggle("open", open);
}
menu.onclick = event => {
  const open = !links.classList.contains("open");
  showMenu(open);
  if (open && event.detail === 0) links.querySelector("a").focus();
};
document.addEventListener("click", event => {
  if (!menu.contains(event.target)) showMenu(false);
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && links.classList.contains("open")) {
    showMenu(false);
    menu.focus();
  }
});
document.querySelector(".nav").addEventListener("focusout", event => {
  if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) showMenu(false);
});

const dialog = document.querySelector("dialog");
byId("run").onclick = () => {
  const rows = checkSolution().map(({ nums, target, answer, passed }) => {
    const row = document.createElement("div");
    const input = document.createElement("code");
    input.textContent = "[" + nums.join(", ") + "]  ·  Target " + target;
    const output = document.createElement("strong");
    output.textContent = (passed ? "✓ " : "✗ ") + "[" + answer.join(", ") + "]";
    row.append(input, output);
    return row;
  });
  byId("results").replaceChildren(...rows);
  dialog.showModal();
};
dialog.addEventListener("click", event => {
  if (event.target !== dialog) return;
  const rect = dialog.getBoundingClientRect();
  if (event.clientX < rect.left || event.clientX > rect.right ||
      event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
});

function toggleFile(visible) {
  byId("code").hidden = !visible;
  byId("reopen").hidden = visible;
  byId("file").setAttribute("aria-expanded", String(visible));
  byId("run").disabled = !visible;
  if (!visible) byId("reopen").focus();
}
byId("file").onclick = () => toggleFile(byId("code").hidden);
byId("reopen").onclick = () => {
  toggleFile(true);
  byId("file").focus();
};

// Only the illustrations change. This demo never requests access to hardware.
const preview = byId("preview");
function setControl(id, disabled, label) {
  const control = byId(id);
  control.classList.toggle("off", disabled);
  control.title = label;
  control.setAttribute("aria-label", label);
}
function setMute(off) {
  preview.classList.toggle("muted", off);
  setControl("mic", off, off ? "Unmute demo microphone" : "Mute demo microphone");
}
function setVideo(off) {
  preview.classList.toggle("camera-off", off);
  setControl("camera", off, off ? "Turn demo camera on" : "Turn demo camera off");
}
byId("mic").onclick = () => {
  setMute(!preview.classList.contains("muted"));
  byId("feedback").textContent = preview.classList.contains("muted") ? "Demo muted" : "Demo unmuted";
};
byId("camera").onclick = () => {
  setVideo(!preview.classList.contains("camera-off"));
  byId("feedback").textContent = preview.classList.contains("camera-off") ? "Demo video off" : "Demo video on";
};

let start = Date.now();
function updateTime() {
  const seconds = (24 * 60 + 18 + Math.floor((Date.now() - start) / 1000)) % 3600;
  byId("time").textContent = [Math.floor(seconds / 60), seconds % 60]
    .map(n => String(n).padStart(2, "0")).join(":");
}
let timer = setInterval(updateTime, 1000);
byId("hangup").onclick = () => {
  clearInterval(timer);
  byId("ended").hidden = false;
  preview.querySelector(".workspace").inert = true;
  preview.classList.add("stopped");
  byId("restart").focus();
};
byId("restart").onclick = () => {
  byId("ended").hidden = true;
  preview.querySelector(".workspace").inert = false;
  preview.classList.remove("stopped");
  setMute(false);
  setVideo(false);
  toggleFile(true);
  start = Date.now();
  updateTime();
  timer = setInterval(updateTime, 1000);
  byId("run").focus();
};
