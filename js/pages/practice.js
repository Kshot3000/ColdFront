import { watchAll } from "../lib/data.js";
import * as B from "../lib/bears.js";
import { put, esc, day, time, until, gameUrl } from "../lib/ui.js";
watchAll(["season", "weather"], ({ season, weather }) => {
  const g = B.upcoming(B.bearsGames(season)).find((x) => x.isHome), now = B.nowWeather(weather), k = g && B.kickoffWeather(g, weather);
  put("#home-game", g ? `<h2>Next at Soldier Field</h2><p class="big"><a href="${gameUrl(g)}">${esc(g.them.nick)}, ${day(g)}</a></p><p>${time(g)}${g.timeSet && until(g.date) ? `, ${until(g.date)} from now` : ""}</p>` : `<h2>No home game on the schedule</h2><p>Home playoff games show up here as soon as they are set.</p>`);
  put("#wx", [[now, "On the lakefront now"], [k, "At kickoff"]].filter((x) => x[0]).map(([w, t]) => `<div class="wx"><h3>${t}</h3><p class="deg">${w.f}°</p><p>${esc(w.sky)}. Feels like ${w.feels}°, wind ${w.mph} mph from the ${esc(w.dir)}.</p><p><b>Cold Front Index ${w.score}: ${w.label.toLowerCase()}</b></p><i class="gauge"><i style="width:${w.score}%"></i></i></div>`).join("") || `<p class="quiet">The forecast isn’t available right now. <a href="https://forecast.weather.gov/MapClick.php?lat=41.8623&lon=-87.6167" target="_blank" rel="noopener">See it at weather.gov</a>.</p>`);
});
