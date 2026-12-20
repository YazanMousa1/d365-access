// Small helpers for building the screens. Every value shown passes through h() so that
// text from an imported file can never run as code.
import { COLOURS, REQUEST_TYPES, REQUEST_STATUSES, ACCOUNT_STATUSES, GRANT_STATUSES, REVIEW_DECISIONS,
  REVIEW_STATUSES, DECISIONS } from "./defaults.js";
import { fmtDate, worstFlag } from "./logic.js";

export function h(v) {
  return String(v ?? "").replace(/[&<>"'`]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;", "`": "&#96;" }[c]));
}
export const d = fmtDate;

export function bi(en, ar) {
  return `<span class="en">${h(en)}</span>${ar ? `<span class="ar" dir="rtl" lang="ar">${h(ar)}</span>` : ""}`;
}

// Colour of a value: from the lists the user can edit, then the fixed word lists.
export function colourOf(value, state) {
  if (!value) return null;
  const L = state.lists;
  const pools = [REQUEST_TYPES, REQUEST_STATUSES, ACCOUNT_STATUSES, GRANT_STATUSES, REVIEW_DECISIONS, REVIEW_STATUSES, DECISIONS,
    L.risks, L.licenses, L.reasons, L.departments];
  const comp = L.companies.find((c) => c.code === value);
  if (comp) return comp.colour;
  for (const p of pools) {
    const hit = p.find((x) => x.name === value);
    if (hit && hit.colour && hit.colour !== "None") return hit.colour;
  }
  return null;
}
export function badge(value, state, extra = "") {
  if (!value) return "";
  const c = colourOf(value, state);
  const pair = c && COLOURS[c];
  const style = pair ? ` style="background:${pair[0]};color:${pair[1]}"` : "";
  return `<span class="badge ${extra}"${style}>${h(value)}</span>`;
}

const FLAG_ICON = { error: "🔴", warn: "🟡", stale: "⏰", todo: "👉", ok: "🟢" };
export function flagDot(flags) {
  const w = worstFlag(flags);
  const title = (flags || []).map((f) => f.msg).join(" · ") || "No problems";
  return `<span class="flag flag-${w}" title="${h(title)}">${FLAG_ICON[w]}</span>`;
}
export function flagList(flags) {
  if (!flags || !flags.length) return `<div class="checks ok">✅ ${bi("No problems found", "لا توجد ملاحظات")}</div>`;
  return `<ul class="checks">${flags.map((f) => `<li class="lv-${f.level}">${FLAG_ICON[f.level]} ${h(f.msg)}</li>`).join("")}</ul>`;
}

export function options(list, selected, { blank = true, blankLabel = "" } = {}) {
  const items = list.map((x) => (typeof x === "string" ? { value: x, label: x } : x));
  const has = items.some((x) => x.value === selected);
  return (blank ? `<option value="">${h(blankLabel)}</option>` : "") +
    (!has && selected ? `<option value="${h(selected)}" selected>${h(selected)}</option>` : "") +
    items.map((x) => `<option value="${h(x.value)}"${x.value === selected ? " selected" : ""}>${h(x.label)}</option>`).join("");
}

export function field(label, ar, inner, { hint = "", cls = "" } = {}) {
  return `<label class="field ${cls}"><span class="lbl">${bi(label, ar)}</span>${inner}${hint ? `<small class="hint">${h(hint)}</small>` : ""}</label>`;
}

export function kpi(value, en, ar, tone = "", href = "") {
  const inner = `<div class="kpi-v">${h(value)}</div><div class="kpi-l">${bi(en, ar)}</div>`;
  return href ? `<a class="kpi ${tone}" href="${h(href)}">${inner}</a>` : `<div class="kpi ${tone}">${inner}</div>`;
}

