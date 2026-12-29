import { watchAll, gameBook, poll } from "../lib/data.js";
import * as B from "../lib/bears.js";
import { ours, num } from "../lib/normalize.js";
import { $, put, esc, link, day, time, score, weekName, lineText, statusText, unavailable, n, gameUrl, until } from "../lib/ui.js";
import { pickBlock } from "../lib/pick.js";

let d = null, run = 0;
const id = () => location.hash.slice(1);
const show = () => {
  const me = ++run;
  const games = B.bearsGames(d?.season);
  const g = games.find((x) => x.id === id()) || (!id() && B.focus(games).g) || null;
  const known = !!g;
  if (!g && !/^\d+$/.test(id())) return put("#top", `<h1>Game not found</h1><p>Pick a game from the <a href="games.html">schedule</a>.</p>`);
  const gid = g?.id || id();
  document.querySelectorAll("main > section:not(#top)").forEach((s) => (s.hidden = true));
  if (known) header(g);
  let first = true;
  poll(async () => {
    if (me !== run) return 0;
    const started = !known || g.state !== "pre" || Date.parse(g.date) < Date.now() + 9e5;
    const book = started ? await gameBook(gid, { fresh: !first || g?.state === "in" }) : null;
    first = false;
    if (me !== run) return 0;
    const now = book ? ours(book.game) : g;
    if (!now) { put("#top", `<h1>Game not found</h1><p>It may be from an earlier season. Pick one from the <a href="games.html">schedule</a>.</p>`); return 0; }
    header({ ...g, ...now, tv: now.tv || g?.tv, timeSet: g?.timeSet ?? now.timeSet, week: g?.week ?? now.week, type: g?.type ?? now.type }, book);
    if (book && now.state !== "pre") details(now, book); else preview(now === g ? g : { ...g, ...now }, games);
    pickBlock($("#pick"), now); $("#pick-band").hidden = !$("#pick").innerHTML;
    if (now.state === "in") return 20000;
    if (now.state === "pre") { const w = Date.parse(now.date) - Date.now(); return w > 9e5 ? Math.min(w - 6e5, 18e5) : 30000; }
    return 0;
  });
};
watchAll(["season", "standings", "weather"], (x) => { d = x; show(); });
addEventListener("hashchange", () => { scrollTo(0, 0); show(); });

function header(g, book) {
  document.title = `${g.done || g.state === "in" ? `Bears ${score(g)} ${g.them.nick}` : `Bears ${g.isHome ? "vs" : "at"} ${g.them.nick}`} | The Cold Front`;
  const played = g.state !== "pre";
  const teams = d?.standings?.flatMap((x) => x.teams) || [], rec = (t) => { const s = teams.find((x) => x.id === t.id); return s ? B.recordText(s) : ""; };
  const row = (t, side) => { const q = book?.lines?.[side] || []; return `<tr><th scope="row">${esc(t.nick)}</th>${q.map((x) => `<td>${x ?? ""}</td>`).join("")}<td class="tot">${played ? t.score ?? 0 : esc(rec(t))}</td></tr>`; };
  const qs = book?.lines?.home || [];
  const title = g.done ? (g.result === "W" ? `Bears beat the ${g.them.nick}` : g.result === "L" ? `Bears fall to the ${g.them.nick}` : `Bears and ${g.them.nick} tie`) : `Bears ${g.isHome || g.neutral ? "vs" : "at"} ${g.them.nick}`;
  put("#top", `<p class="when">${weekName(g)}, ${day(g)}</p><h1>${esc(title)}</h1>
    <div class="scroll"><table class="board">${qs.length ? `<thead><tr><th><span class="vh">Team</span></th>${qs.map((_, i) => `<th scope="col">${i < 4 ? i + 1 : i === 4 ? "OT" : `${i - 3}OT`}</th>`).join("")}<th scope="col">T</th></tr></thead>` : ""}<tbody>${row(g.away, "away")}${row(g.home, "home")}</tbody></table></div>
    <p>${[statusText(g), !played && g.timeSet && until(g.date) && `${until(g.date)} to go`, g.venue, g.city, g.tv, book?.crowd && `${n(book.crowd)} there`].filter(Boolean).map(esc).join(", ")}</p>
    ${g.down?.text && g.state === "in" ? `<p class="down"><b>${esc(g.down.text)}</b> ${esc(g.down.last || "")}</p>` : ""}
    ${book?.recap && g.done ? `<p class="recap">${esc(book.recap.text)} <a href="${link(book.recap.url)}" target="_blank" rel="noopener">Read the recap</a></p>` : ""}`);
}

