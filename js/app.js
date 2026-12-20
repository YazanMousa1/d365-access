import { CONFIG } from "./config.js?v=202612201250";
import * as store from "./store.js?v=202612201250";
import { derive, todayISO } from "./logic.js?v=202612201250";
import { h, bi, toast, initCombos } from "./ui.js?v=202612201250";
import * as dashboard from "./views/dashboard.js?v=202612201250";
import * as requests from "./views/requests.js?v=202612201250";
import * as accounts from "./views/accounts.js?v=202612201250";
import * as grants from "./views/grants.js?v=202612201250";
import * as reviews from "./views/reviews.js?v=202612201250";
import * as reports from "./views/reports.js?v=202612201250";
import * as settings from "./views/settings.js?v=202612201250";
import * as activity from "./views/activity.js?v=202612201250";
import * as guide from "./views/guide.js?v=202612201250";

const app = document.getElementById("app");
document.title = CONFIG.appTitle;

const NAV = [
  ["#/", "📊", "Dashboard", "لوحة المتابعة", dashboard],
  ["#/requests", "📝", "Requests", "الطلبات", requests],
  ["#/accounts", "👤", "Accounts", "الحسابات", accounts],
  ["#/grants", "🛡️", "Role Grants", "الصلاحيات", grants],
  ["#/reviews", "🔍", "Access Reviews", "المراجعات", reviews],
  ["#/reports", "🖨️", "Reports", "التقارير", reports],
  ["#/settings", "📋", "Lists & Settings", "القوائم والإعدادات", settings],
  ["#/activity", "🕘", "Activity", "سجل النشاط", activity],
  ["#/guide", "📘", "Guide", "الدليل", guide],
];

// ------------------------------------------------------------------ lock screen
function lockScreen(mode, message = "") {
  const titles = {
    create: ["Create a PIN", "أنشئ رمز الدخول"],
    enter: ["Enter the PIN", "أدخل رمز الدخول"],
    old: ["Enter the old PIN", "أدخل الرمز القديم"],
    name: ["Your name", "اسمك"],
  };
  const [en, ar] = titles[mode];
  const sub = {
    create: "This browser has no PIN yet. Choose one with at least 6 characters. Longer is safer.",
    enter: "",
    old: "The PIN of this site changed. Enter the old PIN once so this browser can open its saved records.",
    name: "Used in the activity log and as the default requester. It isn't a password.",
  }[mode];
  app.innerHTML = `
  <div class="lock">
    <form class="lock-card" autocomplete="off">
      <img src="assets/logo.png" alt="AL OJAIMI Industrial Group" class="lock-logo">
      <div class="lock-title">${h(CONFIG.appTitle)}<div class="ar" dir="rtl">${h(CONFIG.appTitleAr)}</div></div>
      <h2>${bi(en, ar)}</h2>
      ${sub ? `<p class="muted">${h(sub)}</p>` : ""}
      ${mode === "name"
    ? `<input class="input big" name="a" type="text" maxlength="60" placeholder="e.g. Yazan" value="${h(store.userName())}" required>`
    : `<input class="input big pin" name="a" type="password" autocomplete="off" placeholder="••••••" required minlength="${mode === "create" ? 6 : 1}">`}
      ${mode === "create" ? `<input class="input big pin" name="b" type="password" autocomplete="off" placeholder="Type it again · أعد كتابته" required>` : ""}
      <div class="lock-msg" role="alert">${h(message)}</div>
      <button class="btn primary big">${mode === "name" ? "Continue · متابعة" : "Open · دخول"}</button>
      ${mode === "enter" ? `<button type="button" class="link-btn" id="forgot">Forgot the PIN?</button>` : ""}
    </form>
  </div>`;
  const form = app.querySelector("form");
  const a = form.elements.a;
  a.focus();
  const forgot = app.querySelector("#forgot");
  if (forgot) forgot.addEventListener("click", () => {
    form.querySelector(".lock-msg").textContent = "Ask the person who shared this site for the PIN. Records saved in this browser can't be opened without it.";
  });
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const msg = form.querySelector(".lock-msg");
    const btn = form.querySelector("button.primary");
    btn.disabled = true;
    msg.textContent = "Checking…";
    try {
      if (mode === "name") {
        store.setUserName(a.value);
        return start();
      }
      if (mode === "create") {
        if (a.value !== form.elements.b.value) { msg.textContent = "The two PINs don't match."; btn.disabled = false; return; }
        await store.createLocalPin(a.value);
      }
      if (mode === "old") {
        const ok = await store.migrateWithOldPin(a.value);
        if (!ok) { msg.textContent = "That isn't the old PIN."; btn.disabled = false; return; }
        return afterUnlock();
      }
      const res = await store.unlock(a.value);
      if (res === "ok") return afterUnlock();
      if (res === "needs-old-pin") return lockScreen("old");
      if (res === "locked") msg.textContent = `Too many wrong tries. Wait ${store.lockoutLeft()} seconds.`;
      else msg.textContent = "Wrong PIN.";
      a.value = ""; a.focus();
    } catch (err) {
      msg.textContent = err.message || String(err);
    }
    btn.disabled = false;
  });
}

