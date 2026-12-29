/* What the numbers mean for a Bears fan. Pure functions, no DOM. */
import { ours, pct } from "./normalize.js";

const HOUR = 36e5;
export const bearsGames = (season) => (season?.games || []).map(ours).filter(Boolean);

export function record(games, type = 2) {
  const r = { w: 0, l: 0, t: 0, pf: 0, pa: 0, n: 0 };
  for (const g of games) if (g.done && g.type === type) {
    r[g.result.toLowerCase()]++; r.pf += g.us.score; r.pa += g.them.score; r.n++;
  }
  return { ...r, text: recordText(r) };
}
export const recordText = (r) => `${r.w}-${r.l}${r.t ? `-${r.t}` : ""}`;

/* The game the front page is about: live now, just finished, or next. */
export function focus(games, now = Date.now()) {
  const live = games.find((g) => g.state === "in");
  if (live) return { mode: "live", g: live };
  const last = games.filter((g) => g.done).at(-1);
  if (last && now - Date.parse(last.date) < 20 * HOUR) return { mode: "final", g: last };
  const next = upcoming(games, now)[0];
  if (next) return { mode: "next", g: next };
  return last ? { mode: "over", g: last } : { mode: "none", g: null };
}
/* A game whose kickoff is long gone but still says "scheduled" is old data. */
export const upcoming = (games, now = Date.now()) =>
  games.filter((g) => g.state === "pre" && !g.called && Date.parse(g.date) > now - 5 * HOUR);

const value = (t) => t.w + t.t / 2;
export const gamesBack = (a, b) => (a.w - b.w + (b.l - a.l)) / 2;

/* Would beating `next` settle the division, whatever else happens?
   True only when no rival can finish ahead, and any rival who could still
   tie has lost every game of the season series. Regular season only. */
export function winsNorth(next, games, north, seasonGames = 17) {
  if (!next || next.type !== 2 || !north) return false;
  const chi = north.find((t) => t.abbr === "CHI");
  if (!chi || /[yz*]/.test(chi.clinch || "")) return false;
  const floor = value(chi) + 1;
  return north.filter((t) => t !== chi).every((r) => {
    const facesUs = next.them.id === r.id ? 1 : 0;
    const left = seasonGames - (r.w + r.l + r.t) - facesUs;
    const ceiling = value(r) + Math.max(0, left);
    if (ceiling < floor) return true;
    if (ceiling > floor) return false;
    const series = games.filter((g) => g.type === 2 && g.them.id === r.id && g.id !== next.id);
    return series.length > 0 && series.every((g) => g.result === "W");
  });
}

const CLINCH = { "*": "Clinched the No. 1 seed", z: "Clinched the division", y: "Clinched the division", x: "Clinched a playoff spot", e: "Eliminated" };
export const clinchText = (c) => CLINCH[c] || null;

export function northLine(north) {
  const chi = north?.find((t) => t.abbr === "CHI");
  if (!chi) return null;
  if (chi.clinch && /[yz*]/.test(chi.clinch)) return "The Bears have won the North.";
  const rival = north.filter((t) => t !== chi).sort((a, b) => pct(b) - pct(a))[0];
  const gb = gamesBack(chi, rival);
  if (gb === 0) return `The Bears and ${rival.nick} are level at the top.`;
  const n = Math.abs(gb), d = n === 0.5 ? "half a game" : n % 1 ? `${Math.floor(n)}½ games` : n === 1 ? "one game" : `${n} games`;
  return gb > 0 ? `The Bears lead the ${rival.nick} by ${d}.` : `The Bears trail the ${rival.nick} by ${d}.`;
}

export const conference = (divs, conf = "NFC") =>
  (divs || []).filter((d) => d.conf === conf || d.name.startsWith(conf)).flatMap((d) => d.teams.map((t) => ({ ...t, division: d.name })))
    .sort((a, b) => (a.seed ?? 99) - (b.seed ?? 99));

/* Cold Front Index, 0 to 100: how much the weather will feel like Bears weather.
   Up to 75 points for wind chill (65°F and up scores none), 15 for wind, 10 for snow. */
export function windChill(f, mph) {
  if (f > 50 || mph <= 3) return f;
  const v = mph ** 0.16;
  return Math.round(35.74 + 0.6215 * f - 35.75 * v + 0.4275 * f * v);
}
export function frontIndex({ f, mph = 0, sky = "" }) {
  const feels = windChill(f, mph);
  const cold = Math.min(1, Math.max(0, (65 - feels) / 65)) * 75;
  const score = Math.round(cold + Math.min(1, mph / 30) * 15 + (/snow|blizzard|flurr/i.test(sky) ? 10 : 0));
  const label = score >= 75 ? "Deep freeze" : score >= 50 ? "Bear weather" : score >= 25 ? "Brisk" : "Mild";
  return { score, label, feels };
}
/* Forecast for the hour of kickoff, or null when it is too far out. */
export function kickoffWeather(g, hours) {
  if (!g?.timeSet || g.venue !== "Soldier Field") return null;
  const t = Date.parse(g.date);
  const h = (hours || []).find((x) => t >= Date.parse(x.t) && t < Date.parse(x.t) + HOUR);
  return h ? { ...h, ...frontIndex(h) } : null;
}
export const nowWeather = (hours, now = Date.now()) => {
  const h = (hours || []).find((x) => now >= Date.parse(x.t) && now < Date.parse(x.t) + HOUR);
  return h ? { ...h, ...frontIndex(h) } : null;
};

/* A fan's saved score against the real one. */
export function pickVerdict(pick, g) {
  if (!pick || !g?.done) return null;
  const a = Number(pick.bears), b = Number(pick.other);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  if (a === g.us.score && b === g.them.score) return "You called it exactly.";
  const right = Math.sign(a - b) === Math.sign(g.margin);
  const off = Math.abs(a - b - g.margin);
  return right ? `Right result. You missed the margin by ${off}.` : "Wrong result. The Bears had other plans.";
}
