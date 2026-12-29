import { load, watchAll } from "../lib/data.js";
import * as B from "../lib/bears.js";
import { put, esc, link, day, time, lineText, unavailable, n, ago, gameUrl, shortDay } from "../lib/ui.js";

const ml = (x) => (x == null ? "–" : Number(x) > 0 ? `+${Number(x)}` : String(x).replace("-", "−"));
const sp = (x) => (x === 0 ? "PK" : x > 0 ? `+${x}` : `−${-x}`);
watchAll(["season", "week"], ({ season, week }) => {
  const g0 = B.upcoming(B.bearsGames(season))[0];
  if (!g0) return put("#line", `<p class="quiet">No Bears game is on the board right now.</p>`);
  const o = g0.odds || B.bearsGames(week).find((x) => x.id === g0.id)?.odds;
  put("#line", `<h2><a href="${gameUrl(g0)}">Bears ${g0.isHome ? "vs" : "at"} ${esc(g0.them.nick)}</a></h2><p>${day(g0)}, ${time(g0)}</p>${o?.spread != null ? `<table class="lines"><thead><tr><th><span class="vh">Team</span></th><th scope="col">Spread</th><th scope="col">Moneyline</th><th scope="col">Total</th></tr></thead><tbody>${[g0.away, g0.home].map((t, i) => `<tr${t.abbr === "CHI" ? ' class="us"' : ""}><th scope="row">${esc(t.nick)}</th><td>${sp(i ? o.spread : -o.spread)}</td><td>${ml(i ? o.homeMl : o.awayMl)}</td><td>${i ? "Under" : "Over"} ${o.total ?? "–"}</td></tr>`).join("")}</tbody></table><p class="fine">${lineText({ ...g0, odds: o })}. From ${esc(o.book || "ESPN")}. Lines move, so check before you use one.</p>` : `<p class="quiet">ESPN hasn’t posted a line in this feed yet. It usually fills in during game week.</p>`}`);
  const rest = (week?.games || []).filter((g) => g.state === "pre" && g.odds?.line && g.home.abbr !== "CHI" && g.away.abbr !== "CHI");
  put("#others", rest.length ? `<h2>Other games this week</h2><ul class="heads">${rest.map((g) => `<li><span><b>${esc(g.away.nick)} at ${esc(g.home.nick)}</b></span><span class="fine">${esc(g.odds.line)}, total ${g.odds.total ?? "–"}. ${shortDay(g)}</span></li>`).join("")}</ul>` : "");
});
const [m, meta] = await Promise.all(["markets", "meta"].map(load));
put("#road", m?.length ? `<ol class="road">${m.map((x) => `<li><a href="${link(x.url)}" target="_blank" rel="noopener">${esc(x.label)}</a><b>${x.chance < 10 ? x.chance : Math.round(x.chance)}%</b><i><i style="width:${x.chance}%"></i></i><span class="fine">$${n(x.volume)} traded${x.volume < 1000 ? ", a thin market" : ""}</span></li>`).join("")}</ol><p class="fine">Prices on Polymarket${meta?.markets ? `, checked ${ago(meta.markets)}` : ""}.</p>` : unavailable("Prediction market prices", "https://polymarket.com/sports/nfl", "Polymarket"));
