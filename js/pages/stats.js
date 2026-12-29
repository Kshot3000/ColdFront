import { load } from "../lib/data.js";
import * as B from "../lib/bears.js";
import { num } from "../lib/normalize.js";
import { put, esc, n, unavailable, vs, gameUrl, score } from "../lib/ui.js";

const [t, players, season] = await Promise.all(["team-stats", "players", "season"].map(load));
const games = B.bearsGames(season), r = B.record(games);
if (r.n) put("#pulse", `<ul class="bignums"><li><b>${r.text}</b><span>Record</span></li><li><b>${(r.pf / r.n).toFixed(1)}</b><span>Points per game</span></li><li><b>${(r.pa / r.n).toFixed(1)}</b><span>Allowed per game</span></li><li><b>${r.pf - r.pa > 0 ? "+" : ""}${r.pf - r.pa}</b><span>Point difference</span></li></ul>`);

if (t) {
  const rows = [["Yards per game", "passing.yardsPerGame"], ["Passing yards per game", "passing.netPassingYardsPerGame"], ["Yards per pass", "passing.yardsPerPassAttempt"], ["Rushing yards per game", "rushing.rushingYardsPerGame"], ["Yards per rush", "rushing.yardsPerRushAttempt"], ["First downs", "miscellaneous.firstDowns"], ["Third downs converted", "miscellaneous.thirdDownConvPct", "%"], ["Passing touchdowns", "passing.passingTouchdowns"], ["Rushing touchdowns", "rushing.rushingTouchdowns"], ["Giveaways", "miscellaneous.totalGiveaways"], ["Sacks allowed", "passing.sacks"], ["Penalty yards", "miscellaneous.totalPenaltyYards"]]
    .map(([l, k, u = ""]) => [l, t.us[k], t.them[k], u]).filter((x) => num(x[1]) != null && num(x[2]) != null);
  put("#team", `<div class="cmp-head"><span>Bears</span><span>Opponents</span></div>${rows.map(([l, a, b, u]) => { const x = num(a), y = num(b), m = Math.max(x, y, 0.001), f = (s) => (u ? `${Number(s).toFixed(1)}%` : s); return `<div class="cmp"><span class="num">${esc(f(a))}</span><span class="lab">${l}</span><span class="num">${esc(f(b))}</span><i class="l"><i style="width:${x / m * 100}%"></i></i><i class="r"><i style="width:${y / m * 100}%"></i></i></div>`; }).join("")}`);
} else put("#team", unavailable("Team stats", "https://www.espn.com/nfl/team/stats/_/name/chi", "ESPN"));

const T = [
  ["Passing", "passing", "passingYards", 3, [["completions", "Comp"], ["passingAttempts", "Att"], ["passingYards", "Yards"], ["passingTouchdowns", "TD"], ["interceptions", "INT"]]],
  ["Rushing", "rushing", "rushingYards", 6, [["rushingAttempts", "Att"], ["rushingYards", "Yards"], ["rushingTouchdowns", "TD"], ["longRushing", "Long"]]],
  ["Receiving", "receiving", "receivingYards", 9, [["receptions", "Rec"], ["receivingYards", "Yards"], ["receivingTouchdowns", "TD"], ["longReception", "Long"]]],
  ["Tackles", "defensive", "totalTackles", 9, [["totalTackles", "Total"], ["soloTackles", "Solo"], ["tacklesForLoss", "TFL"], ["passesDefended", "PD"]]],
  ["Pass rush", "defensive", "sacks", 7, [["sacks", "Sacks"], ["QBHits", "QB hits"], ["tacklesForLoss", "TFL"]]],
  ["Interceptions", "interceptions", "interceptions", 7, [["interceptions", "INT"], ["interceptionYards", "Yards"], ["interceptionTouchdowns", "TD"]]],
  ["Kicking", "kicking", "totalKickingPoints", 2, [["fieldGoalsMade", "FG"], ["fieldGoalAttempts", "FGA"], ["longFieldGoalMade", "Long"], ["totalKickingPoints", "Points"]]],
  ["Punting", "punting", "punts", 2, [["punts", "Punts"], ["puntYards", "Yards"], ["puntsInside20", "In 20"], ["longPunt", "Long"]]],
];
put("#players", players?.length ? `<div class="boxes">${T.map(([title, c, key, max, cols]) => { const l = players.filter((p) => p.cats[c]?.[key] > 0).sort((a, b) => b.cats[c][key] - a.cats[c][key]).slice(0, max); return l.length ? `<div class="scroll"><table><thead><tr><th scope="col">${title}</th>${cols.map((x) => `<th scope="col"${x[0] === key ? ' class="sorted"' : ""}>${x[1]}</th>`).join("")}</tr></thead><tbody>${l.map((p) => `<tr><th scope="row"><a href="player.html#${p.id}">${esc(p.name)}</a></th>${cols.map(([k]) => `<td${k === key ? ' class="sorted"' : ""}>${n(p.cats[c][k])}</td>`).join("")}</tr>`).join("")}</tbody></table></div>` : ""; }).join("")}</div>` : unavailable("Player stats", "https://www.espn.com/nfl/team/stats/_/name/chi", "ESPN"));

const done = games.filter((g) => g.done), best = [...done].sort((a, b) => b.margin - a.margin)[0], most = [...done].sort((a, b) => b.us.score - a.us.score)[0], least = [...done].sort((a, b) => a.them.score - b.them.score)[0];
const hi = (c, k, u) => { let o; for (const p of players || []) for (const [id, l] of Object.entries(p.log)) { const v = l[c]?.[k]; if (v != null && (!o || v > o.v)) o = { v, p, g: games.find((g) => g.id === id) }; } return o?.g && `<li><b>${n(o.v)}</b> <span>${u}, ${esc(o.p.name)} <a href="${gameUrl(o.g)}">${esc(vs(o.g))}</a></span></li>`; };
if (done.length) put("#highs", `<ul class="highs">${[["Biggest win", best, best.margin > 0 && `+${best.margin}`], ["Most points", most, most.us.score], ["Fewest allowed", least, least.them.score]].filter((x) => x[2] !== false).map(([l, g, v]) => `<li><b>${v}</b> <span>${l}, ${score(g)} <a href="${gameUrl(g)}">${esc(vs(g))}</a></span></li>`).join("")}${hi("passing", "passingYards", "Passing yards") || ""}${hi("rushing", "rushingYards", "Rushing yards") || ""}${hi("receiving", "receivingYards", "Receiving yards") || ""}</ul>`);
else put("#highs", `<p class="quiet">Season highs appear after the first game.</p>`);
