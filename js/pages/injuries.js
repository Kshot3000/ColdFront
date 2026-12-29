import { load } from "../lib/data.js";
import { severity } from "../lib/normalize.js";
import { put, esc, part, dateOnly, unavailable, ago } from "../lib/ui.js";

const [d, meta] = await Promise.all(["injuries", "meta"].map(load));
if (!d) put("#report", unavailable("The injury report", "https://www.espn.com/nfl/team/injuries/_/name/chi", "ESPN"));
else {
  const G = [["Out", (x) => severity(x.status) === 4 && !/reserve/i.test(x.status)], ["Doubtful", (x) => severity(x.status) === 3], ["Questionable", (x) => severity(x.status) === 2], ["Day to day", (x) => severity(x.status) === 1], ["Injured reserve", (x) => /reserve/i.test(x.status)]];
  const row = (x) => `<li><div><a href="player.html#${esc(x.id)}"><b>${esc(x.name)}</b></a> <span>${esc(x.pos)}${x.part ? `, ${esc(part(x.part))}` : ""}</span>${x.note ? `<p>${esc(x.note)}</p>` : ""}</div><span class="fine">${dateOnly(x.at)}</span></li>`;
  const out = G.map(([t, f]) => [t, d.filter(f)]).filter(([, l]) => l.length);
  put("#report", out.length ? out.map(([t, l]) => `<section class="inj"><h2>${t} <span>${l.length}</span></h2><ul class="people">${l.map(row).join("")}</ul></section>`).join("") : `<p class="quiet">Nobody is listed as injured.</p>`);
  const back = d.filter((x) => severity(x.status) === 0 && x.note);
  put("#cleared", back.length ? `<h2>Cleared to play</h2><ul class="people">${back.map(row).join("")}</ul>` : "");
  if (meta?.injuries) put("#asof", `Checked ${ago(meta.injuries)}.`);
}
