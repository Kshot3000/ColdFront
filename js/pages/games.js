import { watch, watchAll } from "../lib/data.js";
import * as B from "../lib/bears.js";
import { put, esc, day, shortDay, time, score, gameUrl, weekName, statusText, lineText, unavailable, calendar, toast } from "../lib/ui.js";

let games = [];
watchAll(["season", "standings"], ({ season, standings }) => {
  games = B.bearsGames(season);
  if (!games.length) { put("#next", unavailable("The schedule", "https://www.espn.com/nfl/team/schedule/_/name/chi", "ESPN")); return put("#played", ""); }
  const teams = standings?.flatMap((d) => d.teams) || [];
  const rec = (id) => { const t = teams.find((x) => x.id === id); return t ? B.recordText(t) : ""; };
  const next = games.filter((g) => !g.done), done = games.filter((g) => g.done).reverse(), r = B.record(games);
  put("#title", `${season.year} season: ${r.text}`);
  put("#next", next.length ? next.map((g, i) => `<article class="up${i ? "" : " first"}"><div><p class="when">${weekName(g)}, ${day(g)}</p><h3><a href="${gameUrl(g)}">${g.isHome || g.neutral ? "" : "at "}${esc(g.them.nick)}</a></h3>
    <p>${[g.called || (g.state === "in" ? g.status : time(g)), g.tv, g.venue].filter(Boolean).map(esc).join(", ")}</p>
    <p class="fine">${[rec(g.them.id) && `${esc(g.them.nick)} are ${rec(g.them.id)}`, lineText(g), /flex/i.test(g.note || "") && esc(g.note.replace(/^Flex Game: /, "Could be played "))].filter(Boolean).join(". ")}</p></div>
    ${g.called ? "" : `<button class="btn ghost" type="button" data-cal="${g.id}">Add to calendar</button>`}</article>`).join("") : `<p class="quiet">The season is complete.</p>`);
  put("#played", `<table class="results"><thead><tr><th scope="col">Week</th><th scope="col">Opponent</th><th scope="col">Score</th><th scope="col"><span class="vh">Result</span></th></tr></thead><tbody>${done.map((g) =>
    `<tr><td>${g.type === 3 ? esc(weekName(g)) : g.week}<span class="fine wide"> ${shortDay(g)}</span></td><th scope="row"><a href="${gameUrl(g)}">${g.isHome || g.neutral ? "" : "at "}${esc(g.them.nick)}</a></th><td class="num">${score(g)}</td><td><b class="wl ${g.result}">${{ W: "Win", L: "Loss", T: "Tie" }[g.result]}</b></td></tr>`).join("")}</tbody></table>`);
  const split = (f) => B.record(games.filter(f)).text, home = split((g) => g.isHome), road = split((g) => !g.isHome), close = games.filter((g) => g.done && Math.abs(g.margin) <= 8);
  put("#splits", `<dl class="facts-row"><div><dt>Home</dt><dd>${home}</dd></div><div><dt>Road</dt><dd>${road}</dd></div><div><dt>One-score games</dt><dd>${B.record(close).text}</dd></div><div><dt>Points per game</dt><dd>${r.n ? (r.pf / r.n).toFixed(1) : "–"}</dd></div><div><dt>Allowed per game</dt><dd>${r.n ? (r.pa / r.n).toFixed(1) : "–"}</dd></div></dl>`);
});

document.addEventListener("click", (e) => {
  const g = games.find((x) => x.id === e.target.dataset?.cal);
  if (!g) return;
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([calendar(g)], { type: "text/calendar" }));
  a.download = `bears-${g.them.abbr.toLowerCase()}.ics`; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  toast("Calendar file ready");
});

watch("week", (d) => {
  if (!d) return put("#week", unavailable("The scoreboard", "https://www.espn.com/nfl/scoreboard", "ESPN"));
  const N = ["CHI", "DET", "GB", "MIN"], isN = (g) => N.includes(g.home.abbr) || N.includes(g.away.abbr);
  put("#week-title", d.type === 3 ? "Around the playoffs" : `Around the league, week ${d.week}`);
  const row = (g) => { const w = g.state === "post" && Math.sign(g.home.score - g.away.score);
    return `<li${isN(g) ? ' class="north"' : ""}><div><span${w === -1 ? ' class="won"' : ""}>${esc(g.away.nick)}</span><span class="num">${g.away.score ?? ""}</span></div><div><span${w === 1 ? ' class="won"' : ""}>${esc(g.home.nick)}</span><span class="num">${g.home.score ?? ""}</span></div><p class="fine">${esc(g.state === "pre" ? `${shortDay(g)}, ${time(g)}` : statusText(g))}</p></li>`; };
  put("#week", `<ul class="scores">${[...d.games].sort((a, b) => isN(b) - isN(a)).map(row).join("")}</ul>`);
});
