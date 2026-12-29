/* Two sources for every feed:
   1. saved: data/*.json on this site, refreshed every few hours. Always answers.
   2. live:  ESPN, straight from the visitor's browser, when it is reachable.
   Pages paint the saved copy at once, then repaint if live data differs. */
import * as N from "./normalize.js";

const HOSTS = ["https://site.web.api.espn.com", "https://site.api.espn.com"];
const NFL = "/apis/site/v2/sports/football/nfl";
const saved = new Map();

export function load(name) {
  if (!saved.has(name))
    saved.set(name, fetch(`data/${name}.json`, { cache: "no-cache" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(r.status))))
      .catch(() => { saved.delete(name); return null; }));
  return saved.get(name);
}

const one = async (url, ms) => {
  const r = await fetch(url, { signal: AbortSignal.timeout(ms) });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r.json();
};
/* First host, then the second if the first is slow or refuses. */
export function espn(path, ms = 12000) {
  const first = one(HOSTS[0] + path, ms);
  const second = new Promise((ok, no) => {
    let started = false;
    const go = () => { if (!started) { started = true; one(HOSTS[1] + path, ms).then(ok, no); } };
    const timer = setTimeout(go, 2500);
    first.then(() => { clearTimeout(timer); if (!started) no(new Error("not needed")); }, () => { clearTimeout(timer); go(); });
  });
  return Promise.any([first, second]);
}

const LIVE = {
  season: async () => {
    const [reg, post] = await Promise.allSettled([2, 3].map((t) => espn(`${NFL}/teams/${N.BEARS}/schedule?seasontype=${t}`)));
    if (reg.status === "rejected") throw reg.reason;
    const s = N.season(reg.value, post.value), old = await load("season");
    for (const g of s.games) g.odds ??= old?.games.find((o) => o.id === g.id)?.odds ?? null; // lines only come with the saved copy
    return s;
  },
  standings: async () => N.standings(await espn("/apis/v2/sports/football/nfl/standings?level=3")),
  week: async () => N.week(await espn(`${NFL}/scoreboard`)),
  news: async () => N.news(await espn(`${NFL}/news?team=${N.BEARS}&limit=30`)),
};
const full = (d) => d && (Array.isArray(d) ? d.length : d.games ? d.games.length : true);
const inflight = new Map();
const live = (name) => {
  if (!inflight.has(name)) inflight.set(name, LIVE[name]().finally(() => setTimeout(() => inflight.delete(name), 5000)));
  return inflight.get(name);
};

/* paint(data, isLive) runs once with saved data and again when live data
   differs. It gets null only when neither source answers. */
export async function watch(name, paint) {
  let shown = "";
  const show = (d, isLive) => { const s = JSON.stringify(d); if (s !== shown) { shown = s; paint(d, isLive); } };
  let gotLive = false;
  const l = LIVE[name] ? live(name).then((d) => { if (full(d)) { gotLive = true; show(d, true); } }).catch(() => {}) : Promise.resolve();
  const d = await load(name);
  if (full(d) && !gotLive) show(d, false);
  await l;
  if (!shown) paint(null, false);
}

/* Paint again whenever any of several feeds changes, once all have answered. */
export function watchAll(names, paint) {
  const got = {};
  for (const n of names) watch(n, (d) => { got[n] = d; if (names.every((k) => k in got)) paint(got); });
}

export async function gameBook(id, { fresh = false } = {}) {
  if (!/^\d+$/.test(id)) return null;
  if (!fresh) { const s = await load(`games/${id}`); if (s) return s; }
  try { return N.summary(await espn(`${NFL}/summary?event=${id}`)); } catch { return null; }
}

/* Repeat while the tab is visible. fn returns the next delay in ms, or 0 to stop. */
export function poll(fn) {
  const tick = async () => {
    if (document.hidden) return document.addEventListener("visibilitychange", tick, { once: true });
    const ms = await fn();
    if (ms) setTimeout(tick, ms);
  };
  tick();
}

export const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  json(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, typeof v === "string" ? v : JSON.stringify(v)); return true; } catch { return false; } },
};
