import { h, bi, field, options, toast, confirmBox, askText, download, pageHead } from "../ui.js";
import { COLOURS, emptyState } from "../defaults.js";
import { todayISO } from "../logic.js";
import { CONFIG } from "../config.js";
import { verifyPin } from "../crypto.js";

const COLOUR_NAMES = Object.keys(COLOURS);
const LISTS = [
  { key: "companies", en: "Companies", ar: "الشركات", fields: [["code", "Code"], ["brand", "Brand"], ["domain", "Email domain"], ["colour", "Colour", "colour"]],
    note: "The code is what requests store. Changing a code doesn't change old requests." },
  { key: "departments", en: "Departments", ar: "الأقسام", fields: [["name", "Department"], ["ar", "Arabic", "ar"], ["colour", "Colour", "colour"]] },
  { key: "licenses", en: "F&O license types", ar: "أنواع الرخص", fields: [["name", "License"], ["ar", "Arabic", "ar"], ["colour", "Colour", "colour"]] },
  { key: "reasons", en: "Request reasons", ar: "أسباب الطلب", fields: [["name", "Reason"], ["ar", "Arabic", "ar"], ["colour", "Colour", "colour"]] },
  { key: "risks", en: "Risk levels and review cycle", ar: "مستويات الخطورة", fixed: true,
    fields: [["name", "Risk", "fixed"], ["ar", "Arabic", "ar"], ["days", "Review every (days)", "number"], ["colour", "Colour", "colour"]] },
  { key: "roles", en: "D365 F&O security roles", ar: "أدوار الأمان", fields: [["name", "Role"], ["risk", "Risk", "risk"]],
    note: "Example catalog of standard F&O role names. Add your custom roles with their risk level." },
  { key: "clashes", en: "Role clashes (segregation of duties)", ar: "تعارض الصلاحيات", fields: [["a", "Role A", "role"], ["b", "Role B", "role"], ["why", "Why they clash"]],
    note: "One person should not hold Role A and Role B together. Requests that would break a rule show a warning." },
  { key: "jobTitles", en: "Job titles", ar: "المسميات الوظيفية", fields: [["name", "Job title"]] },
  { key: "people", en: "Approvers and team", ar: "المعتمدون والفريق", fields: [["name", "Name"]], note: "Replace with real names. Offered in every person field." },
];

