#!/usr/bin/env node
/* Collects every feed the site uses and saves small JSON files in data/.
   Runs on a schedule from .github/workflows/refresh.yml.
   A feed that fails keeps its last good file. Nothing is ever invented. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as N from "../js/lib/normalize.js";

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "data");
fs.mkdirSync(path.join(OUT, "games"), { recursive: true });
const HOSTS = ["https://site.api.espn.com", "https://site.web.api.espn.com"];
const NFL = "/apis/site/v2/sports/football/nfl";
const now = new Date().toISOString();

async function get(url, as = "json") {
  let last;
  for (let i = 0; i < 2; i++) {
    try {
      const r = await fetch(url, { headers: { "user-agent": "curl/8 coldfront-harvest" }, signal: AbortSignal.timeout(30000) });
      if (!r.ok) throw new Error(`${r.status} ${url}`);
      return await r[as]();
    } catch (e) { last = e; }
  }
  throw last;
}
async function espn(p) {
  let last;
  for (const h of HOSTS) try { return await get(h + p); } catch (e) { last ??= e; }
  throw last;
}
const read = (f, or = null) => { try { return JSON.parse(fs.readFileSync(path.join(OUT, f), "utf8")); } catch { return or; } };
const save = (f, data) => fs.writeFileSync(path.join(OUT, f), JSON.stringify(data) + "\n");

const meta = read("meta.json", {});
const failed = [];
async function feed(name, fn) {
  try {
    const data = await fn();
    if (data == null || (Array.isArray(data) && !data.length)) throw new Error("empty");
    save(`${name}.json`, data);
    meta[name] = now;
    console.log("ok  ", name);
    return data;
  } catch (e) {
    failed.push(name);
    console.log("FAIL", name, String(e.message || e).slice(0, 160));
    return read(`${name}.json`);
  }
}

const NAMED = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
// Feeds sometimes escape twice, so decode until nothing changes.
function decode(s) {
  for (let i = 0; i < 4; i++) {
    const n = s.replace(/&(#x?[\da-f]+|\w+);/gi, (m, k) => (k[0] === "#" ? String.fromCodePoint(/^#x/i.test(k) ? parseInt(k.slice(2), 16) : +k.slice(1)) : NAMED[k] ?? m));
    if (n === s) break;
    s = n;
  }
  return s;
}
const tag = (x, t) => { const m = x.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`)); return m ? decode(m[1].replace(/^<!\[CDATA\[|\]\]>$/g, "").trim()) : null; };

async function season() {
  const [reg, post] = await Promise.allSettled([2, 3].map((t) => espn(`${NFL}/teams/${N.BEARS}/schedule?seasontype=${t}`)));
  if (reg.status === "rejected") throw reg.reason;
  const s = N.season(reg.value, post.value);
  if (!s.games.length) return null;
  // The schedule carries no betting line, so take the next game's from its own page.
  const next = s.games.find((g) => g.state === "pre" && Date.parse(g.date) > Date.now());
  if (next && !next.odds) next.odds = await espn(`${NFL}/summary?event=${next.id}`).then((p) => N.summary(p)?.game.odds ?? null).catch(() => null);
  return s;
}
async function wire() {
  const xml = await get("https://news.google.com/rss/search?q=%22Chicago%20Bears%22%20when:4d&hl=en-US&gl=US&ceid=US:en", "text");
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([, x]) => {
    const source = tag(x, "source") || "News";
    return { title: (tag(x, "title") || "").replace(` - ${source}`, ""), url: tag(x, "link"), at: new Date(tag(x, "pubDate")).toISOString(), source };
  }).filter((x) => x.title && /^https:/.test(x.url)).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 40);
}
async function videos() {
  const old = read("videos.json", []), got = [];
  for (const [src, id] of [["bears", "UCP0Cdc6moLMyDJiO0s-yhbQ"], ["nfl", "UCDVYQ4Zhbm3S2dlz7P1GBDg"]]) {
    const xml = await get(`https://www.youtube.com/feeds/videos.xml?channel_id=${id}`, "text");
    for (const [, x] of xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
      const v = { id: tag(x, "yt:videoId"), title: tag(x, "title"), at: tag(x, "published"), src };
      if (src === "nfl" && !/bears/i.test(v.title)) continue;
      if (/#\w|\bshorts?\b/i.test(v.title)) continue;
      got.push({ ...v, reel: /highlights/i.test(v.title) && /\bvs\.?\b|week \d|win over|playoff|super bowl/i.test(v.title) });
    }
  }
  // YouTube's feed holds about 15 uploads, so game reels are kept as they come.
  const all = [...new Map([...old, ...got].map((v) => [v.id, v])).values()].sort((a, b) => b.at.localeCompare(a.at));
  return [...all.filter((v) => v.reel).slice(0, 40), ...all.filter((v) => !v.reel).slice(0, 18)];
}
async function markets() {
  const base = "https://gamma-api.polymarket.com", events = [];
  const t = await get(`${base}/tags/slug/nfl`);
  for (let cur = "", i = 0; i < 12; i++) {
    const d = await get(`${base}/events/keyset?limit=100&closed=false&tag_id=${t.id}${cur && `&after_cursor=${cur}`}`);
    events.push(...(d.events || []));
    if (!(cur = d.next_cursor || "")) break;
  }
  return N.markets(events);
}

const s = await feed("season", season);
await Promise.all([
  feed("standings", async () => N.standings(await espn("/apis/v2/sports/football/nfl/standings?level=3"))),
  feed("week", async () => N.week(await espn(`${NFL}/scoreboard`))),
  feed("news", async () => N.news(await espn(`${NFL}/news?team=${N.BEARS}&limit=30`))),
  feed("wire", wire),
  feed("injuries", async () => N.injuries(await espn(`${NFL}/injuries`))),
  feed("team-stats", async () => N.teamStats(await espn(`${NFL}/teams/${N.BEARS}/statistics`))),
  feed("weather", async () => N.forecast(await get("https://api.weather.gov/gridpoints/LOT/76,72/forecast/hourly"))),
  feed("videos", videos),
  feed("markets", markets),
  (async () => {
    const depth = await espn(`${NFL}/teams/${N.BEARS}/depthcharts`).catch(() => null);
    await feed("roster", async () => N.roster(await espn(`${NFL}/teams/${N.BEARS}/roster`), depth));
    await feed("depth", async () => depth && N.depthChart(depth));
  })(),
]);

/* Finished games are saved once, then again for two days to catch stat corrections. */
const list = s?.games || [];
for (const g of list.map(N.ours).filter((x) => x?.done)) {
  const f = `games/${g.id}.json`, old = read(f);
  if (old?.game?.state === "post" && Date.now() - Date.parse(g.date) > 2 * 864e5) continue;
  try {
    const x = N.summary(await espn(`${NFL}/summary?event=${g.id}`));
    if (x?.game?.state === "post") save(f, x);
  } catch (e) { failed.push(f); console.log("FAIL", f, e.message); }
}
const ids = new Set(list.map((g) => g.id));
if (ids.size) for (const f of fs.readdirSync(path.join(OUT, "games"))) if (!ids.has(f.slice(0, -5))) fs.unlinkSync(path.join(OUT, "games", f));
await feed("players", async () => N.playerTotals(list.map((g) => read(`games/${g.id}.json`)).filter(Boolean)));

meta.checked = now;
save("meta.json", meta);
console.log(failed.length ? `\n${failed.length} kept their last good copy: ${failed.join(", ")}` : "\nAll feeds fresh.");
if (!s) process.exit(1);
