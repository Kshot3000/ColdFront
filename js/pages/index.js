import { watch, watchAll, load, poll, espn } from "../lib/data.js";
import * as B from "../lib/bears.js";
import * as N from "../lib/normalize.js";
import { $, put, esc, link, day, time, until, ago, gameUrl, weekName, lineText, unavailable, signed, n, part, pickOf } from "../lib/ui.js";
import { seasonFront } from "../lib/front.js";
import { snow } from "../lib/snow.js";

const north = (d) => d?.find((x) => x.name === "NFC North")?.teams;
let current = null;

function headline({ mode, g }, clinches) {
  const nick = g?.them.nick;
  if (mode === "live") return g.us.score === g.them.score ? `Tied with the ${nick}.` : g.us.score > g.them.score ? `Up on the ${nick}.` : `Chasing the ${nick}.`;
  if (mode === "final") return g.result === "W" ? `Bears beat the ${nick}.` : g.result === "L" ? `The ${nick} take this one.` : `A tie with the ${nick}.`;
  if (mode === "next") {
    if (g.them.abbr === "TBD") return "Playoffs next.";
    return clinches ? `Beat the ${nick}, win the North.` : `The ${nick} are next.`;
  }
  return "See you next season.";
}

function hero({ season, standings, weather }) {
  const games = B.bearsGames(season);
  if (!games.length) return put("#hero-copy", `<h1>Chicago Bears football, all in one place.</h1>${unavailable("The schedule", "https://www.espn.com/nfl/team/schedule/_/name/chi", "ESPN")}`);
  const f = current = B.focus(games), { mode, g } = f;
  const nor = north(standings), chi = nor?.find((t) => t.abbr === "CHI"), opp = standings?.flatMap((d) => d.teams).find((t) => t.id === g.them.id);
  const clinches = mode === "next" && B.winsNorth(g, games, nor);
  const wx = mode === "next" && B.kickoffWeather(g, weather);
  const big = mode === "live" || mode === "final" || mode === "over";
  const row = (t, pts, r) => `<div class="mu-row"><span class="mu-name">${esc(t.nick)}</span><span class="mu-pts">${big ? pts : esc(r || "")}</span></div>`;
  const rows = [row(g.us, g.us.score, B.record(games).text), row(g.them, g.them.score, opp && B.recordText(opp))];
  rows.reverse(); // the Bears sit on the bottom line, like the home side of a scoreboard
  const facts = mode === "next" ? [
    `<b>${day(g)}</b>, ${time(g)}`, [g.tv, g.venue].filter(Boolean).map(esc).join(", "),
    lineText(g) && `${lineText(g)}, total ${g.odds.total}`,
    wx && `Kickoff forecast ${wx.f}°, wind ${wx.mph} mph. Cold Front Index ${wx.score}: ${wx.label.toLowerCase()}.`,
  ] : mode === "live" ? [`<b>${esc(g.status)}</b>`, g.down?.text && esc(g.down.text), g.tv && esc(g.tv)]
    : [`${weekName(g)}, ${day(g)}`, B.clinchText(chi?.clinch) && `Bears are ${B.record(games).text}. ${B.clinchText(chi.clinch)}.`];
  const pick = pickOf(g.id);
  put("#hero-copy", `<h1>${esc(headline(f, clinches))}</h1>
    <div class="matchup${big ? " has-score" : ""}">${rows.join("")}</div>
    <ul class="facts">${facts.filter(Boolean).map((x) => `<li>${x}</li>`).join("")}</ul>
    <div class="acts"><a class="btn" href="${gameUrl(g)}">${mode === "next" ? "Game preview" : mode === "live" ? "Follow live" : "Full recap"}</a>
    ${mode === "next" && g.them.abbr !== "TBD" ? `<a class="btn ghost" href="${gameUrl(g)}">${pick ? `Your call: ${esc(pick.bears)}–${esc(pick.other)}` : "Call the score"}</a>` : ""}
    ${mode === "next" && g.timeSet ? `<span class="count" data-until="${esc(g.date)}"></span>` : ""}</div>`);
  tick();
}
const tick = () => document.querySelectorAll("[data-until]").forEach((e) => { const u = until(e.dataset.until); e.textContent = u ? `${u} to kickoff` : "Kicking off"; });
setInterval(tick, 30000);

/* While a game is on, the score comes from the live scoreboard every 30 seconds. */
let last = {};
watchAll(["season", "standings", "weather"], (d) => { last = d; hero(d); front(d); });
poll(async () => {
  if (!current?.g) return 5000;
  const wait = Date.parse(current.g.date) - Date.now();
  if (current.mode === "next" && wait > 10 * 6e4) return Math.min(wait - 5 * 6e4, 30 * 6e4);
  if (!["live", "next"].includes(current.mode)) return 0;
  try {
    const w = N.week(await espn("/apis/site/v2/sports/football/nfl/scoreboard"));
    const g = w.games.find((x) => x.id === current.g.id);
    if (g) { last.season = { ...last.season, games: last.season.games.map((x) => (x.id === g.id ? { ...x, ...g, venue: x.venue || g.venue } : x)) }; hero(last); front(last); }
  } catch { /* keep what is on screen */ }
  return 30000;
});