function preview(g, games) {
  const nor = d?.standings?.find((x) => x.name === "NFC North")?.teams, wx = B.kickoffWeather(g, d?.weather);
  const all = d?.standings?.flatMap((x) => x.teams) || [], a = all.find((t) => t.abbr === "CHI"), b = all.find((t) => t.id === g.them.id);
  const met = games.filter((x) => x.them.id === g.them.id && x.done);
  const pts = [
    B.winsNorth(g, games, nor) && `<li><b>Win and the North is theirs.</b> No other result could take the division away.</li>`,
    lineText(g) && `<li><b>${lineText(g)}.</b> The total is ${g.odds.total}. Line from ${esc(g.odds.book || "ESPN")}.</li>`,
    wx && `<li><b>${wx.f}° at kickoff, feels like ${wx.feels}°.</b> ${esc(wx.sky)}, wind ${wx.mph} mph from the ${esc(wx.dir)}. Cold Front Index ${wx.score} of 100: ${wx.label.toLowerCase()}.</li>`,
    ...met.map((x) => `<li><b>${x.result === "W" ? "The Bears won" : x.result === "L" ? "The Bears lost" : "They tied"} ${x.type === 3 ? "in the playoffs" : `in week ${x.week}`}, ${score(x)}.</b> <a href="${gameUrl(x)}">See that game</a></li>`),
  ].filter(Boolean);
  if (pts.length) { put("#know", `<h2>What to know</h2><ul class="know">${pts.join("")}</ul>`); $("#know").parentElement.hidden = false; }
  if (a && b) {
    const pg = (t, k) => t[k] / Math.max(1, t.w + t.l + t.t);
    compare("How they compare", g, [["Points per game", pg(a, "pf"), pg(b, "pf")], ["Points allowed", pg(a, "pa"), pg(b, "pa")]], 1, [["Home and road", `${a.home} home, ${a.road} road`, `${b.home} home, ${b.road} road`], ["Streak", a.streak, b.streak]]);
  }
}

function compare(title, g, rows, dp = 0, words = []) {
  const f = (v) => (typeof v === "number" ? (dp ? v.toFixed(dp) : n(v)) : v);
  put("#compare", `<h2>${title}</h2><div class="cmp-head"><span>Bears</span><span>${esc(g.them.nick)}</span></div>${rows.map(([l, a, b, sa, sb]) => { const m = Math.max(a, b, 0.001) ; return `<div class="cmp"><span class="num">${esc(sa ?? f(a))}</span><span class="lab">${l}</span><span class="num">${esc(sb ?? f(b))}</span><i class="l"><i style="width:${(a / m) * 100}%"></i></i><i class="r"><i style="width:${(b / m) * 100}%"></i></i></div>`; }).join("")}
    ${words.map(([l, a, b]) => `<div class="cmp words"><span>${esc(a)}</span><span class="lab">${l}</span><span>${esc(b)}</span></div>`).join("")}`);
  $("#compare").parentElement.hidden = false;
}

