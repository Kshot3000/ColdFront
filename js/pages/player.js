import { load } from "../lib/data.js";
import * as B from "../lib/bears.js";
import { severity } from "../lib/normalize.js";
import { put, esc, part, dateOnly, vs, gameUrl, n } from "../lib/ui.js";

const C = {
  passing: ["Passing", [["completions", "Comp"], ["passingAttempts", "Att"], ["passingYards", "Yards"], ["passingTouchdowns", "TD"], ["interceptions", "INT"]]],
  rushing: ["Rushing", [["rushingAttempts", "Att"], ["rushingYards", "Yards"], ["rushingTouchdowns", "TD"], ["longRushing", "Long"]]],
  receiving: ["Receiving", [["receptions", "Rec"], ["receivingTargets", "Targets"], ["receivingYards", "Yards"], ["receivingTouchdowns", "TD"], ["longReception", "Long"]]],
  defensive: ["Defense", [["totalTackles", "Tackles"], ["sacks", "Sacks"], ["tacklesForLoss", "TFL"], ["QBHits", "QB hits"], ["passesDefended", "PD"]]],
  interceptions: ["Interceptions", [["interceptions", "INT"], ["interceptionYards", "Yards"], ["interceptionTouchdowns", "TD"]]],
  kicking: ["Kicking", [["fieldGoalsMade", "FG"], ["fieldGoalAttempts", "FGA"], ["longFieldGoalMade", "Long"], ["extraPointsMade", "XP"], ["totalKickingPoints", "Points"]]],
  punting: ["Punting", [["punts", "Punts"], ["puntYards", "Yards"], ["puntsInside20", "In 20"], ["longPunt", "Long"]]],
  kickReturns: ["Kick returns", [["kickReturns", "Ret"], ["kickReturnYards", "Yards"], ["longKickReturn", "Long"], ["kickReturnTouchdowns", "TD"]]],
  puntReturns: ["Punt returns", [["puntReturns", "Ret"], ["puntReturnYards", "Yards"], ["longPuntReturn", "Long"], ["puntReturnTouchdowns", "TD"]]],
};
const [roster, players, inj, season] = await Promise.all(["roster", "players", "injuries", "season"].map(load));

function show() {
  const id = location.hash.slice(1), p = roster?.players.find((x) => x.id === id), s = players?.find((x) => x.id === id), i = inj?.find((x) => x.id === id);
  if (!p && !s) { put("#top", `<h1>Player not found</h1><p>They may have left the team. See the <a href="team.html">current roster</a>.</p>`); put("#stats", ""); return; }
  const name = p?.name || s.name;
  document.title = `${name} | The Cold Front`;
  const exp = p && (p.exp > 0 ? `${p.exp} ${p.exp === 1 ? "season" : "seasons"} in the NFL` : "Rookie");
  put("#top", `<div class="who-no">${esc(p?.no ?? "")}</div><div><h1>${esc(name)}</h1><p>${p ? [p.posName, p.depth ? (p.depth.rank === 1 ? "starter" : `No. ${p.depth.rank} on the depth chart`) : p.group === "Practice squad" ? "practice squad" : p.group === "Reserve" ? "on reserve" : null].filter(Boolean).map(esc).join(", ") : "No longer on the roster"}</p>
    ${p ? `<dl class="facts-row"><div><dt>Height, weight</dt><dd>${esc([p.ht, p.wt].filter(Boolean).join(", ") || "–")}</dd></div><div><dt>Age</dt><dd>${p.age ?? "–"}</dd></div><div><dt>College</dt><dd>${esc(p.college || "–")}</dd></div><div><dt>From</dt><dd>${esc(p.from || "–")}</dd></div><div><dt>Experience</dt><dd>${exp}</dd></div></dl>` : ""}
    ${i && severity(i.status) ? `<p class="hurt"><b class="st s${severity(i.status)}">${esc(i.status)}${i.part ? `, ${esc(part(i.part))}` : ""}</b> ${esc(i.note || "")} <span class="fine">Updated ${dateOnly(i.at)}</span></p>` : ""}</div>`);
  const cats = Object.entries(C).filter(([c]) => s?.cats[c]);
  const games = B.bearsGames(season).filter((g) => s?.log[g.id]).reverse();
  put("#stats", cats.length ? cats.map(([c, [title, cols]]) => { const l = games.filter((g) => s.log[g.id][c]);
    return `<section><h2>${title}</h2><div class="scroll"><table><thead><tr><th scope="col">Game</th>${cols.map((x) => `<th scope="col">${x[1]}</th>`).join("")}</tr></thead><tbody><tr class="us"><th scope="row">Season, ${s.cats[c].g} ${s.cats[c].g === 1 ? "game" : "games"}</th>${cols.map(([k]) => `<td>${n(s.cats[c][k])}</td>`).join("")}</tr>${l.map((g) => `<tr><th scope="row"><a href="${gameUrl(g)}">${esc(vs(g))}</a></th>${cols.map(([k]) => `<td>${n(s.log[g.id][c][k])}</td>`).join("")}</tr>`).join("")}</tbody></table></div></section>`; }).join("")
    : `<p class="quiet">No box score stats this season. Offensive linemen and players who haven’t appeared don’t get a line.</p>`);
  scrollTo(0, 0);
}
addEventListener("hashchange", show); show();
