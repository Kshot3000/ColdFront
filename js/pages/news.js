import { load, watch } from "../lib/data.js";
import { put, esc, link, ago, unavailable, $ } from "../lib/ui.js";

let espn = [], wire = [], inj = false;
const HURT = /injur|\bIR\b|injured reserve|questionable|doubtful|ruled out|recover|rehab|surgery|concussion|hamstring|ankle|\bknee|\bMCL|\bACL|return(s|ing)? to practice|game-time decision/i;
const item = (x) => `<li><a href="${link(x.url)}" target="_blank" rel="noopener">${esc(x.title)}</a><span class="fine">${esc(x.source)}, ${ago(x.at)}</span></li>`;
function draw() {
  if (!espn.length && !wire.length) { put("#lead", unavailable("The news", "https://www.chicagobears.com/news/", "chicagobears.com")); return; }
  const f = (l) => (inj ? l.filter((x) => HURT.test(`${x.title} ${x.text || ""}`)) : l);
  const seen = new Set(), uniq = (l) => l.filter((x) => { const k = x.title.toLowerCase().replace(/\W/g, "").slice(0, 60); return !seen.has(k) && seen.add(k); });
  const e = uniq(f(espn)), w = uniq(f(wire));
  put("#lead", e.length ? `<div class="cards">${e.slice(0, 3).map((x) => `<a class="lead" href="${link(x.url)}" target="_blank" rel="noopener">${x.img ? `<img src="${link(x.img)}" alt="" loading="lazy" onerror="this.remove()">` : ""}<h3>${esc(x.title)}</h3>${x.text ? `<p>${esc(x.text)}</p>` : ""}<span class="fine">${esc(x.source)}, ${ago(x.at)}</span></a>`).join("")}</div>` : "");
  put("#espn", e.length > 3 ? `<h2>More from ESPN</h2><ul class="heads">${e.slice(3).map(item).join("")}</ul>` : e.length ? "" : `<h2>ESPN</h2><p class="quiet">Nothing here about injuries right now.</p>`);
  put("#wire", `<h2>Everywhere else</h2>${w.length ? `<ul class="heads">${w.map(item).join("")}</ul>` : `<p class="quiet">Nothing from other outlets right now.</p>`}`);
}
$("#only").addEventListener("change", (e) => { inj = e.target.checked; draw(); });
watch("news", (d) => { espn = [...(d || [])].sort((x, y) => y.bears - x.bears || y.at.localeCompare(x.at)); draw(); });
load("wire").then((d) => { wire = d || []; draw(); });
