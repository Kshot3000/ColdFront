/* Formatting and small shared pieces of markup. */
import { store } from "./data.js";

export const $ = (s, root = document) => root.querySelector(s);
const MAP = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => MAP[c]);
export const link = (u) => (/^https:\/\//i.test(u || "") ? esc(u) : "#");
/* Replace a block's content only when it changed, so focus and scroll stay put. */
export function put(target, html) {
  const el = typeof target === "string" ? $(target) : target;
  if (el && el.__html !== html) { el.__html = html; el.innerHTML = html; }
  return el;
}

const CT = "America/Chicago";
const f = (o, tz = CT) => new Intl.DateTimeFormat("en-US", { timeZone: tz, ...o });
const DAY = f({ weekday: "long", month: "long", day: "numeric" });
const SHORT = f({ weekday: "short", month: "short", day: "numeric" });
const TIME = f({ hour: "numeric", minute: "2-digit" });
/* Games without a set time carry midnight Eastern as a stand-in. Read in
   Chicago time that lands on the day before, so those dates use Eastern. */
const ET = "America/New_York";
export const day = (g) => (g.timeSet ? DAY : f({ weekday: "long", month: "long", day: "numeric" }, ET)).format(new Date(g.date));
export const shortDay = (g) => (g.timeSet ? SHORT : f({ weekday: "short", month: "short", day: "numeric" }, ET)).format(new Date(g.date));
export const time = (g) => (g.timeSet ? `${TIME.format(new Date(g.date))} CT` : "Time to be announced");
export const weekday = (g) => f({ weekday: "long" }, g.timeSet ? CT : ET).format(new Date(g.date));
export const dateOnly = (iso) => SHORT.format(new Date(iso));

export function ago(iso, now = Date.now()) {
  const m = Math.round((now - Date.parse(iso)) / 6e4);
  if (!Number.isFinite(m)) return "";
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  if (m < 24 * 60) return `${Math.round(m / 60)} hr ago`;
  if (m < 7 * 24 * 60) { const d = Math.round(m / 1440); return d === 1 ? "yesterday" : `${d} days ago`; }
  return dateOnly(iso);
}
export function until(iso, now = Date.now()) {
  const m = Math.floor((Date.parse(iso) - now) / 6e4);
  if (m <= 0) return null;
  const d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), p = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
  return d ? `${p(d, "day")}, ${p(h, "hour")}` : h ? `${p(h, "hour")}, ${p(m % 60, "minute")}` : p(m, "minute");
}

/* "Knee - MCL" reads better as "knee MCL". */
export const part = (s) => String(s || "").split(/[\s-]+/).map((w) => (/^[A-Z]{2,4}$/.test(w) ? w : w.toLowerCase())).join(" ");
export const vs = (g) => `${g.isHome || g.neutral ? "vs" : "at"} ${g.them.nick}`;
export const score = (g) => `${g.us.score}–${g.them.score}`;
export const signed = (n) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "0");
export const n = (x) => (x == null ? "–" : Number(x).toLocaleString("en-US"));
export const gameUrl = (g) => `game.html#${g.id}`;
export const weekName = (g) => g.type === 3 ? (g.weekName || g.note || "Playoffs") : `Week ${g.week}`;
export const lineText = (g) => {
  if (g.odds?.spread == null) return null;
  const s = g.isHome ? g.odds.spread : -g.odds.spread;
  return s === 0 ? "Pick ’em" : s < 0 ? `Bears favored by ${-s}` : `Bears getting ${s}`;
};
export const statusText = (g) => (g.called ? g.called : g.state === "post" ? (g.status || "Final") : g.state === "in" ? g.status : time(g));

export const unavailable = (what, url, where) =>
  `<p class="quiet">${esc(what)} isn’t available right now.${url ? ` <a href="${link(url)}" target="_blank" rel="noopener">See it at ${esc(where)}</a>.` : ""}</p>`;

/* Calendar file for one game (RFC 5545: lines fold at 75 octets). */
export function calendar(g) {
  const stamp = (t) => new Date(t).toISOString().replace(/[-:]|\.\d+/g, "");
  const t = Date.parse(g.date), esc5 = (s) => String(s).replace(/([\\;,])/g, "\\$1");
  const fold = (l) => {
    const enc = new TextEncoder(); let out = "", size = 0;
    for (const ch of l) { const b = enc.encode(ch).length; if (size + b > 74) { out += "\r\n "; size = 1; } out += ch; size += b; }
    return out;
  };
  const when = g.timeSet ? [`DTSTART:${stamp(t)}`, `DTEND:${stamp(t + 3.25 * 36e5)}`]
    : [`DTSTART;VALUE=DATE:${ymd(t)}`];
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//The Cold Front//Bears//EN", "BEGIN:VEVENT", `UID:${g.id}@coldfronthq.com`, `DTSTAMP:${stamp(Date.now())}`, ...when,
    `SUMMARY:${esc5(`Bears ${vs(g)}`)}`, `LOCATION:${esc5([g.venue, g.city].filter(Boolean).join(", "))}`, `DESCRIPTION:${esc5(`${g.tv ? `TV: ${g.tv}. ` : ""}https://coldfronthq.com/${gameUrl(g)}`)}`,
    "END:VEVENT", "END:VCALENDAR"].map(fold).join("\r\n") + "\r\n";
}
const ymd = (t) => { const p = Object.fromEntries(f({ year: "numeric", month: "2-digit", day: "2-digit" }, ET).formatToParts(new Date(t)).map((x) => [x.type, x.value])); return p.year + p.month + p.day; };

export function toast(msg) {
  let t = $("#toast");
  if (!t) { t = document.createElement("div"); t.id = "toast"; t.setAttribute("role", "status"); document.body.append(t); }
  t.textContent = msg; t.classList.add("on");
  clearTimeout(t.__t); t.__t = setTimeout(() => t.classList.remove("on"), 2600);
}
export async function copy(text, msg) {
  try { await navigator.clipboard.writeText(text); toast(msg); } catch { toast("Copy didn’t work. Press and hold the text instead."); }
}

/* Score prediction. Saved on this device under the key the old site used. */
export const pickOf = (id) => store.json(`cf.pick.${id}`);
