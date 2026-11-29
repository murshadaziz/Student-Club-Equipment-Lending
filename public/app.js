"use strict";

/* =========================================================
   Club Gear Room (Assignment 2)
   The browser never holds the data: it asks the PHP JSON API
   with fetch() + async/await and draws what comes back.
   All text is added with textContent, never innerHTML,
   so user-controlled values cannot inject HTML.
   ========================================================= */

/* ---------- 1. Helpers ---------- */
const $ = (id) => document.getElementById(id);

function el(tag, text, cls) {
  const n = document.createElement(tag);
  if (text !== undefined) n.textContent = text;
  if (cls) n.className = cls;
  return n;
}

function button(label, ariaLabel, onClick, cls) {
  const b = el("button", label, cls);
  b.type = "button";
  b.setAttribute("aria-label", ariaLabel);
  b.addEventListener("click", onClick);
  return b;
}

function say(id, text, ok) {
  const n = $(id);
  n.textContent = text;
  n.className = "msg " + (ok ? "ok" : "err");
}

const todayLocal = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

/* Shared UI state: only what the page needs between requests. */
const app = {
  user: null,
  csrf: document.querySelector('meta[name="csrf-token"]').content,
  allItems: [],
  reservations: [],
  editingId: null,
};

/* ---------- 2. Fetch wrapper ---------- */
class ApiError extends Error {
  constructor(status, code, message, fields = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

/**
 * One place that talks to the server. Sends the CSRF token on every non-GET request,
 * turns network failures and error responses into ApiError, and retries once
 * if the CSRF token was stale.
 */
async function api(path, { method = "GET", body, retried = false } = {}) {
  const headers = { Accept: "application/json" };
  const opts = { method, headers, credentials: "same-origin" };
  if (method !== "GET") headers["X-CSRF-Token"] = app.csrf;
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    opts.body = JSON.stringify(body);
  }

  let res;
  try {
    res = await fetch(path, opts);
  } catch {
    throw new ApiError(0, "network", "Cannot reach the server. Check your connection and try again.");
  }

  let data = null;
  try { data = await res.json(); } catch { /* body was not JSON */ }

  if (!res.ok) {
    if (res.status === 403 && data && data.code === "csrf" && !retried) {
      await loadSession();
      return api(path, { method, body, retried: true });
    }
    throw new ApiError(
      res.status,
      (data && data.code) || "error",
      (data && data.error) || `Request failed (${res.status}).`,
      (data && data.fields) || {}
    );
  }
  return data;
}

/* ---------- 3. Loading / empty / error states ---------- */
function setState(id, kind, text, retry) {
  const box = $(id);
  box.replaceChildren();
  if (kind === "none") {
    box.hidden = true;
    return;
  }
  box.hidden = false;
  box.className = "state " + kind;
  if (kind === "loading") box.append(el("span", undefined, "spinner"));
  box.append(el("span", text));
  if (kind === "error" && retry) {
    box.append(button("Try again", "Try loading again", retry));
  }
}

/* Field-level errors from the server (422 responses) */
const FIELD_IDS = {
  item_id: "r-item", start_date: "r-start", end_date: "r-end", purpose: "r-purpose",
  email: "l-email", password: "l-password",
  id: "ret-res", condition: "ret-cond",
};

function clearFieldErrors(form) {
  form.querySelectorAll(".field-error").forEach((p) => { p.textContent = ""; });
  form.querySelectorAll("[aria-invalid]").forEach((i) => i.removeAttribute("aria-invalid"));
}

function showFieldErrors(fields) {
  Object.entries(fields || {}).forEach(([name, message]) => {
    const input = $(FIELD_IDS[name] || "");
    if (!input) return;
    input.setAttribute("aria-invalid", "true");
    const p = $(input.id + "-err");
    if (p) p.textContent = message;
  });
}

/* ---------- 4. Session and role-based UI ---------- */
async function loadSession() {
  const data = await api("api/session.php");
  app.user = data.user;
  app.csrf = data.csrf;
  document.querySelector('meta[name="csrf-token"]').content = data.csrf;
}

function updateAuthUI() {
  const user = app.user;
  const role = user ? user.role : "guest";
  document.querySelectorAll("[data-auth]").forEach((node) => {
    const need = node.dataset.auth;
    node.hidden = !(
      (need === "guest" && !user) ||
      (need === "user" && user) ||
      (need === "manager" && role === "manager")
    );
  });
  $("user-label").hidden = !user;
  $("logout-btn").hidden = !user;
  if (user) $("user-label").textContent = `${user.name} (${user.role})`;
  $("requests-intro").textContent = role === "manager"
    ? "You are a manager: you see every reservation and can approve, reject and check items back in."
    : "These are your reservations. You can edit or cancel a request while it is still pending.";
}

async function onLogin(e) {
  e.preventDefault();
  const form = e.target;
  clearFieldErrors(form);
  if (!form.reportValidity()) return;
  const submit = form.querySelector("button[type=submit]");
  submit.disabled = true;
  say("login-msg", "Logging in…", true);
  try {
    const data = await api("api/login.php", {
      method: "POST",
      body: { email: $("l-email").value.trim(), password: $("l-password").value },
    });
    app.user = data.user;
    app.csrf = data.csrf;
    document.querySelector('meta[name="csrf-token"]').content = data.csrf;
    form.reset();
    say("login-msg", "", true);
    updateAuthUI();
    await loadPrivateData();
  } catch (err) {
    if (err.status === 422) showFieldErrors(err.fields);
    say("login-msg", err.message, false);
  } finally {
    submit.disabled = false;
  }
}

async function onLogout() {
  try {
    const data = await api("api/logout.php", { method: "POST" });
    app.csrf = data.csrf;
    document.querySelector('meta[name="csrf-token"]').content = data.csrf;
  } catch (err) {
    say("request-msg", err.message, false);
    return;
  }
  app.user = null;
  app.reservations = [];
  stopEditing();
  $("request-list").replaceChildren();
  updateAuthUI();
  await Promise.all([loadInventory(), loadItems()]);
}

/* ---------- 5. Inventory (public, filtered on the server) ---------- */
let inventorySeq = 0; // ignore out-of-order responses while someone types

async function loadInventory() {
  const seq = ++inventorySeq;
  const params = new URLSearchParams();
  const q = $("search").value.trim();
  if (q) params.set("q", q);
  if ($("f-condition").value) params.set("condition", $("f-condition").value);
  if ($("f-status").value) params.set("status", $("f-status").value);

  const list = $("inventory-list");
  list.setAttribute("aria-busy", "true");
  setState("inventory-state", "loading", "Loading equipment…");
  try {
    const data = await api("api/items.php?" + params.toString());
    if (seq !== inventorySeq) return;
    renderInventory(data);
  } catch (err) {
    if (seq !== inventorySeq) return;
    list.replaceChildren();
    $("inventory-count").textContent = "";
    setState("inventory-state", "error", err.message, loadInventory);
  } finally {
    if (seq === inventorySeq) list.removeAttribute("aria-busy");
  }
}

function renderInventory(data) {
  const list = $("inventory-list");
  list.replaceChildren();
  data.items.forEach((i) => {
    const li = el("li", undefined, "card cond-" + i.condition.replace(" ", "-").toLowerCase());
    li.append(
      el("h3", i.name),
      el("p", i.category, "muted"),
      el("p", "Condition: " + i.condition),
      el("p", i.status, "badge")
    );
    list.append(li);
  });
  $("inventory-count").textContent = `${data.shown} of ${data.total} items shown`;
  if (data.items.length === 0) {
    setState("inventory-state", "empty", 'No equipment matches these filters. Clear the search or pick "All".');
  } else {
    setState("inventory-state", "none");
  }
}

/* Unfiltered item list for the reserve form's dropdown */
async function loadItems() {
  try {
    const data = await api("api/items.php");
    app.allItems = data.items;
    fillItemSelect();
  } catch (err) {
    app.allItems = [];
    fillItemSelect();
  }
}

function fillItemSelect() {
  const sel = $("r-item");
  const keep = sel.value;
  sel.replaceChildren(new Option("Choose an item", ""));
  app.allItems
    .filter((i) => i.condition !== "Needs repair")
    .forEach((i) => sel.append(new Option(i.name, String(i.id))));
  if ([...sel.options].some((o) => o.value === keep)) sel.value = keep;
}

/* ---------- 6. Reservations (read, create, update, delete) ---------- */
async function loadReservations() {
  if (!app.user) return;
  const list = $("request-list");
  list.setAttribute("aria-busy", "true");
  setState("requests-state", "loading", "Loading reservations…");
  try {
    const data = await api("api/reservations.php");
    app.reservations = data.reservations;
    renderReservations();
    fillReturnSelect();
  } catch (err) {
    list.replaceChildren();
    setState("requests-state", "error", err.message, loadReservations);
    if (err.status === 401) { app.user = null; updateAuthUI(); }
  } finally {
    list.removeAttribute("aria-busy");
  }
}

function renderReservations() {
  const list = $("request-list");
  list.replaceChildren();
  const isManager = app.user && app.user.role === "manager";

  app.reservations.forEach((r) => {
    const li = el("li", undefined, "request" + (r.mine ? " mine" : ""));

    const info = el("div");
    info.append(
      el("strong", r.item_name),
      el("p", `${r.borrower_name} (${r.student_id}), ${r.start_date} to ${r.end_date}`),
      el("p", r.purpose, "muted")
    );

    const side = el("div", undefined, "actions");
    side.append(el("span", r.status, "badge st-" + r.status));
    if (r.status === "pending" && r.mine) {
      side.append(
        button("Edit", `Edit your reservation for ${r.item_name}`, () => startEditing(r)),
        button("Cancel request", `Cancel your reservation for ${r.item_name}`, () => onCancel(r), "ghost")
      );
    }
    if (r.status === "pending" && isManager) {
      side.append(
        button("Approve", `Approve ${r.item_name} for ${r.borrower_name}`, () => decide(r.id, "approved")),
        button("Reject", `Reject ${r.item_name} for ${r.borrower_name}`, () => decide(r.id, "rejected"), "ghost")
      );
    }
    li.append(info, side);
    list.append(li);
  });

  if (app.reservations.length === 0) {
    setState("requests-state", "empty", isManager
      ? "No reservations yet."
      : "You have no reservations yet. Use the form above to request equipment.");
  } else {
    setState("requests-state", "none");
  }
}

function startEditing(r) {
  app.editingId = r.id;
  fillItemSelect();
  $("r-item").value = String(r.item_id);
  $("r-start").value = r.start_date;
  $("r-end").value = r.end_date;
  $("r-purpose").value = r.purpose;
  $("reserve-submit").textContent = "Save changes";
  $("edit-banner").hidden = false;
  $("edit-cancel").hidden = false;
  say("reserve-msg", "", true);
  $("reserve").scrollIntoView({ behavior: "smooth", block: "start" });
  $("r-purpose").focus({ preventScroll: true });
}

function stopEditing() {
  app.editingId = null;
  $("reserve-form").reset();
  clearFieldErrors($("reserve-form"));
  $("reserve-submit").textContent = "Request reservation";
  $("edit-banner").hidden = true;
  $("edit-cancel").hidden = true;
}

async function onReserve(e) {
  e.preventDefault();
  const form = e.target;
  clearFieldErrors(form);
  if (!form.reportValidity()) return; // browser validation first; the server checks again

  const body = {
    item_id: Number($("r-item").value),
    start_date: $("r-start").value,
    end_date: $("r-end").value,
    purpose: $("r-purpose").value.trim(),
  };
  const editing = app.editingId !== null;
  const submit = $("reserve-submit");
  submit.disabled = true;
  say("reserve-msg", editing ? "Saving changes…" : "Sending request…", true);

  try {
    await api(
      editing ? `api/reservations.php?id=${app.editingId}` : "api/reservations.php",
      { method: editing ? "PUT" : "POST", body }
    );
    stopEditing();
    say("reserve-msg", editing ? "Changes saved." : "Request sent. A manager can approve it under Reservations.", true);
    await Promise.all([loadReservations(), loadInventory()]);
  } catch (err) {
    if (err.status === 422) showFieldErrors(err.fields);
    if (err.status === 401) { app.user = null; updateAuthUI(); }
    say("reserve-msg", err.message, false);
  } finally {
    submit.disabled = false;
  }
}

async function onCancel(r) {
  if (!confirm(`Cancel your reservation for ${r.item_name}?`)) return;
  try {
    await api(`api/reservations.php?id=${r.id}`, { method: "DELETE" });
    if (app.editingId === r.id) stopEditing();
    say("request-msg", "Reservation cancelled.", true);
    await Promise.all([loadReservations(), loadInventory()]);
  } catch (err) {
    say("request-msg", err.message, false);
    await loadReservations();
  }
}

async function decide(id, decision) {
  try {
    await api("api/decide.php", { method: "POST", body: { id, decision } });
    say("request-msg", `Request ${decision}.`, true);
    await Promise.all([loadReservations(), loadInventory()]);
  } catch (err) {
    say("request-msg", err.message, false);
    await loadReservations();
  }
}

/* ---------- 7. Return (managers) ---------- */
function fillReturnSelect() {
  const ret = $("ret-res");
  const approved = app.reservations.filter((r) => r.status === "approved");
  ret.replaceChildren(new Option(approved.length ? "Choose a booking" : "No approved bookings to return", ""));
  approved.forEach((r) => {
    ret.append(new Option(`${r.item_name} - ${r.borrower_name} (${r.start_date} to ${r.end_date})`, String(r.id)));
  });
}

async function onReturn(e) {
  e.preventDefault();
  const form = e.target;
  clearFieldErrors(form);
  if (!form.reportValidity()) return;

  const checklist = [...form.querySelectorAll("input[name=check]")].map((c) => c.checked);
  const submit = form.querySelector("button[type=submit]");
  submit.disabled = true;
  say("return-msg", "Checking item in…", true);
  try {
    await api("api/return.php", {
      method: "POST",
      body: { id: Number($("ret-res").value), condition: $("ret-cond").value, checklist },
    });
    const cond = $("ret-cond").value;
    form.reset();
    say("return-msg", `Checked in. Condition set to ${cond}.`, true);
    await Promise.all([loadReservations(), loadInventory(), loadItems()]);
  } catch (err) {
    if (err.status === 422) showFieldErrors(err.fields);
    say("return-msg", err.message, false);
  } finally {
    submit.disabled = false;
  }
}

/* ---------- 8. Theme preference (the only thing kept in browser storage) ---------- */
function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const dark = theme === "dark";
  $("theme-toggle").setAttribute("aria-pressed", String(dark));
  $("theme-toggle").textContent = dark ? "Light mode" : "Dark mode";
}