function front({ season }) {
  const games = B.bearsGames(season);
  if (!games.length) return put("#front", unavailable("The season", "https://www.espn.com/nfl/team/schedule/_/name/chi", "ESPN"));
  const r = B.record(games), post = B.record(games, 3);
  put("#front-title", r.n ? `${r.text}, ${r.pf >= r.pa ? "outscoring" : "outscored by"} teams ${r.pf} to ${r.pa}` : `The ${season.year} season ahead`);
  put("#front", seasonFront(games) + (post.n ? `<p class="fine">Playoffs: ${post.text}</p>` : ""));
}

watch("standings", (d) => {
  const t = north(d);
  if (!t) { put("#north", unavailable("The standings", "https://www.espn.com/nfl/standings", "ESPN")); return put("#seeds", ""); }
  put("#north-title", esc(B.northLine(t)));
  put("#north", `<table><thead><tr><th scope="col">NFC North</th><th scope="col">Record</th><th scope="col">Division</th><th scope="col">Points</th></tr></thead><tbody>${t.map((x) =>
    `<tr${x.abbr === "CHI" ? ' class="us"' : ""}><th scope="row">${esc(x.nick)}</th><td>${B.recordText(x)}</td><td>${esc(x.div || "–")}</td><td>${signed(x.diff)}</td></tr>`).join("")}</tbody></table>`);
  const c = B.conference(d);
  put("#seeds", `<h3>If the playoffs started today</h3><ol class="seeds">${c.slice(0, 9).map((x) =>
    `<li class="${x.abbr === "CHI" ? "us" : ""}${x.seed > 7 ? " out" : ""}"><span class="seed">${x.seed}</span><span>${esc(x.nick)}</span><span class="rec">${B.recordText(x)}</span><span class="cl">${x.clinch === "e" ? "Eliminated" : x.clinch ? esc(B.clinchText(x.clinch).replace("Clinched ", "").replace(/^a |^the /, "Clinched ").replace("Clinched No.", "No.")) : ""}</span></li>`).join("")}</ol><p class="fine">Seven teams make it. Seed 1 gets the week off.</p>`);
});

watch("news", (d) => {
  if (!d) return put("#news", unavailable("The news", "https://www.chicagobears.com/news/", "chicagobears.com"));
  const [a, ...rest] = [...d].sort((x, y) => y.bears - x.bears || y.at.localeCompare(x.at)).slice(0, 7);
  put("#news", `<a class="lead" href="${link(a.url)}" target="_blank" rel="noopener">${a.img ? `<img src="${link(a.img)}" alt="" loading="lazy" onerror="this.remove()">` : ""}<h3>${esc(a.title)}</h3>${a.text ? `<p>${esc(a.text)}</p>` : ""}<span class="fine">${esc(a.source)}, ${ago(a.at)}</span></a>
    <ul class="heads">${rest.map((x) => `<li><a href="${link(x.url)}" target="_blank" rel="noopener">${esc(x.title)}</a><span class="fine">${esc(x.source)}, ${ago(x.at)}</span></li>`).join("")}</ul>`);
});

load("injuries").then((d) => {
  if (!d) return put("#health", unavailable("The injury report", "https://www.espn.com/nfl/team/injuries/_/name/chi", "ESPN"));
  const l = d.filter((x) => N.severity(x.status) > 0 && !/reserve/i.test(x.status)).sort((a, b) => N.severity(b.status) - N.severity(a.status));
  put("#health", l.length ? `<ul class="people">${l.slice(0, 7).map((x) => `<li><a href="player.html#${esc(x.id)}"><b>${esc(x.name)}</b> <span>${esc(x.pos)}${x.part ? `, ${esc(part(x.part))}` : ""}</span></a><span class="st s${N.severity(x.status)}">${esc(x.status)}</span></li>`).join("")}</ul>` : `<p class="quiet">Nobody is listed as out, doubtful or questionable.</p>`);
});

load("players").then((d) => {
  const top = (cat, key, unit) => { const p = (d || []).filter((x) => x.cats[cat]?.[key]).sort((a, b) => b.cats[cat][key] - a.cats[cat][key])[0]; return p && { p, v: p.cats[cat][key], unit }; };
  const l = [top("passing", "passingYards", "passing yards"), top("rushing", "rushingYards", "rushing yards"), top("receiving", "receivingYards", "receiving yards"), top("defensive", "totalTackles", "tackles"), top("defensive", "sacks", "sacks"), top("interceptions", "interceptions", "interceptions")].filter(Boolean);
  put("#leaders", l.length ? `<ul class="bignums">${l.map((x) => `<li><a href="player.html#${esc(x.p.id)}"><b>${n(x.v)}</b><span>${esc(x.p.name)}</span><span class="fine">${x.unit}</span></a></li>`).join("")}</ul>` : `<p class="quiet">Leaders appear after the first game.</p>`);
});

snow($("#hero-photo"), $("#snow-toggle"));