export function render(ctx) {
  const { state, store } = ctx;
  const sp = store.sitePin();
  const s = state.settings;
  const html = `
  ${pageHead("📋", "Lists & Settings", "القوائم والإعدادات")}

  <section class="card">
    <h2>🔑 ${bi("PIN", "رمز الدخول")}</h2>
    ${sp && sp.fromConfig
    ? `<p>The site PIN comes from <code>js/config.js</code>, so everyone who opens the link uses the same PIN.</p>`
    : `<p class="lv-warn">This browser uses its own PIN, because <code>js/config.js</code> has no PIN yet. People who open the published link would each create their own PIN until you add one there.</p>`}
    <form id="pinForm" class="grid3" autocomplete="off">
      ${field("New PIN", "الرمز الجديد", `<input class="input" type="password" name="p1" minlength="6" required autocomplete="new-password">`)}
      ${field("Type it again", "أعد كتابته", `<input class="input" type="password" name="p2" minlength="6" required autocomplete="new-password">`)}
      <div class="field"><span class="lbl">&nbsp;</span><button class="btn primary">Make PIN lines</button></div>
    </form>
    <div id="pinOut"></div>
    <p class="muted small">Use at least 6 characters. Anyone can download the website's code from GitHub and try PINs on their own computer, so a longer PIN with letters and numbers is much harder to guess.</p>
  </section>

  <section class="card">
    <h2>💾 ${bi("Records", "السجلات")}</h2>
    <p>Records are saved <b>encrypted in this browser only</b>. Another computer or browser doesn't see them until you send it a backup file.</p>
    <div class="actions">
      <button class="btn primary" id="backup">⬇️ Download backup</button>
      <label class="btn">⬆️ Open a backup file<input type="file" id="importFile" accept=".d365,.json" hidden></label>
      ${CONFIG.sharedDataFile ? `<button class="btn" id="getShared">🔄 Get the latest shared records</button>` : ""}
      ${state.sample ? `<button class="btn danger" id="clearSample">🧹 Clear the sample records and start</button>` : ""}
    </div>
    <p class="muted small">A backup opens only with the PIN it was made with. Opening one lets you either replace everything here, or merge it: records from both are kept, and where the same record was changed in both, the newer change wins.</p>
  </section>

  <section class="card">
    <h2>⚙️ ${bi("Defaults", "الإعدادات الافتراضية")}</h2>
    <form id="setForm" class="grid3">
      ${field("Final approver (ERP Manager)", "المعتمد النهائي", `<input class="input" name="finalApprover" list="dlP" value="${h(s.finalApprover)}">`)}
      ${field("F&O administrator (does the change)", "منفّذ التغيير في F&O", `<input class="input" name="admin" list="dlP" value="${h(s.admin)}">`)}
      ${field("Request open too long after (days)", "تنبيه للطلب المفتوح بعد (أيام)", `<input class="input" type="number" min="1" name="staleDays" value="${h(s.staleDays)}">`)}
      ${field("Go-live date", "تاريخ التشغيل", `<input class="input" type="date" name="goLive" value="${h(s.goLive)}">`)}
      <div class="field"><span class="lbl">&nbsp;</span><button class="btn primary">Save defaults</button></div>
    </form>
    <datalist id="dlP">${state.lists.people.map((p) => `<option value="${h(p.name)}"></option>`).join("")}</datalist>
  </section>

  ${LISTS.map((L) => listEditor(L, state)).join("")}

  <section class="card">
    <h2>🧑 ${bi("This browser", "هذا المتصفح")}</h2>
    <div class="actions">
      <button class="btn" id="rename">Change my name (now: ${h(store.userName())})</button>
      <button class="btn danger" id="wipe">Remove everything from this browser</button>
    </div>
    <p class="muted small">Removing deletes this browser's records and PIN. Download a backup first if you need the records.</p>
  </section>`;

  return { html, bind(root) {
    root.querySelector("#pinForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const f = e.target;
      if (f.elements.p1.value !== f.elements.p2.value) { toast("The two PINs don't match.", "bad"); return; }
      const lines = await store.makePinLines(f.elements.p1.value);
      const usingConfig = sp && sp.fromConfig;
      root.querySelector("#pinOut").innerHTML = `
        <p><b>Paste these two lines into <code>js/config.js</code></b>, replacing the <code>pinSalt</code> and <code>pinCheck</code> lines there, then commit and push:</p>
        <pre class="code" id="pinLines">  pinSalt: "${h(lines.pinSalt)}",\n  pinCheck: "${h(lines.pinCheck)}",</pre>
        <div class="actions"><button class="btn" id="copyLines">📋 Copy</button>
        ${usingConfig ? "" : `<button class="btn primary" id="useHere">Also use this PIN on this browser now</button>`}</div>
        <p class="muted small">${usingConfig
    ? "Once the new config.js is live, each browser asks for the old PIN once to re-lock its records with the new one."
    : "These lines hold no PIN, only a check value, so they're safe to publish."}</p>`;
      f.reset();
      root.querySelector("#copyLines").addEventListener("click", () => {
        navigator.clipboard.writeText(root.querySelector("#pinLines").textContent).then(() => toast("Copied."), () => toast("Select the lines and copy them.", "warn"));
      });
      const useHere = root.querySelector("#useHere");
      if (useHere) useHere.addEventListener("click", async () => {
        const p = await askText("Type the new PIN once more to use it on this browser.", { password: true });
        if (p == null) return;
        const ok = await verifyPin(p, lines.pinSalt, lines.pinCheck);
        if (!ok) { toast("That isn't the PIN you just made.", "bad"); return; }
        await store.reencryptWithPin(p);
        toast("This browser now uses the new PIN.", "good");
      });
    });

    root.querySelector("#backup").addEventListener("click", async () => {
      const blob = await store.backupBlob();
      download(`d365-access-backup-${todayISO()}.d365`, JSON.stringify(blob));
      await store.save("Downloaded a backup");
    });

    root.querySelector("#importFile").addEventListener("change", async (e) => {
      const file = e.target.files[0];
      e.target.value = "";
      if (!file) return;
      const text = await file.text();
      let other;
      try { other = await store.readBackupFile(text); } catch (err) {
        if (err.message !== "WRONG_PIN") { toast(err.message, "bad"); return; }
        const p = await askText("This backup was made with a different PIN. Type that PIN to open it.", { password: true });
        if (p == null) return;
        try { other = await store.readBackupFile(text, p); } catch { toast("That PIN doesn't open this backup.", "bad"); return; }
      }
      const msg = `The backup has ${other.requests.length} request(s) and ${other.reviews.length} review(s).`;
      const replace = await confirmBox(`${msg} Replace everything in this browser with it? Choose Cancel to merge it instead.`, "Replace everything", true);
      if (replace) {
        await store.replaceAll(other, `Replaced all records from ${file.name}`);
        toast("Records replaced from the backup.", "good");
      } else {
        if (!(await confirmBox(`${msg} Merge it with the records in this browser?`, "Merge"))) return;
        const sum = await store.mergeFrom(other, `Merged records from ${file.name}`);
        toast(`Merged: ${sum.added} added, ${sum.updated} updated, ${sum.renumbered} renumbered.`, "good");
      }
      ctx.rerender();
    });

    const getShared = root.querySelector("#getShared");
    if (getShared) getShared.addEventListener("click", async () => {
      try {
        const sum = await store.fetchShared();
        toast(`Shared records merged: ${sum.added} added, ${sum.updated} updated.`, "good");
        ctx.rerender();
      } catch (err) { toast(err.message, "bad"); }
    });

    const clear = root.querySelector("#clearSample");
    if (clear) clear.addEventListener("click", async () => {
      if (!(await confirmBox("Delete the sample requests and reviews and start with an empty register? Your lists and settings stay.", "Clear and start", true))) return;
      await store.update((st) => {
        const fresh = emptyState();
        st.requests = []; st.reviews = []; st.counters = fresh.counters; st.sample = false;
      }, "Cleared the sample records");
      toast("Sample records cleared. You can start entering real requests.", "good");
      ctx.rerender();
    });

    root.querySelector("#setForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const f = e.target;
      await store.update((st) => {
        st.settings.finalApprover = f.elements.finalApprover.value.trim();
        st.settings.admin = f.elements.admin.value.trim();
        st.settings.staleDays = Math.max(1, Number(f.elements.staleDays.value) || 7);
        st.settings.goLive = f.elements.goLive.value;
      }, "Changed the default settings");
      toast("Defaults saved.", "good");
    });

    root.querySelectorAll("form[data-list]").forEach((form) => bindListEditor(form, ctx));

    root.querySelector("#rename").addEventListener("click", async () => {
      const n = await askText("Your name, as it should appear in the activity log:");
      if (n && n.trim()) { store.setUserName(n); ctx.rerender(); }
    });
    root.querySelector("#wipe").addEventListener("click", async () => {
      if (!(await confirmBox("Remove all records and the PIN from this browser? This can't be undone.", "Remove everything", true))) return;
      store.wipeBrowser();
      location.hash = "";
      location.reload();
    });
  } };
}

