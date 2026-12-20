import { GlobalRegistrator } from "@happy-dom/global-registrator";
GlobalRegistrator.register({ url: "https://example.test/site/", width: 1400, height: 900 });
// happy-dom reads <select>.value wrongly (picks the wrong option); emulate the browser rule.
{
  const picked = new WeakMap();
  Object.defineProperty(HTMLSelectElement.prototype, "value", { configurable: true,
    get() { const o = [...this.querySelectorAll("option")]; if (picked.has(this) && o.some((x) => x.getAttribute("value") === picked.get(this))) return picked.get(this);
      const s = o.filter((x) => x.hasAttribute("selected")); const c = s.length ? s[s.length - 1] : o[0]; return c ? (c.getAttribute("value") ?? c.textContent) : ""; },
    set(v) { picked.set(this, String(v)); } });
  Object.defineProperty(HTMLSelectElement.prototype, "options", { configurable: true, get() { return this.querySelectorAll("option"); } });
}

if (!globalThis.crypto?.subtle) { const { webcrypto } = await import("node:crypto"); Object.defineProperty(globalThis, "crypto", { value: webcrypto }); }
window.print = () => { globalThis.printed = (globalThis.printed || 0) + 1; };
URL.createObjectURL = () => "blob:x"; URL.revokeObjectURL = () => {};
const errors = [];
window.addEventListener("error", (e) => errors.push(e.message || String(e.error)));
process.on("unhandledRejection", (e) => { errors.push("unhandled: " + (e && e.stack || e)); });
document.body.innerHTML = '<div id="app"></div>';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const app = () => $("#app");
const assert = (c, m) => { if (!c) { console.log("FAIL:", m); process.exitCode = 1; } else console.log("ok -", m); };
async function until(fn, ms = 8000) { const t = Date.now(); while (Date.now() - t < ms) { if (fn()) return true; await sleep(30); } return false; }
function setVal(el, v) { el.value = v; el.dispatchEvent(new Event("change", { bubbles: true })); el.dispatchEvent(new Event("input", { bubbles: true })); }
function submit(form) { form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); }
async function go(hash) { location.hash = hash; window.dispatchEvent(new HashChangeEvent("hashchange")); await sleep(80); }
function noCrash(name) { assert(!app().textContent.includes("Something went wrong"), `${name} renders without error`); }

const store = await import("../js/store.js");
await import("../js/app.js");
assert(app().textContent.includes("Create a PIN"), "first visit asks to create a PIN");
let f = $("form"); f.elements.a.value = "246810"; f.elements.b.value = "246810"; submit(f);
assert(await until(() => app().textContent.includes("Your name")), "then asks for a name");
f = $("form"); f.elements.a.value = "Yazan"; submit(f);
assert(await until(() => app().textContent.includes("Work queue")), "dashboard shows after unlock");
assert(app().textContent.includes("sample records"), "sample bar shows");
assert(localStorage.getItem("d365acl.vault") && !localStorage.getItem("d365acl.vault").includes("Ahmed"), "records saved encrypted (no plain names in storage)");

for (const h of ["#/requests", "#/accounts", "#/grants", "#/reviews", "#/reports", "#/settings", "#/activity", "#/guide", "#/accounts/E1001", "#/requests/REQ-00010", "#/reviews/REV-00002", "#/?emp=E1001"]) {
  await go(h); noCrash(h);
}
await go("#/accounts"); assert($$("#accs tbody tr").length === 6, "6 sample accounts listed");
await go("#/grants"); assert($$("#grants tbody tr").length === 9, "9 granted roles listed");

await go("#/requests/new?type=Add%20Role&emp=E1003");
noCrash("new request form");
const role = $('[data-lk="role"]'); setVal(role, "Accounts payable clerk");
await sleep(50);
assert(app().textContent.includes("Clashes with Purchasing agent"), "live clash warning on the role line");
setVal($('[data-k="reason"]'), "Job change");
$('[data-act="save"]').click();
assert(await until(() => location.hash.startsWith("#/requests/REQ-00013")), "saved as REQ-00013");
await sleep(100);
[...$$('[data-act="decide"]')].find((b) => b.dataset.v === "Approved").click(); await sleep(50);
assert($('[data-k="decisionDate"]').value.length === 10, "decision date filled automatically");
$('[data-act="done"]').click(); await sleep(50);
assert($('[data-k="doneDate"]').value.length === 10, "done date filled automatically");
$('[data-act="save"]').click(); await sleep(300);
await go("#/grants");
assert($$("#grants tbody tr").length === 10, "completed request adds a role grant");