function afterUnlock() {
  if (!store.userName()) return lockScreen("name");
  return start();
}

// ------------------------------------------------------------------ auto lock
let idleTimer = null;
function resetIdle() {
  clearTimeout(idleTimer);
  if (!store.isUnlocked()) return;
  idleTimer = setTimeout(() => { doLock("Locked after a while without activity."); }, (CONFIG.autoLockMinutes || 15) * 60000);
}
["click", "keydown", "mousemove", "touchstart", "scroll"].forEach((ev) => window.addEventListener(ev, resetIdle, { passive: true }));
function doLock(msg = "") { store.lock(); lockScreen("enter", msg); }

// ------------------------------------------------------------------ shell and routing
let started = false;
function start() {
  if (!started) {
    started = true;
    window.addEventListener("hashchange", render);
  }
  resetIdle();
  render();
}

function parseHash() {
  const raw = location.hash.replace(/^#/, "") || "/";
  const [path, qs] = raw.split("?");
  const parts = path.split("/").filter(Boolean).map(decodeURIComponent);
  return { parts, query: new URLSearchParams(qs || "") };
}

function shell(activeHref, inner) {
  const s = store.getState();
  return `
  <header class="top">
    <a class="brand" href="#/"><img src="assets/logo.png" alt="AL OJAIMI Industrial Group"></a>
    <div class="titles"><div class="t-en">${h(CONFIG.appTitle)}</div><div class="t-ar" dir="rtl">${h(CONFIG.appTitleAr)}</div></div>
    <div class="who">
      <span title="Your name in the activity log">👤 ${h(store.userName())}</span>
      <button class="btn small" id="lockBtn" title="Lock now">🔒 Lock</button>
    </div>
  </header>
  <nav class="menu" aria-label="Main">
    ${NAV.map(([href, icon, en, ar]) => `<a href="${href}" class="${href === activeHref ? "on" : ""}">${icon} ${bi(en, ar)}</a>`).join("")}
  </nav>
  ${s.sample ? `<div class="sample-bar">These are made-up sample records to try the site. Clear them in Lists &amp; Settings before real use. · سجلات تجريبية</div>` : ""}
  <main id="page">${inner}</main>
  <footer class="foot">${h(CONFIG.org)} · ${h(CONFIG.orgAr)} · Records are saved encrypted in this browser only.</footer>`;
}

function render() {
  if (!store.isUnlocked()) return;
  const { parts, query } = parseHash();
  const top = parts[0] || "";
  const entry = NAV.find(([href]) => href === "#/" + top) || NAV[0];
  const view = entry[4];
  const state = store.getState();
  const ctx = { state, d: derive(state, todayISO()), parts, query, rerender: render, store };
  let out;
  try { out = view.render(ctx); } catch (err) { console.error(err); out = { html: `<div class="empty">Something went wrong on this page: ${h(err.message)}</div>` }; }
  app.innerHTML = shell(entry[0], out.html);
  app.querySelector("#lockBtn").addEventListener("click", () => doLock());
  const page = app.querySelector("#page");
  if (out.bind) out.bind(page, ctx);
  if (!query.get("keep")) window.scrollTo(0, 0);
}

// Re-render when records change from another tab? Each tab keeps its own copy; warn instead.
window.addEventListener("storage", (e) => {
  if (e.key === "d365acl.vault" && store.isUnlocked()) toast("Records were changed in another tab. Lock and open again to see them.", "warn");
});

// ------------------------------------------------------------------ boot
initCombos();
if (!window.crypto || !window.crypto.subtle) {
  app.innerHTML = `<div class="lock"><div class="lock-card"><h2>This page needs a secure link</h2>
  <p>Open it from its https:// address, in a recent browser.</p></div></div>`;
} else if (!store.sitePin()) {
  lockScreen("create");
} else {
  lockScreen("enter");
}
