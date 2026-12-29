/* Turns raw ESPN payloads into small, predictable objects.
   Pure functions: the browser and scripts/harvest.mjs both use them,
   so live data and saved data always have the same shape. */

/** ESPN team id */
export const BEARS = "3";

export const num = (x) => {
  if (x == null || x === "") return null;
  const n = Number(typeof x === "object" ? (x.value ?? x.displayValue) : String(x).replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
};

const NICK = { "Washington Commanders": "Commanders" };
const team = (t = {}) => ({
  id: String(t.id ?? ""),
  abbr: t.abbreviation || "TBD",
  name: t.displayName || t.location || "To be announced",
  nick: NICK[t.displayName] || t.shortDisplayName || t.nickname || t.name || "Opponent",
});

/* One game, any two teams. Works for schedule and scoreboard events. */
export function game(e) {
  const c = e?.competitions?.[0];
  if (!c) return null;
  const side = (h) => {
    const x = (c.competitors || []).find((k) => k.homeAway === h) || {};
    const overall = [].concat(x.records || x.record || []).find((r) => r.type === "total" || r.name === "overall");
    return { ...team(x.team), score: num(x.score), record: overall?.summary || overall?.displayValue || null };
  };
  const st = c.status || e.status || {};
  const state = st.type?.state || "pre";
  const home = side("home"), away = side("away");
  // ESPN sends 0-0 for games that have not started. That is not a score.
  if (state === "pre") home.score = away.score = null;
  const o = (c.odds || []).find(Boolean);
  const bc = c.broadcasts || [];
  return {
    id: String(e.id),
    date: e.date || c.date,
    timeSet: (e.timeValid ?? c.timeValid ?? true) !== false && !st.type?.isTBDFlex,
    type: Number(e.seasonType?.type ?? e.season?.type ?? 2),
    week: num(e.week?.number),
    weekName: e.week?.text || null,
    note: c.notes?.find((n) => n?.headline)?.headline || null,
    state,
    called: /POSTPONED|CANCELED/.test(st.type?.name || "") ? (st.type.description || "Postponed") : null,
    status: st.type?.shortDetail || st.type?.detail || "",
    clock: st.displayClock || "",
    period: num(st.period),
    neutral: !!c.neutralSite,
    venue: c.venue?.fullName || null,
    city: [c.venue?.address?.city, c.venue?.address?.state].filter(Boolean).join(", ") || null,
    tv: [...new Set(bc.flatMap((b) => b.names || (b.media?.shortName ? [b.media.shortName] : [])))].join(", ") || null,
    home, away,
    down: c.situation ? { text: c.situation.downDistanceText || null, ball: String(c.situation.possession || ""), red: !!c.situation.isRedZone, last: c.situation.lastPlay?.text || null } : null,
    odds: o ? odds(o) : null,
  };
}

export function odds(o) {
  const price = (x) => x?.close?.odds ?? x?.open?.odds ?? null;
  return {
    book: o.provider?.name || null,
    line: o.details || null,
    spread: num(o.spread), // always the home side
    total: num(o.overUnder),
    homeMl: price(o.moneyline?.home) ?? num(o.homeTeamOdds?.moneyLine),
    awayMl: price(o.moneyline?.away) ?? num(o.awayTeamOdds?.moneyLine),
  };
}

/* A game from the Bears' side of the ball. */
export function ours(g) {
  if (!g) return null;
  const isHome = g.home.id === BEARS;
  if (!isHome && g.away.id !== BEARS) return null;
  const us = isHome ? g.home : g.away, them = isHome ? g.away : g.home;
  const done = g.state === "post" && !g.called && us.score != null && them.score != null;
  const margin = done ? us.score - them.score : null;
  return { ...g, isHome, us, them, done, margin, result: margin == null ? null : margin > 0 ? "W" : margin < 0 ? "L" : "T" };
}

/* ESPN's default schedule only holds the current phase of the season, so
   callers pass regular season and postseason payloads together. */
export function season(...payloads) {
  const seen = new Map();
  let year = null;
  for (const p of payloads) {
    year = Math.max(year ?? 0, num(p?.season?.year) ?? num(p?.requestedSeason?.year) ?? 0) || null;
    for (const e of p?.events || []) {
      const g = game(e);
      if (g && g.type >= 2) seen.set(g.id, g);
    }
  }
  return { year, games: [...seen.values()].sort((a, b) => Date.parse(a.date) - Date.parse(b.date)) };
}

export function standings(p) {
  const divisions = [];
  for (const conf of p?.children || [])
    for (const div of conf.children || [])
      divisions.push({
        name: div.name,
        conf: conf.abbreviation || conf.name,
        teams: (div.standings?.entries || []).map((x) => {
          const s = Object.fromEntries((x.stats || []).map((k) => [k.name, k.displayValue]));
          return {
            ...team(x.team),
            w: num(s.wins) ?? 0, l: num(s.losses) ?? 0, t: num(s.ties) ?? 0,
            seed: num(s.playoffSeed), clinch: s.clincher || null,
            pf: num(s.pointsFor), pa: num(s.pointsAgainst), diff: num(s.pointDifferential ?? s.differential),
            streak: s.streak || null, div: s.divisionRecord || s["vs. Div."] || null,
            conf: s["vs. Conf."] || null, home: s.Home || null, road: s.Road || null,
          };
        }).sort((a, b) => pct(b) - pct(a) || (a.seed ?? 99) - (b.seed ?? 99)),
      });
  return divisions;
}

export const pct = (t) => { const n = t.w + t.l + t.t; return n ? (t.w + t.t / 2) / n : 0; };

/* League-wide stories are tagged with every team. A Bears story names few. */
function aboutBears(a) {
  const teams = new Set((a.categories || []).filter((c) => c.type === "team" && c.teamId != null).map((c) => String(c.teamId)));
  return teams.has(BEARS) && teams.size <= 3;
}
export function news(p) {
  return (p?.articles || []).filter((a) => a.headline && a.links?.web?.href).map((a) => ({
    title: a.headline, text: a.description || null, url: a.links.web.href, at: a.published,
    source: "ESPN", bears: aboutBears(a), by: a.byline || null, kind: a.type || null,
    img: (a.images || []).find((i) => i.type === "header" && i.url)?.url || a.images?.[0]?.url || null,
  }));
}

/* Injury wire text is sometimes a bare "out". Only real sentences are kept. */
const sentence = (s) => (s && s.trim().split(/\s+/).length > 4 ? s.trim() : null);

export function injuries(p) {
  const t = (p?.injuries || []).find((x) => String(x.id) === BEARS || x.displayName === "Chicago Bears");
  return (t?.injuries || []).map((i) => ({
    id: String(i.athlete?.links?.[0]?.href?.match(/id\/(\d+)/)?.[1] || i.athlete?.id || ""),
    name: i.athlete?.displayName, pos: i.athlete?.position?.abbreviation || "",
    status: i.status || "Unknown",
    part: i.details?.type && !/not specified|undisclosed/i.test(i.details.type) ? i.details.type : null,
    back: i.details?.returnDate || null,
    note: sentence(i.shortComment), more: sentence(i.longComment), at: i.date,
  }));
}

/* 0 healthy … 4 will not play. Unknown wording is never called healthy. */
export function severity(status) {
  const s = String(status || "").toLowerCase();
  if (/^active$|probable|full/.test(s)) return 0;
  if (/day|dtd/.test(s)) return 1;
  if (/question/.test(s)) return 2;
  if (/doubt/.test(s)) return 3;
  if (/out|reserve|\bir\b|pup|unable|suspen|inactive|non-football|nfi/.test(s)) return 4;
  return 2;
}

export function roster(p, depth) {
  const order = depthOrder(depth);
  const groups = { offense: "Offense", defense: "Defense", specialTeam: "Special teams", injuredReserveOrOut: "Reserve", practiceSquad: "Practice squad", suspended: "Reserve" };
  const players = (p?.athletes || []).flatMap((g) => (g.items || []).map((a) => ({
    id: String(a.id), name: a.displayName, first: a.firstName, last: a.lastName,
    no: a.jersey ?? null, pos: a.position?.abbreviation || "", posName: a.position?.displayName || "",
    group: groups[g.position] || "Roster",
    unit: { Offense: "Offense", Defense: "Defense", "Special Teams": "Special teams" }[a.position?.parent?.displayName] || groups[g.position],
    age: num(a.age), ht: a.displayHeight || null, wt: a.displayWeight || null,
    exp: num(a.experience?.years), college: a.college?.name || null,
    from: [a.birthPlace?.city, a.birthPlace?.state || a.birthPlace?.country].filter(Boolean).join(", ") || null,
    born: a.dateOfBirth?.slice(0, 10) || null,
    depth: order.get(String(a.id)) || null,
  })));
  const coach = p?.coach?.[0];
  return { players, coach: coach ? `${coach.firstName} ${coach.lastName}` : null };
}

function depthOrder(p) {
  const out = new Map();
  for (const set of p?.depthchart || [])
    for (const [slot, v] of Object.entries(set.positions || {}))
      (v.athletes || []).forEach((a, i) => {
        const id = String(a.id), prev = out.get(id);
        if (!prev || i + 1 < prev.rank) out.set(id, { slot: slot.toUpperCase(), rank: i + 1 });
      });
  return out;
}

export function depthChart(p) {
  return (p?.depthchart || []).map((s) => ({
    name: s.name,
    slots: Object.entries(s.positions || {}).map(([slot, v]) => ({
      slot: slot.toUpperCase(),
      players: (v.athletes || []).map((a) => ({ id: String(a.id), name: a.displayName })),
    })),
  }));
}

export function teamStats(p) {
  const flat = (cats) => {
    const o = {};
    for (const c of cats || []) for (const s of c.stats || []) o[`${c.name}.${s.name}`] ??= s.displayValue;
    return o;
  };
  return { us: flat(p?.results?.stats?.categories), them: flat(p?.results?.opponent) };
}

const CATS = ["passing", "rushing", "receiving", "defensive", "interceptions", "kicking", "punting", "kickReturns", "puntReturns"];

/* Everything a game page needs, a few KB instead of ESPN's ~500 KB. */
export function summary(p) {
  const h = p?.header;
  if (!h?.competitions?.[0]) return null;
  const c = h.competitions[0];
  const g = game({ id: h.id, date: c.date, season: h.season, week: { number: h.week }, timeValid: h.timeValid,
    competitions: [{ ...c, venue: p.gameInfo?.venue, situation: p.situation && { ...p.situation } }] });
  const lines = (side) => (c.competitors.find((x) => x.homeAway === side)?.linescores || []).map((l) => num(l.displayValue ?? l.value));
  const usHome = g.home.id === BEARS;
  const wpAll = (p.winprobability || []).map((w) => (usHome ? w.homeWinPercentage : 1 - w.homeWinPercentage - (w.tiePercentage || 0)));
  const step = Math.max(1, Math.ceil(wpAll.length / 90));
  const wp = wpAll.filter((_, i) => i % step === 0 || i === wpAll.length - 1).map((x) => Math.round(x * 1000) / 10);
  const stat = (side) => Object.fromEntries(((p.boxscore?.teams || []).find((t) => t.homeAway === side)?.statistics || []).map((s) => [s.name, s.displayValue]));
  const drives = [...(p.drives?.previous || [])];
  const pc = (p.pickcenter || []).find(Boolean);
  return {
    game: { ...g, odds: pc ? odds(pc) : g.odds }, // the header copy is often missing the spread
    lines: { home: lines("home"), away: lines("away") },
    crowd: num(p.gameInfo?.attendance) || null,
    recap: p.article?.headline ? { title: p.article.headline, text: (p.article.description || "").replace(/^\s*[—–-]\s*/, ""), url: p.article.links?.web?.href?.replace(/^http:/, "https:") || null } : null,
    wp,
    plays: (p.scoringPlays || []).map((s) => ({ q: s.period?.number, clock: s.clock?.displayValue, team: String(s.team?.id), kind: s.scoringType?.abbreviation || s.type?.abbreviation || "", text: s.text, home: s.homeScore, away: s.awayScore })),
    drives: drives.map((d) => ({ team: String(teamIdFor(d.team, g)), result: d.displayResult || d.result || "", yards: num(d.yards), plays: num(d.offensivePlays), time: d.timeElapsed?.displayValue || null, q: d.start?.period?.number, from: d.start?.text || null, score: !!d.isScore })),
    stats: { home: stat("home"), away: stat("away") },
    box: (p.boxscore?.players || []).map((t) => ({
      team: String(t.team?.id),
      cats: Object.fromEntries((t.statistics || []).filter((s) => CATS.includes(s.name) && s.athletes?.length).map((s) => [s.name, {
        keys: s.keys, rows: s.athletes.map((a) => ({ id: String(a.athlete?.id), name: a.athlete?.displayName, v: a.stats })),
      }])),
    })),
  };
}
const teamIdFor = (t, g) => t?.id ?? [g.home, g.away].find((x) => x.abbr === t?.abbreviation)?.id ?? "";

/* Adds up every completed game into season totals and game logs. */
export function playerTotals(summaries) {
  const P = new Map();
  for (const s of summaries) {
    const g = ours(s.game);
    if (!g?.done) continue;
    for (const [cat, t] of Object.entries(s.box.find((b) => b.team === BEARS)?.cats || {})) {
      for (const r of t.rows) {
        if (!P.has(r.id)) P.set(r.id, { id: r.id, name: r.name, cats: {}, log: {} });
        const p = P.get(r.id);
        p.name = r.name;
        const line = {};
        t.keys.forEach((k, i) => {
          const ks = k.split(/[/-](?=[a-z])/), vs = String(r.v[i] ?? "").split(ks.length > 1 ? /[/-]/ : /$^/);
          ks.forEach((kk, j) => { const v = num(vs[j]); if (v != null) line[kk] = v; });
        });
        const tot = (p.cats[cat] ??= { g: 0 });
        tot.g++;
        for (const [k, v] of Object.entries(line)) {
          if (/^(yardsPer|grossAvg|fieldGoalPct|adjQBR|QBRating)/.test(k)) continue;
          tot[k] = /^long/.test(k) ? Math.max(tot[k] ?? -99, v) : Math.round(((tot[k] ?? 0) + v) * 10) / 10;
        }
        (p.log[g.id] ??= {})[cat] = line;
      }
    }
  }
  return [...P.values()];
}

/* The Bears' path as prediction markets see it, in the order it happens. */
const ROAD = [
  [/win the \d{4} NFC North/i, "Win the NFC North"],
  [/be the NFC #1 seed/i, "Earn the NFC's No. 1 seed"],
  [/make the \d{4} NFL Playoffs/i, "Make the playoffs"],
  [/advance to the Divisional Round/i, "Reach the divisional round"],
  [/advance to the NFC Championship/i, "Reach the NFC title game"],
  [/win the \d{4} NFL NFC Championship/i, "Win the NFC"],
  [/win the \d{4} NFL league championship|win Super Bowl/i, "Win the Super Bowl"],
];
export function markets(events) {
  const out = [];
  for (const e of events || [])
    for (const m of e.markets || []) {
      if (!/Bears/.test(m.question || "") || m.closed) continue;
      const i = ROAD.findIndex(([re]) => re.test(m.question));
      let p; try { p = Number(JSON.parse(m.outcomePrices)[0]); } catch { continue; }
      if (i < 0 || !(p >= 0 && p <= 1) || !(Number(m.volume) >= 50)) continue;
      out.push({ i, label: ROAD[i][1], chance: Math.round(p * 1000) / 10, volume: Math.round(Number(m.volume)), url: `https://polymarket.com/event/${e.slug}` });
    }
  return out.sort((a, b) => a.i - b.i).map(({ i, ...m }) => m);
}

export function forecast(p) {
  return (p?.properties?.periods || []).map((x) => ({
    t: x.startTime, f: x.temperature, mph: num(String(x.windSpeed).match(/\d+(?!.*\d)/)?.[0]) ?? 0,
    dir: x.windDirection, sky: x.shortForecast, wet: x.probabilityOfPrecipitation?.value ?? 0,
  }));
}

export const week = (p) => ({ week: num(p?.week?.number), type: num(p?.season?.type ?? p?.leagues?.[0]?.season?.type?.type), games: (p?.events || []).map(game).filter(Boolean) });