await go("#/requests/new?type=Remove%20Role&emp=E1001");
const opts = [...$('[data-lk="held"]').options].map((o) => o.textContent).filter(Boolean);
assert(opts.length === 5 && opts.slice(1).every((o) => !o.includes("Sales")), "Remove Role lists only the 4 roles E1001 holds: " + opts.join(" / "));

await go("#/requests/new?type=New%20Account");
setVal($('[data-k="empNo"]'), "E2001"); await sleep(50);
setVal($('[data-k="nameEn"]'), "Rami Al Khatib"); setVal($('[data-k="company"]'), "OIUC"); await sleep(50);
assert($("#autoEmail").textContent === "rami.khatib@ojaimi.sa", "email built automatically: " + $("#autoEmail").textContent);

for (const t of ["user", "accounts", "holders", "open", "due"]) { await go("#/reports?type=" + t); noCrash("report " + t); }
await go("#/reports?type=user&emp=E1001");
assert(app().textContent.includes("ROLE HISTORY") && $$(".signs > div").length === 2, "user access report has history and signature lines");
await go("#/reports?type=accounts");
const rows = $$("table.rep tbody tr");
assert(rows.length === 6 && rows.every((tr) => tr.querySelector(".badge[style*='background']")), "company colour on every report row");
$("#print").click(); assert(globalThis.printed === 1, "print button calls print");

await go("#/settings");
f = $("#pinForm"); f.elements.p1.value = "NewPin2027"; f.elements.p2.value = "NewPin2027"; submit(f);
assert(await until(() => $("#pinLines")), "PIN lines generated");
const lines = $("#pinLines").textContent;
assert(/pinSalt: "[A-Za-z0-9+/=]+",/.test(lines) && /pinCheck: "[A-Za-z0-9+/=]+",/.test(lines) && !lines.includes("NewPin2027"), "PIN lines hold no PIN");
const blob = await store.backupBlob();
assert(blob.format === "d365-access-control-encrypted" && !JSON.stringify(blob).includes("Ahmed"), "backup is encrypted");
const back = await store.readBackupFile(JSON.stringify(blob));
assert(back.requests.length === 13, "backup opens with the PIN");
let wrong = ""; try { await store.readBackupFile(JSON.stringify(blob), "000000"); } catch (e) { wrong = e.message; }
assert(wrong === "WRONG_PIN", "backup won't open with another PIN");

const other = JSON.parse(JSON.stringify(store.getState()));
other.requests.push({ ...other.requests[0], uid: "zzz", id: "REQ-00013", type: "Deactivate Account", empNo: "E1004", roles: [], updatedAt: "2099-01-01" });
const sum = await store.mergeFrom(other);
assert(sum.added === 1 && sum.renumbered === 1 && store.getState().requests.some((r) => r.uid === "zzz" && r.id === "REQ-00014"), "merge keeps both records and renumbers the clash");

$("#lockBtn").click(); await sleep(50);
assert(app().textContent.includes("Enter the PIN"), "lock shows the PIN screen");
f = $("form"); f.elements.a.value = "111111"; submit(f);
assert(await until(() => app().textContent.includes("Wrong PIN")), "wrong PIN rejected");
f = $("form"); f.elements.a.value = "246810"; submit(f);
assert(await until(() => !!document.querySelector("#lockBtn")), "right PIN opens again");
assert(store.getState().requests.length === 14, "records kept after lock");

const newLines = await store.makePinLines("Changed99");
localStorage.setItem("d365acl.localpin", JSON.stringify({ salt: newLines.pinSalt, check: newLines.pinCheck }));
store.lock();
assert(await store.unlock("Changed99") === "needs-old-pin", "new PIN asks for the old one once");
assert(await store.migrateWithOldPin("246810") === true && store.getState().requests.length === 14, "old PIN re-locks records with the new one");
store.lock();
assert(await store.unlock("Changed99") === "ok", "afterwards the new PIN opens directly");

await store.update((s) => { s.requests[0].nameEn = '<img src=x onerror="window.pwned=1">'; }, "test");
await go("#/requests"); await go("#/accounts");
assert(!document.querySelector("img[src='x']") && !window.pwned, "imported text can't inject HTML");

console.log("errors:", errors.length ? errors : "none");
process.exit(process.exitCode || 0);