function cellInput(type, value, state) {
  if (type === "colour") return `<select class="input" data-c>${options(COLOUR_NAMES, value || "None", { blank: false })}</select>`;
  if (type === "risk") return `<select class="input" data-c>${options(state.lists.risks.map((r) => r.name), value || "Normal", { blank: false })}</select>`;
  if (type === "role") return `<input class="input" data-c list="dlRolesS" value="${h(value)}">`;
  if (type === "number") return `<input class="input" data-c type="number" min="1" value="${h(value)}">`;
  if (type === "fixed") return `<input class="input" data-c value="${h(value)}" readonly>`;
  if (type === "ar") return `<input class="input" data-c dir="rtl" value="${h(value)}">`;
  return `<input class="input" data-c value="${h(value)}">`;
}

function listEditor(L, state) {
  const rows = state.lists[L.key] || [];
  const rowHTML = (r) => `<tr>${L.fields.map(([k, , type]) => `<td>${cellInput(type, r[k], state)}</td>`).join("")}
    ${L.fixed ? "" : `<td><button type="button" class="btn small" data-del title="Remove">✖</button></td>`}</tr>`;
  return `
  <section class="card">
    <details>
      <summary><h2 class="inline">${bi(L.en, L.ar)} <small class="muted">(${rows.length})</small></h2></summary>
      ${L.note ? `<p class="muted small">${h(L.note)}</p>` : ""}
      <form data-list="${L.key}">
        <table class="lines"><thead><tr>${L.fields.map(([, label]) => `<th>${h(label)}</th>`).join("")}${L.fixed ? "" : "<th></th>"}</tr></thead>
        <tbody>${rows.map(rowHTML).join("")}</tbody></table>
        <template>${rowHTML({})}</template>
        <div class="actions">${L.fixed ? "" : `<button type="button" class="btn" data-add>➕ Add a row</button>`}<button class="btn primary">Save ${h(L.en.toLowerCase())}</button></div>
      </form>
      ${L.fields.some((f) => f[2] === "role") ? `<datalist id="dlRolesS">${state.lists.roles.map((r) => `<option value="${h(r.name)}"></option>`).join("")}</datalist>` : ""}
    </details>
  </section>`;
}

function bindListEditor(form, ctx) {
  const L = LISTS.find((x) => x.key === form.dataset.list);
  const tbody = form.querySelector("tbody");
  form.addEventListener("click", (e) => {
    if (e.target.closest("[data-del]")) e.target.closest("tr").remove();
    if (e.target.closest("[data-add]")) {
      tbody.insertAdjacentHTML("beforeend", form.querySelector("template").innerHTML);
      tbody.lastElementChild.querySelector("input,select").focus();
    }
  });
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const rows = [...tbody.rows].map((tr) => {
      const vals = [...tr.querySelectorAll("[data-c]")].map((x) => x.value.trim());
      const o = {};
      L.fields.forEach(([k, , type], i) => { o[k] = type === "number" ? Number(vals[i]) || 0 : vals[i]; });
      return o;
    }).filter((o) => o[L.fields[0][0]]);
    const firstKey = L.fields[0][0];
    const dup = rows.map((r) => r[firstKey].toLowerCase()).find((v, i, a) => a.indexOf(v) !== i);
    if (dup && L.key !== "clashes") { toast(`"${dup}" is listed twice.`, "bad"); return; }
    await ctx.store.update((st) => { st.lists[L.key] = rows; }, `Changed the list: ${L.en}`, "", `${rows.length} row(s)`);
    toast(`${L.en} saved.`, "good");
    ctx.rerender();
  });
}