// A table with search and column sorting. cols: [{key, en, ar, get(row) -> sortable value, html(row) -> cell}]
export function tableHTML(id, cols, rows, { empty = "Nothing here yet", rowHref } = {}) {
  if (!rows.length) return `<div class="empty">${h(empty)}</div>`;
  const head = cols.map((c, i) => `<th data-sort="${i}" class="${c.cls || ""}">${bi(c.en, c.ar)}</th>`).join("");
  const body = rows.map((r) => {
    const href = rowHref ? rowHref(r) : "";
    return `<tr${href ? ` data-href="${h(href)}" class="link"` : ""}>${cols.map((c) =>
      `<td class="${c.cls || ""}" data-v="${h(c.get ? c.get(r) : r[c.key] ?? "")}">${c.html ? c.html(r) : h(r[c.key] ?? "")}</td>`).join("")}</tr>`;
  }).join("");
  return `<div class="table-wrap"><table class="grid" id="${h(id)}"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
}

export function bindTable(root) {
  root.querySelectorAll("table.grid").forEach((t) => {
    t.querySelectorAll("th[data-sort]").forEach((th) => th.addEventListener("click", () => {
      const i = Number(th.dataset.sort);
      const asc = th.dataset.dir !== "asc";
      t.querySelectorAll("th").forEach((x) => delete x.dataset.dir);
      th.dataset.dir = asc ? "asc" : "desc";
      const rows = [...t.tBodies[0].rows];
      rows.sort((a, b) => {
        const x = a.cells[i].dataset.v, y = b.cells[i].dataset.v;
        const nx = Number(x), ny = Number(y);
        const cmp = x !== "" && y !== "" && !isNaN(nx) && !isNaN(ny) ? nx - ny : x.localeCompare(y);
        return asc ? cmp : -cmp;
      });
      rows.forEach((r) => t.tBodies[0].appendChild(r));
    }));
    t.querySelectorAll("tr[data-href]").forEach((tr) => tr.addEventListener("click", (e) => {
      if (e.target.closest("a,button,input,select")) return;
      location.hash = tr.dataset.href;
    }));
  });
}

export function bindSearch(input, root) {
  input.addEventListener("input", () => {
    const q = input.value.trim().toLowerCase();
    root.querySelectorAll("table.grid tbody tr").forEach((tr) => {
      tr.hidden = q && !tr.textContent.toLowerCase().includes(q);
    });
  });
}

export function toast(msg, tone = "") {
  const el = document.createElement("div");
  el.className = "toast " + tone;
  el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => el.classList.add("show"), 10);
  setTimeout(() => { el.classList.remove("show"); setTimeout(() => el.remove(), 300); }, 3500);
}

export function confirmBox(message, okLabel = "Yes", danger = false) {
  return new Promise((resolve) => {
    const wrap = document.createElement("div");
    wrap.className = "modal-back";
    wrap.innerHTML = `<div class="modal" role="dialog" aria-modal="true"><p>${h(message)}</p>
      <div class="actions"><button class="btn" data-x="no">Cancel</button>
      <button class="btn ${danger ? "danger" : "primary"}" data-x="yes">${h(okLabel)}</button></div></div>`;
    document.body.appendChild(wrap);
    wrap.addEventListener("click", (e) => {
      const x = e.target.dataset.x;
      if (x) { wrap.remove(); resolve(x === "yes"); }
    });
    wrap.querySelector('[data-x="yes"]').focus();
  });
}

export function askText(message, { password = false, placeholder = "" } = {}) {
  return new Promise((resolve) => {
    const wrap = document.createElement("div");
    wrap.className = "modal-back";
    wrap.innerHTML = `<form class="modal"><p>${h(message)}</p>
      <input class="input" ${password ? 'type="password" inputmode="numeric" autocomplete="off"' : 'type="text"'} placeholder="${h(placeholder)}">
      <div class="actions"><button type="button" class="btn" data-x="no">Cancel</button><button class="btn primary">OK</button></div></form>`;
    document.body.appendChild(wrap);
    const input = wrap.querySelector("input");
    input.focus();
    wrap.querySelector('[data-x="no"]').addEventListener("click", () => { wrap.remove(); resolve(null); });
    wrap.querySelector("form").addEventListener("submit", (e) => { e.preventDefault(); wrap.remove(); resolve(input.value); });
  });
}

export function download(filename, text, type = "application/json") {
  const blob = new Blob([text], { type });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}

// CSV that Excel opens with Arabic intact (UTF-8 with BOM). Cells starting with = + - @ are
// prefixed with ' so Excel doesn't run them as formulas.
export function toCSV(cols, rows) {
  const cell = (v) => {
    let s = String(v ?? "");
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [cols.map((c) => cell(c.en)).join(",")];
  for (const r of rows) lines.push(cols.map((c) => cell(c.csv ? c.csv(r) : c.get ? c.get(r) : r[c.key])).join(","));
  return "\uFEFF" + lines.join("\r\n");
}

export function pageHead(icon, en, ar, actions = "") {
  return `<div class="page-head"><h1>${h(icon)} ${bi(en, ar)}</h1><div class="page-actions">${actions}</div></div>`;
}