function details(g, book) {
  const us = g.isHome ? "home" : "away", them = g.isHome ? "away" : "home";
  chart(g, book.wp);
  if (book.plays.length) {
    put("#plays", `<h2>How they scored</h2><ol class="plays">${book.plays.map((p) => `<li class="${p.team === "3" ? "us" : ""}"><span class="t">${p.q > 4 ? "OT" : `Q${p.q}`} ${esc(p.clock)}</span><p><b>${p.team === "3" ? "Bears" : esc(g.them.nick)}</b> ${esc(p.text)}</p><span class="num">${p[us]}–${p[them]}</span></li>`).join("")}</ol>`);
    $("#plays").parentElement.hidden = false;
  }
  const a = book.stats[us], b = book.stats[them], v = (o, k) => num(o[k]) ?? 0, mins = (s) => { const [m, x] = String(s || "0:0").split(":").map(Number); return m + x / 60; };
  if (a?.totalYards) compare("Team stats", g, [["Total yards", v(a, "totalYards"), v(b, "totalYards")], ["Passing yards", v(a, "netPassingYards"), v(b, "netPassingYards")], ["Rushing yards", v(a, "rushingYards"), v(b, "rushingYards")], ["Yards per play", v(a, "yardsPerPlay"), v(b, "yardsPerPlay"), a.yardsPerPlay, b.yardsPerPlay], ["First downs", v(a, "firstDowns"), v(b, "firstDowns")],
    ...[["Third downs", "thirdDownEff"], ["Red zone", "redZoneAttempts"]].filter(([, k]) => a[k] && b[k]).map(([l, k]) => { const p = (s) => { const [x, y] = s.split("-").map(Number); return y ? x / y : 0; }; return [l, p(a[k]), p(b[k]), a[k].replace("-", " of "), b[k].replace("-", " of ")]; }),
    ["Turnovers", v(a, "turnovers"), v(b, "turnovers")], ["Penalty yards", num(a.totalPenaltiesYards?.split("-")[1]) ?? 0, num(b.totalPenaltiesYards?.split("-")[1]) ?? 0], ["Possession", mins(a.possessionTime), mins(b.possessionTime), a.possessionTime, b.possessionTime]]);
  const T = { passing: ["Passing", [["completions/passingAttempts", "Comp/Att"], ["passingYards", "Yards"], ["passingTouchdowns", "TD"], ["interceptions", "INT"], ["QBRating", "Rating"]]], rushing: ["Rushing", [["rushingAttempts", "Att"], ["rushingYards", "Yards"], ["yardsPerRushAttempt", "Avg"], ["rushingTouchdowns", "TD"], ["longRushing", "Long"]]], receiving: ["Receiving", [["receptions", "Rec"], ["receivingTargets", "Targets"], ["receivingYards", "Yards"], ["receivingTouchdowns", "TD"]]], defensive: ["Defense", [["totalTackles", "Tackles"], ["sacks", "Sacks"], ["tacklesForLoss", "TFL"], ["QBHits", "QB hits"], ["passesDefended", "PD"]]], interceptions: ["Interceptions", [["interceptions", "INT"], ["interceptionYards", "Yards"], ["interceptionTouchdowns", "TD"]]], kicking: ["Kicking", [["fieldGoalsMade/fieldGoalAttempts", "FG"], ["longFieldGoalMade", "Long"], ["extraPointsMade/extraPointAttempts", "XP"], ["totalKickingPoints", "Points"]]] };
  const box = (team) => { const t = book.box.find((x) => x.team === team); return t ? Object.entries(T).filter(([c]) => t.cats[c]).map(([c, [name, cols]]) => { const k = t.cats[c]; return `<div class="scroll"><table><thead><tr><th scope="col">${name}</th>${cols.map((x) => `<th scope="col">${x[1]}</th>`).join("")}</tr></thead><tbody>${k.rows.map((r) => `<tr><th scope="row">${team === "3" ? `<a href="player.html#${r.id}">${esc(r.name)}</a>` : esc(r.name)}</th>${cols.map(([key]) => `<td>${esc(r.v[k.keys.indexOf(key)] ?? "–")}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`; }).join("") : ""; };
  const ub = box("3"), tb = box(g.them.id);
  if (ub) { put("#box", `<h2>Bears box score</h2><div class="boxes">${ub}</div>${tb ? `<details><summary>${esc(g.them.nick)} box score</summary><div class="boxes">${tb}</div></details>` : ""}`); $("#box").parentElement.hidden = false; }
}

/* Win probability from the Bears' side, one line, with a readout on hover or touch. */
function chart(g, wp) {
  if (!wp || wp.length < 8) return;
  const W = 1000, H = 300, x = (i) => (i / (wp.length - 1)) * W, y = (v) => H - (v / 100) * H;
  const pts = wp.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("L"), low = Math.min(...wp), high = Math.max(...wp);
  const text = g.done ? (g.result === "W" ? `The Bears’ chance to win fell as low as ${Math.round(low)}% before they closed it out.` : `The Bears’ chance to win peaked at ${Math.round(high)}%.`) : `The Bears have a ${Math.round(wp.at(-1))}% chance to win.`;
  const el = put("#wp", `<h2>Win probability</h2><p>${text}</p><figure class="wp"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${esc(text)}"><path class="area" d="M0,${H / 2}L${pts}L${W},${H / 2}Z"/><line class="mid" x1="0" x2="${W}" y1="${H / 2}" y2="${H / 2}"/><path class="ln" d="M${pts}"/></svg><i class="hair" hidden></i><b class="readout" hidden></b><span class="y1">Bears win</span><span class="y0">${esc(g.them.nick)} win</span><figcaption><span>Kickoff</span><span>${g.done ? "Final" : "Now"}</span></figcaption></figure>`);
  el.parentElement.hidden = false;
  const fig = el.querySelector("figure"), svg = el.querySelector("svg"), hair = el.querySelector(".hair"), tip = el.querySelector(".readout");
  const move = (e) => { const r = svg.getBoundingClientRect(), f = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), v = wp[Math.round(f * (wp.length - 1))]; hair.hidden = tip.hidden = false; hair.style.left = `${f * 100}%`; tip.style.left = `${Math.min(88, Math.max(12, f * 100))}%`; tip.textContent = `${Math.round(v)}%`; };
  fig.onpointermove = fig.onpointerdown = move; fig.onpointerleave = () => { hair.hidden = tip.hidden = true; };
}
