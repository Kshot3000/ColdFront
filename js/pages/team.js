import { load, store } from "../lib/data.js";
import { severity } from "../lib/normalize.js";
import { $, put, esc, unavailable } from "../lib/ui.js";

const KEY = "cf.favorites";
const favs = new Set((store.json(KEY) || []).map(String));
const [r, inj, depth] = await Promise.all(["roster", "injuries", "depth"].map(load));
const P = r?.players || [], hurt = new Map((inj || []).map((i) => [i.id, i]));
let unit = "All", q = "";
const units = ["All", "Offense", "Defense", "Special teams", "Reserve", "Practice squad", "Favorites"];
const test = { All: (p) => !["Reserve", "Practice squad"].includes(p.group), Reserve: (p) => p.group === "Reserve", "Practice squad": (p) => p.group === "Practice squad", Favorites: (p) => favs.has(p.id) };
const active = (p) => !["Reserve", "Practice squad"].includes(p.group);
const ORDER = ["QB", "RB", "FB", "WR", "TE", "OT", "G", "C", "OL", "DE", "DT", "DL", "LB", "CB", "S", "DB", "PK", "K", "P", "LS"];
const rank = (p) => { const i = ORDER.indexOf(p.pos); return i < 0 ? 99 : i; };

function draw() {
  if (!P.length) return put("#players", unavailable("The roster", "https://www.chicagobears.com/team/players-roster/", "chicagobears.com"));
  const s = q.trim().toLowerCase();
  // A search looks at everyone, whatever tab is open.
  const list = P.filter((p) => (s ? `${p.name} ${p.no} ${p.pos} ${p.posName} ${p.college}`.toLowerCase().includes(s) : test[unit] ? test[unit](p) : p.unit === unit && active(p)))
    .sort((a, b) => rank(a) - rank(b) || (a.depth?.rank ?? 9) - (b.depth?.rank ?? 9) || (a.no ?? 99) - (b.no ?? 99));
  put("#tabs", units.map((u) => `<button type="button" aria-pressed="${!s && u === unit}" data-unit="${u}">${u}</button>`).join(""));
  put("#count", s ? `${list.length} ${list.length === 1 ? "match" : "matches"}` : `${list.length} ${list.length === 1 ? "player" : "players"}`);
  const groups = [...Map.groupBy ? Map.groupBy(list, (p) => p.posName) : list.reduce((m, p) => m.set(p.posName, [...(m.get(p.posName) || []), p]), new Map())];
  put("#players", groups.length ? groups.map(([name, l]) => `<h3>${esc(plural(name[0] + name.slice(1).toLowerCase()))}</h3><ul class="jerseys">${l.map((p) => { const i = hurt.get(p.id), v = i ? severity(i.status) : 0; return `<li><a href="player.html#${p.id}"><b>${esc(p.no ?? "–")}</b><span>${esc(p.name)}</span>${v ? `<span class="st s${v}">${esc(i.status)}</span>` : p.depth?.rank === 1 ? `<span class="fine">Starter</span>` : ""}</a><button type="button" class="fav" data-fav="${p.id}" aria-pressed="${favs.has(p.id)}" aria-label="Favorite ${esc(p.name)}">★</button></li>`; }).join("")}</ul>`).join("")
    : `<p class="quiet">${s ? "Nobody matches that search. Try a last name, a number or a position." : unit === "Favorites" ? "No favorites yet. Tap the star on any player to add one." : "Nobody is listed here right now."}</p>`);
}
const plural = (s) => (/s$/.test(s) ? s : s.replace(/man$/, "men").replace(/safety$/i, (x) => x.slice(0, -1) + "ie") + (/man$/.test(s) ? "" : "s"));

$("#tabs").addEventListener("click", (e) => { const u = e.target.dataset.unit; if (u) { unit = u; q = $("#q").value = ""; draw(); } });
$("#q").addEventListener("input", (e) => { q = e.target.value; draw(); });
$("#players").addEventListener("click", (e) => { const id = e.target.dataset?.fav; if (!id) return; favs.has(id) ? favs.delete(id) : favs.add(id); store.set(KEY, [...favs]); draw(); $(`[data-fav="${id}"]`)?.focus(); });
draw();
if (r?.coach) put("#coach", `Head coach: ${esc(r.coach)}`);

const SLOT = { WR1: "Wide receiver", WR2: "Wide receiver", WR3: "Wide receiver", LT: "Left tackle", LG: "Left guard", C: "Center", RG: "Right guard", RT: "Right tackle", QB: "Quarterback", TE: "Tight end", RB: "Running back", LDE: "Left end", LDT: "Left tackle", RDT: "Right tackle", RDE: "Right end", WLB: "Weak-side linebacker", MLB: "Middle linebacker", SLB: "Strong-side linebacker", LCB: "Left corner", RCB: "Right corner", SS: "Strong safety", FS: "Free safety", NB: "Nickel back", PK: "Kicker", P: "Punter", H: "Holder", PR: "Punt returner", KR: "Kick returner", LS: "Long snapper" };
const FIRST = ["QB", "RB", "WR1", "WR2", "WR3", "TE", "LT", "LG", "C", "RG", "RT"];
const title = (s) => (s.slots.some((x) => x.slot === "QB") ? "Offense" : s.slots.some((x) => x.slot === "PK") ? "Special teams" : "Defense");
put("#depth", depth ? [...depth].sort((a, b) => ["Offense", "Defense", "Special teams"].indexOf(title(a)) - ["Offense", "Defense", "Special teams"].indexOf(title(b))).map((s) => `<div><h3>${title(s)}</h3><dl class="depth">${[...s.slots].sort((a, b) => (FIRST.indexOf(a.slot) + 1 || 50) - (FIRST.indexOf(b.slot) + 1 || 50)).map((x) => `<div><dt>${esc(SLOT[x.slot] || x.slot)}</dt><dd>${x.players.map((p, i) => `<a href="player.html#${p.id}"${i ? "" : ' class="one"'}>${esc(p.name)}</a>`).join(", ")}</dd></div>`).join("")}</dl></div>`).join("") : unavailable("The depth chart", "https://www.espn.com/nfl/team/depth/_/name/chi", "ESPN"));