function toggleTheme() {
  const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  applyTheme(next);
  try { localStorage.setItem("clubGear.theme", next); } catch { /* storage blocked: ignore */ }
}

/* ---------- 9. Start up ---------- */
async function loadPrivateData() {
  await Promise.all([loadReservations(), loadItems()]);
}

function debounce(fn, ms) {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}

async function init() {
  applyTheme(document.documentElement.dataset.theme === "dark" ? "dark" : "light");

  $("r-start").min = todayLocal();
  $("r-end").min = todayLocal();
  $("r-start").addEventListener("change", () => {
    $("r-end").min = $("r-start").value || todayLocal();
  });

  $("filter-form").addEventListener("input", debounce(loadInventory, 250));
  $("filter-form").addEventListener("submit", (e) => e.preventDefault());
  $("login-form").addEventListener("submit", onLogin);
  $("logout-btn").addEventListener("click", onLogout);
  $("reserve-form").addEventListener("submit", onReserve);
  $("edit-cancel").addEventListener("click", () => { stopEditing(); say("reserve-msg", "", true); });
  $("return-form").addEventListener("submit", onReturn);
  $("theme-toggle").addEventListener("click", toggleTheme);

  try {
    await loadSession();
  } catch (err) {
    setState("inventory-state", "error", err.message, () => location.reload());
    return;
  }
  updateAuthUI();
  loadInventory();
  if (app.user) loadPrivateData(); else loadItems();
}

init();
