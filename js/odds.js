/* THE COLD FRONT — odds: league wire, Polymarket, The Odds API (optional key) */
"use strict";

(function () {
  const KEY_LS = "cf.oddskey";
  // v1.43.0 — .cf-enter on the wire board only at first paint; the 60s refresh re-renders stay instant
  let wireEntered = false;
  // v1.43.0 — .cf-enter on the Polymarket board only at first paint; the 60s refresh re-renders stay instant
  let polyEntered = false;
  /* v1.205.0 — a refresh keeps the boards. This page was the
     failure-overwrite half of the blank-on-refresh class's last
     stand alongside the Games page (flagged as the next sweep in
     v1.204.0): both boards auto-refresh every 60 s (and on the
     manual button, through refreshOdds), neither loader blanks
     at entry, but a beat whose feed stayed down past every
     fallback (the API layer answers from the device snapshot
     before throwing, so the overwrite needs a total outage)
     replaced the good paint with an unavailable state — the wire
     line a fan was reading became "No league-wire line right
     now" and the market cards became "Polymarket didn't
     answer". The family line holds here too (roster page first;
     stats v1.202.0, news/injuries/practice/highlights v1.203.0,
     home v1.204.0, games v1.205.0): a failed refresh keeps the
     last good paint and admits it on the panel's pill ("Refresh
     unavailable · previous view"). Each flag below records that
     its board has painted a definitive answer; a source that
     ANSWERED — even with an honest empty (the wire feed answered
     with no lines for this game; Polymarket answered with no
     Bears markets) — still repaints, and that empty becomes the
     board a later total outage keeps. Cleared with a reason:
     loadFullBoard (explicit key submission into an initially
     empty board, not a refresh — cleared in v1.203.0). */
  let wirePainted = false; // loadWireOdds painted a definitive board
  let polyPainted = false; // loadPoly painted a definitive board
  // v1.49.0 — previous Polymarket prices per market (event slug + question),
  // so the next render can flag line movement with ▲/▼ chips
  // v1.198.0 — the baseline survives the visit. Until now polyPrev lived
  // only in this page's memory: the legend and the chip both promise
  // movement "since your last check", but a reload — every real check —
  // wiped the baseline, so a first paint could never carry a chip and
  // the promise only held if a price happened to move during the 60s
  // auto-refresh while the tab sat open. The baseline now persists on
  // the device (cf.polyPrev, the same device-local pattern as the
  // roster favorites and the injury snapshot): a returning fan's first
  // paint compares against the prices they actually last saw. Storage
  // denied or corrupt degrades to the old in-memory behaviour exactly.
  const POLY_PREV_LS = "cf.polyPrev";
  const polyPrev = {};
  try {
    const savedPoly = JSON.parse(localStorage.getItem(POLY_PREV_LS) || "{}");
    if (savedPoly && typeof savedPoly === "object" && !Array.isArray(savedPoly)) {
      Object.keys(savedPoly).forEach((k) => {
        const v = Number(savedPoly[k]);
        if (Number.isFinite(v) && v >= 0 && v <= 1) polyPrev[k] = v;
      });
    }
  } catch (e) { /* storage unavailable — in-memory only, as before */ }
  // Persist the baseline, pruned to the markets this render saw so a
  // resolved market's prices don't linger on the device forever.
  const polyPrevSave = (seen) => {
    Object.keys(polyPrev).forEach((k) => { if (!seen.has(k)) delete polyPrev[k]; });
    try { localStorage.setItem(POLY_PREV_LS, JSON.stringify(polyPrev)); } catch (e) { /* ignore */ }
  };
  // v1.86.0 — Polymarket volumes are dollars; show them that way. The bare
  // CF.fmt printed the raw float (268.18067599999995 -> "268.2"), which reads
  // like a share count sitting next to compact K/M figures. Whole dollars
  // under 1K, compact K/M above, "$" prefix everywhere: $268, $6.7K, $1.8M.
  // v1.108.0 — strip the useless ".0" from the compact form: "$63.0K" -> "$63K".
  const fmtPolyVol = (v) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return "—";
    const compact = (d, suf) => (n / d).toFixed(n % d === 0 ? 0 : 1).replace(/\.0$/, "") + suf;
    // v1.231.0 — graduate on ROUNDING, not just on size (the CF.fmt twin
    // in common.js): the unit thresholds used to sit at exactly 1e6/1e3,
    // but one-decimal rounding reaches the next unit early — a market
    // with $999,999 of volume painted "Vol $1000K" on its card, and a
    // billion-dollar market would have worn "$1000M". From 999950 the
    // figure already rounds to the next unit, so it takes it.
    if (Math.abs(n) >= 999950000) return "$" + compact(1e9, "B");
    if (Math.abs(n) >= 999950) return "$" + compact(1e6, "M");
    // v1.236.0 — the lowest rung graduates on rounding too (the
    // CF.fmt twin in common.js): the plain band rounds to whole
    // dollars, so from $999.50 it reaches $1000 — a market with
    // $999.60 of volume painted "Vol $1000" while $1000 itself
    // painted "Vol $1K" (probe cf-probe-236.cjs).
    if (Math.abs(n) >= 999.5) return "$" + compact(1e3, "K");
    return "$" + Math.round(n);
  };

  /* v1.108.0 — binary completion for the Polymarket board. The feed sometimes
     ships only one side of a binary market (e.g. prices ["","0.7475"] -> yes
     null, no 0.7475 after api.js's valid() clamps), and the old render path
     then dropped the missing chip entirely. When a market has exactly the two
     Yes/No outcomes and exactly ONE of yes/no is present and finite, derive
     the missing side as (1 - present). Never derive when both are missing or
     the market isn't binary. */
  const looksBinary = (lbl) => /^(yes|no)$/i.test(String(lbl || "").trim());
  function completeBinary(m) {
    const yOk = Number.isFinite(m.yes), nOk = Number.isFinite(m.no);
    if (yOk === nOk) return m; // both present, or both missing — nothing to do
    if (!(looksBinary(m.yesLabel) && looksBinary(m.noLabel))) return m;
    const out = Object.assign({}, m);
    if (yOk) out.no = 1 - m.yes; else out.yes = 1 - m.no;
    return out;
  }

  /* ---------- 1) league-wire line for the next Bears game ---------- */
  async function loadWireOdds() {
    const pill = CF.$("#odds-pill");
    const box = CF.$("#odds-board");
    pill.textContent = "checking…";
    let nextGame = null, gameId = null, gameName = "";
    try {
      const sc = await CF.API.getSchedule();
      nextGame = CF.API.nextBearsGameFromSchedule(sc.data);
      if (!nextGame) throw new Error("no next game in log");
      gameName = (nextGame.home ? "vs " : "@ ") + nextGame.opp + " · " + CF.fmtDate(nextGame.date);
      gameId = nextGame.id;
    } catch (e) {
      // try today's scoreboard for a live game id
      try {
        const sb = await CF.API.getScoreboard();
        const g = CF.API.bearsGameFromScoreboard(sb.data);
        /* v1.115.0 — a stale "pre" scoreboard game (kickoff past the 6h grace
           window) is last night's news, not a fallback identity for the odds
           board — the same guard the hero and week clock use. */
        if (g && !CF.API.preGameKickoffStale(g) && (g.home.abbr === "CHI" || g.away.abbr === "CHI")) {
          gameId = g.id;
          gameName = g.name + " · " + CF.fmtDate(g.date);
          nextGame = g;
        }
      } catch (e2) { /* nothing */ }
    }

    let oddsAnswered = false; // v1.205.0 — the odds feed answered (vs threw)
    try {
      const r = await CF.API.getOdds(nextGame?.date ? CF.dateInput(nextGame.date) : null);
      oddsAnswered = true;
      const line = CF.API.oddsForGame(r.data, gameId);
      if (!line || !line.lines.length) throw new Error("no lines");
      pill.className = "pill ok";
      // v1.94.0 — the pill names the source AND when it was last read.
      // v1.127.0 — the stamp wears the data's own age (a saved snapshot
      // stops claiming "1s ago" for days-old numbers).
      CF.freshStamp(pill, (r.source === "live" ? "live" : "snapshot") + " · " + gameName, CF.dataEpoch(r));
      const side = bearsSideOf(nextGame);
      // v1.108.0 — "BEST" is a comparison: with a single book on the board
      // there's nothing to compare against, so the best-strip and the per-row
      // BEST chips stand down instead of stating the obvious.
      const multiBook = new Set((line.lines || []).map((l) => l.book).filter(Boolean)).size > 1;
      const best = side && multiBook ? bestBearsPrices(line.lines, side) : null;
      // v1.243.0 — a one-sided spread still paints. The gate below
      // used to require the HOME side, so a book that shipped only
      // the away line (the ESPN payload omits the other side, the
      // one-sided shape v1.242.0 met on the moneyline) lost its
      // spread rows entirely — the card showed total and ML while
      // a real line sat in the payload (probe cf-probe-243.cjs:
      // pre-fix the one-sided book painted no Spread rows).
      // spreadRow already paints a missing side as the neutral
      // dash, so the row now paints when EITHER side arrived.
      box.innerHTML = (best ? bestStrip(best, line.lines, !wireEntered) : "") + line.lines.map((l, i) =>
        '<div class="odds-card' + (wireEntered ? "" : " cf-enter") + '" style="--ni:' + Math.min(i, 12) + '">' +
        '<span class="book">' + CF.esc(l.book) + "</span>" +
        (l.spread && (l.spread.home != null || l.spread.away != null) ? spreadRow(l, side, best, i) : "") +
        (l.total != null ? totalRow(l, best, i) : "") +
        (l.ml ? mlRow(l, side, best, i) : "") +
        (l.url ? '<a href="' + CF.esc(CF.safeURL(l.url)) + '" target="_blank" rel="noopener" style="font-size:12px">details ↗</a>' : "") +
        "</div>"
      ).join("");
      wireEntered = true;
      wirePainted = true; // v1.205.0 — real lines are on the board now
    } catch (e) {
      /* v1.205.0 — a beat whose odds feed never answered keeps
         the board already on the page; a feed that answered with
         no lines paints the honest empty below, and that empty
         becomes the definitive paint a later outage keeps. */
      if (!oddsAnswered && wirePainted) {
        pill.className = "pill sample";
        pill.textContent = "Refresh unavailable · previous view";
        return;
      }
      if (oddsAnswered) wirePainted = true;
      pill.className = "pill sample";
      pill.textContent = "wire line unavailable";
      box.innerHTML =
        '<div class="empty"><div class="big">🎲</div>No league-wire line right now' +
        (nextGame ? " (next game: " + CF.esc(gameName) + ")" : "") + ".<br>" +
        'The Polymarket board below usually still works, and the full-board box takes any <a href="https://the-odds-api.com" target="_blank" rel="noopener">The Odds API</a> key.' +
        '<div class="empty-cta"><a class="btn small" href="https://sportsbook.draftkings.com/sportsbook/nfl" target="_blank" rel="noopener">Sportsbooks ↗</a></div></div>';    }
  }

  /* Best-price finder: which book has the friendliest number for the Bears
     on each market? Best spread = largest line value (fewer points to cover
     for a favorite, more points for a dog); best ML = largest price;
     best Over = lowest total; best Under = highest total. */
  function bearsSideOf(g) {
    if (!g) return null;
    if (typeof g.home === "boolean") return g.home ? "home" : "away";
    if (g.home && g.home.abbr === "CHI") return "home";
    if (g.away && g.away.abbr === "CHI") return "away";
    return null;
  }
  function bestBearsPrices(lines, side) {
    const num = (v) => (v == null || v === "" ? null : Number(v));
    const spreads = [], mls = [], totals = [];
    lines.forEach((l, i) => {
      const sp = num(l.spread && l.spread[side]);
      const mlp = num(l.ml && l.ml[side]);
      const tot = num(l.total);
      if (sp != null && Number.isFinite(sp)) spreads.push({v: sp, book: l.book, i});
      if (mlp != null && Number.isFinite(mlp)) mls.push({v: mlp, book: l.book, i});
      if (tot != null && Number.isFinite(tot)) totals.push({v: tot, book: l.book, i});
    });
    const pick = (arr, better) => (arr.length ? arr.reduce((a, b) => (better(b.v, a.v) ? b : a)) : null);
    return {
      spread: pick(spreads, (b, a) => b > a),
      ml: pick(mls, (b, a) => b > a),
      over: pick(totals, (b, a) => b < a),
      under: pick(totals, (b, a) => b > a),
    };
  }
  function bestChip(label) {
    return '<span class="best-chip" title="Best Bears price on this board">' + label + "</span>";
  }
  const fmtSigned = (v) => (v > 0 ? "+" : "") + v;
  /* v1.241.0 — a level spread speaks pick'em. A spread of 0 is a real
     line (the books are split down the middle), but every paint of it
     read as no line at all: the wire rows and the best-price strip
     showed "Spread 0", the full board's Spread cell showed "0", and
     the row wore the green "pos" class, claiming an underdog-value
     side that does not exist in a pick'em. fmtSpread is the one voice
     for a spread value: 0 paints "PK" (the word every book and sports
     page uses), and every nonzero line paints exactly as fmtSigned
     always has. The desk/pulse bits on home/games carry the same word
     for their Spread bit. */
  const fmtSpread = (v) => (Number(v) === 0 ? "PK" : fmtSigned(v));
  function isBest(pick, l, i, v) {
    return pick && i === pick.i && Number(v) === pick.v;
  }
  function bestStrip(best, lines, enter) {
    const parts = [];
    if (best.spread) parts.push("Spread " + fmtSpread(best.spread.v) + " @ " + best.spread.book);
    if (best.ml) parts.push("ML " + fmtSigned(best.ml.v) + " @ " + best.ml.book);
    if (best.over && best.under && best.over.v === best.under.v) parts.push("O/U " + best.over.v + " @ " + best.over.book);
    else {
      if (best.over) parts.push("Over " + best.over.v + " @ " + best.over.book);
      if (best.under) parts.push("Under " + best.under.v + " @ " + best.under.book);
    }
    if (!parts.length) return "";
    return '<div class="best-strip' + (enter ? " cf-enter" : "") + '" role="note"><span class="best-strip-hed">🐻 Best Bears prices</span>' +
      "<span>across " + lines.length + " " + (lines.length === 1 ? "book" : "books") + ":</span> " +
      "<b>" + parts.map(CF.esc).join("</b> · <b>") + "</b></div>";
  }
  function spreadRow(l, side, best, i) {
    const row = (key, label) => {
      const v = l.spread[key];
      const win = best && key === side && v != null && isBest(best.spread, l, i, v);
      return '<div class="odds-row"><span>Spread (' + label + ')</span><b class="' +
        (v == null || Number(v) === 0 ? "" : (Number(v) < 0 ? "neg" : "pos")) + (win ? " best" : "") + '">' +
        CF.esc(v == null ? "—" : fmtSpread(Number(v))) + (win ? bestChip("BEST") : "") + "</b></div>";
    };
    return row("home", "home") + row("away", "away");
  }
  function totalRow(l, best, i) {
    const v = Number(l.total);
    const over = best && isBest(best.over, l, i, v);
    const under = best && isBest(best.under, l, i, v);
    const chips = over && under ? bestChip("BEST O/U") : (over ? bestChip("BEST OVER") : (under ? bestChip("BEST UNDER") : ""));
    return '<div class="odds-row"><span>Total (O/U)</span><b class="' + ((over || under) ? "best" : "") + '">' +
      CF.esc(l.total) + chips + "</b></div>";
  }
  /* v1.242.0 — a missing moneyline wears no value color. When a
     book ships only one side of the moneyline (the feed omits the
     other), mlRow painted the honest "—" for the missing side but
     dressed it in the green "pos" class: the class was chosen by
     String(v).startsWith("-"), and String(null) does not start with
     "-", so "no price" fell through to the underdog-value green —
     the same false claim spreadRow's level line made before
     v1.241.0 taught it to wear neither color (probe
     cf-probe-242.cjs: pre-fix ML (away) "—" class "pos"; the priced
     sides byte-identical). A missing side now wears neither class;
     every real price keeps its sign color exactly as before. */
  function mlRow(l, side, best, i) {
    const row = (key, label) => {
      const v = l.ml[key];
      const win = best && key === side && v != null && isBest(best.ml, l, i, v);
      const shown = v == null ? "—" : fmtSigned(Number(v));
      return '<div class="odds-row"><span>ML (' + label + ')</span><b class="' +
        (v == null ? "" : (Number(v) < 0 ? "neg" : "pos")) + (win ? " best" : "") + '">' +
        CF.esc(shown) + (win ? bestChip("BEST") : "") + "</b></div>";
    };
    return row("home", "home") + row("away", "away");
  }

  /* ---------- 2) Polymarket ---------- */
  async function loadPoly() {
    const box = CF.$("#poly-board");
    const pill = CF.$("#poly-pill");
    // v1.95.0 — the Polymarket pill joins the wire pill in saying "checking…"
    // while the fetch is in flight; the success path restores the real label
    // and the empty/error branches restore honest plain ones.
    if (pill) pill.textContent = "checking…";
    try {
      const events = await CF.API.getPolymarket(100);
      const bears = CF.API.polymarketBears(events);
      if (!bears.length) {
        box.innerHTML = '<div class="empty"><div class="big">🔮</div>No Bears markets found in the current feed. <a href="https://polymarket.com/nfl" target="_blank" rel="noopener">Browse all NFL markets ↗</a></div>';
        if (pill) pill.textContent = "Polymarket · no Bears markets";
        polyPainted = true; // v1.205.0 — the feed answered; this empty is the definitive paint
        return;
      }
      let n = 0; // per-card stagger index for the first-paint entrance
      // v1.94.0 — the Polymarket header carries its own freshness stamp.
      CF.freshStamp(CF.$("#poly-pill"), "Polymarket · live", Date.now());
      // v1.198.0 — keys this render sees, so the persisted baseline can
      // be pruned to live markets once the paint lands.
      const polySeen = new Set();
      box.innerHTML = bears.slice(0, 8).map((ev) => {
        const kpre = (ev.slug || ev.url || ev.title) + "::";
        return (ev.markets || []).map((m0) => {
          // v1.49.0 — line-movement chips vs the previous render (tracked on
          // the RAW feed values, so the chips report real feed movement even
          // when a side had to be derived for display below).
          const kY = kpre + m0.question + "::yes", kN = kpre + m0.question + "::no";
          polySeen.add(kY); polySeen.add(kN);
          const yesChip = CF.polyMoveChip(polyPrev[kY], m0.yes);
          const noChip = CF.polyMoveChip(polyPrev[kN], m0.no);
          polyPrev[kY] = m0.yes; polyPrev[kN] = m0.no;
          // v1.108.0 — complete a binary market before rendering, so both
          // chips always render when at least one side arrived.
          const m = completeBinary(m0);
          // v1.108.0 — cent prices: yes rounds normally; when both sides are
          // present the no side is 100 - yes so the pair always sums to 100
          // (fixes "Yes 51¢ / No 50¢" -> 101%). A lone side (non-binary)
          // rounds on its own.
          const yesCents = Number.isFinite(m.yes) ? Math.round(m.yes * 100) : null;
          const noCents = (yesCents != null && Number.isFinite(m.no))
            ? 100 - yesCents
            : (Number.isFinite(m.no) ? Math.round(m.no * 100) : null);
          // Implied-probability bar: a single fill against the track — the
          // convention every prediction-market fan already reads (Polymarket
          // and Kalshi both fill to the yes price). The old two-segment strip
          // (green yes sliver + full-width no bar) read as a broken visual at
          // the extreme leans that are normal in these markets; the fill plus
          // a 50/50 reference tick keeps the crowd's lean readable at any
          // price, next to the cent prices.
          // v1.108.0 — the alt text derives from the SAME rounded cent values
          // the chips use, so they can never disagree.
          const bar = yesCents != null
            ? '<span class="poly-bar" role="img" aria-label="Implied probability: ' + yesCents + "% yes, " + (100 - yesCents) + '% no">' +
              '<i class="fill" style="width:' + Math.max(0, Math.min(100, yesCents)) + '%"></i></span>'
            : "";
          return '<div class="poly-card' + (polyEntered ? "" : " cf-enter") + '" style="--ni:' + Math.min(n++, 12) + '">' +
          '<span class="q">' + CF.esc(m.question) + "</span>" +
          '<span class="pr">' +
          (yesCents != null ? '<span class="poly-price yes" title="implied ' + yesCents + '%">' + CF.esc(m.yesLabel) + ' ' + yesCents + "¢" + yesChip + "</span>" : "") +
          (noCents != null ? '<span class="poly-price no" title="implied ' + noCents + '%">' + CF.esc(m.noLabel) + ' ' + noCents + "¢" + noChip + "</span>" : "") +
          "</span>" +
          bar +
          '<span class="sub">' +
          (m.volume != null ? "Vol " + fmtPolyVol(m.volume) : "") +
          (m.endDate ? " · ends " + CF.fmtDate(m.endDate, { year: "numeric" }) : "") +
          ' · <a href="' + CF.esc(CF.safeURL(m.url)) + '" target="_blank" rel="noopener">market ↗</a>' +
          "</span></div>";
        }).join("");
      }).join("");
      // v1.198.0 — this paint becomes the next visit's "last check".
      polyPrevSave(polySeen);
      polyEntered = true;
      polyPainted = true; // v1.205.0 — real markets are on the board now
    } catch (e) {
      /* v1.205.0 — a missed refresh keeps the markets already on
         the board; the didn't-answer paint is a first-paint
         state. The pill carries the admission (loadPoly manages
         this pill's text, never its class). */
      if (polyPainted) {
        if (pill) pill.textContent = "Refresh unavailable · previous view";
        return;
      }
      box.innerHTML = '<div class="empty"><div class="big">🔮</div>Polymarket didn\'t answer from this network. <a href="https://polymarket.com/nfl" target="_blank" rel="noopener">polymarket.com/nfl ↗</a></div>';
      // v1.95.0 — stop saying "checking…" when the feed already said no.
      if (pill) pill.textContent = "Polymarket · unavailable";
    }
  }

  /* ---------- 3) The Odds API (optional) ---------- */
  function loadStoredKey() {
    try {
      const k = localStorage.getItem(KEY_LS);
      if (k) CF.$("#odds-key").value = k;
    } catch (e) { /* private mode */ }
  }

  let loadingFullBoard = false;
  async function loadFullBoard() {
    if(loadingFullBoard) return;
    const key = (CF.$("#odds-key").value || "").trim();
    const box = CF.$("#oddsapi-board");
    if (!key) { CF.toast("Paste a key first — free at the-odds-api.com"); return; }
    loadingFullBoard = true;
    CF.$("#odds-key-go").disabled = true;
    try { localStorage.setItem(KEY_LS, key); } catch (e) { /* ignore */ }
    box.innerHTML = CF.emptyHTML({ icon: "🎲", title: "Summoning the books…", loading: true });
    try {
      const games = await CF.API.getOddsApi(key);
      const bears = games.filter((g) => /bears/i.test(g.home_team || "") || /bears/i.test(g.away_team || ""));
      if (!bears.length) {
        box.innerHTML = '<div class="empty" style="padding:18px">No Bears games in the next window on The Odds API — that usually means the next game is more than a few days out. The board re-fills as game day approaches.</div>';
        return;
      }
      const g = bears[0];
      const bearsSideFull = /bears/i.test(g.home_team || "") ? "home" : "away";
      const parsed = (g.bookmakers || []).map((b) => {
        const market=(key)=>(b.markets || []).find((m)=>m.key===key)?.outcomes || [];
        // v1.246.0 — a one-sided market still paints. The finds
        // below used to look only for the HOME spread outcome and
        // only for the Over, so a book that shipped just the away
        // spread outcome or just the Under (the one-sided shape
        // v1.243.0 met on the ESPN wire board) painted "—" for
        // Spread and O/U while real numbers sat in the payload
        // (probe cf-probe-246.cjs: pre-fix OneSided row "— | —").
        // A spread's sides are one line mirrored (away +3.5 IS
        // home -3.5, v1.243.0), so an away-only spread yields the
        // home line mirrored — with NO price: the away price is
        // the away side's price, and pairing it with the home
        // line would claim a home price the book never shipped
        // (the v1.244.0 moneyline lesson). The total needs no
        // mirror at all: Over and Under outcomes carry the same
        // point, so an Under-only market's point IS the total.
        // The mirror fires only when the home outcome is ABSENT:
        // a home outcome present with no point is v1.245.0's
        // case — the book listed that side unset, and it paints
        // the dash, never a derived line.
        const spreadHome=market("spreads").find((o)=>o.name===g.home_team);
        const spreadAway=market("spreads").find((o)=>o.name===g.away_team);
        const spread=spreadHome || (spreadAway && spreadAway.point != null && Number.isFinite(Number(spreadAway.point)) ? {point:-Number(spreadAway.point), price:null} : spreadHome);
        const total=market("totals").find((o)=>o.name==="Over") || market("totals").find((o)=>o.name==="Under");
        const ml=market("h2h"),home=ml.find((o)=>o.name===g.home_team),away=ml.find((o)=>o.name===g.away_team);
        const sp = spread && spread.point != null ? Number(spread.point) : null;
        const mlSide = bearsSideFull === "home" ? home : away;
        const mlp = mlSide && mlSide.price != null ? Number(mlSide.price) : null;
        return {b, spread, total, home, away,
          bearsSpread: sp != null && Number.isFinite(sp) ? (bearsSideFull === "home" ? sp : -sp) : null,
          bearsML: mlp != null && Number.isFinite(mlp) ? mlp : null};
      });
      const bestSpreadFull = parsed.reduce((a, r) => (r.bearsSpread != null && (a == null || r.bearsSpread > a) ? r.bearsSpread : a), null);
      const bestMLFull = parsed.reduce((a, r) => (r.bearsML != null && (a == null || r.bearsML > a) ? r.bearsML : a), null);
      const rows = parsed.map((r) => {
        const price=(n)=>n==null ? "—" : (Number(n)>0 ? "+" : "") + n;
        const sBest = bestSpreadFull != null && r.bearsSpread === bestSpreadFull;
        const mBest = bestMLFull != null && r.bearsML === bestMLFull;
        const mlCell = (o) => {
          if (!o || o.price == null) return "—";
          const isB = mBest && ((bearsSideFull === "home" && o === r.home) || (bearsSideFull === "away" && o === r.away));
          return '<span class="mlx' + (isB ? " best" : "") + '">' + CF.esc(price(o.price)) + "</span>" + (isB ? bestChip("BEST") : "");
        };
        // v1.245.0 — a spreads outcome with no point paints the
        // dash, never a line: the cell used to feed r.spread.point
        // to fmtSpread raw, and fmtSpread's pick'em check is
        // Number(v) === 0 — Number(null) IS 0, so a null point
        // painted "PK (-110)", a real pick'em line the book never
        // shipped, and a point omitted entirely fell through
        // fmtSigned and painted the literal word "undefined"
        // (probe cf-probe-245.cjs: NullPoint row "PK (-110)",
        // NoPoint row "undefined (-110)"). The cell's neighbours
        // already guard their missing values (the total's ?? "—",
        // mlCell's price check); the Spread cell now guards its
        // point the same way — only a finite point paints, and a
        // real 0 still speaks PK exactly as v1.241.0 taught it.
        return '<tr><td class="strong">'+CF.esc(r.b.title || r.b.key)+'</td>' +
          '<td class="num'+(sBest ? " best" : "")+'">'+(r.spread && r.spread.point != null && Number.isFinite(Number(r.spread.point)) ? CF.esc(fmtSpread(Number(r.spread.point))+" ("+price(r.spread.price)+")") : "—")+(sBest ? bestChip("BEST") : "")+'</td>' +
          '<td class="num">'+CF.esc(r.total?.point ?? "—")+'</td>' +
          '<td class="num">'+mlCell(r.home)+" / "+mlCell(r.away)+'</td>' +
          '<td class="dim">'+CF.esc(r.b.last_update ? CF.fmtTime(r.b.last_update) : "—")+'</td></tr>';
      });
      // v1.216.0 — the full board carries fb-fit: on phones it
      // fits its card instead of swiping, so the ML comparison
      // rests on-screen and only the Updated timestamp folds
      // (the fit itself lives in experience.css). The old
      // inline 480px min-width is gone — desktop inherits the
      // fleet's table.tbl design.
      box.innerHTML =
        '<div class="tbl-wrap"><table class="tbl fb-fit"><caption class="sr-only">Odds by sportsbook</caption><thead><tr>' +
        "<th scope=\"col\">Book</th><th scope=\"col\" class=\"num\">Spread</th><th scope=\"col\" class=\"num\">O/U</th><th scope=\"col\" class=\"num\">ML home/away</th><th scope=\"col\">Updated</th>" +
        "</tr></thead><tbody>" + rows.join("") + "</tbody></table></div>" +
        // v1.224.0 — the note's kickoff speaks Chicago time like every
        // other kickoff on the site (v1.219.0's CF.kickoffLine): the
        // bare toLocaleString() rendered in the VISITOR's zone with
        // no zone label and stray seconds ("11/22/2026, 1:00:00 PM"
        // in New York for the Saints game Chicago kicks at noon) —
        // the one kickoff the v1.219.0 sweep missed, behind the
        // BYO-key board. A flex placeholder stays date-only, and an
        // unparseable commence time drops the segment entirely.
        '<p class="src-note">' + CF.esc(g.away_team + " at " + g.home_team) +
        (CF.kickoffLine(g.commence_time, true) ? " · " + CF.esc(CF.kickoffLine(g.commence_time, true)) : "") +
        " · source: The Odds API (your key) · usage depends on your plan · orange = best Bears price</p>";
    } catch (e) {
      box.innerHTML = '<div class="empty" style="padding:18px">The Odds API said no (' + "request unavailable" + '). Check the key, or the free-tier quota.</div>';
    } finally { loadingFullBoard = false; CF.$("#odds-key-go").disabled = false; }
  }

  /* ---------- v1.95.0 — the ↻ button admits when it's working ----------
     Manual refresh and the 60s auto-beat both funnel through refreshOdds: the
     button disables (v1.92.0's honest :disabled affordance does the visuals),
     flips to a spinning "Checking…", and the two boards can never double-
     render from a spam-clicked or overlapping refresh. An auto-beat that lands
     mid-refresh stands down — the in-flight run already has the fresh data. */
  let oddsBusy = false;
  function setOddsBusy(busy) {
    oddsBusy = busy;
    const btn = CF.$("#odds-refresh");
    if (!btn) return;
    btn.disabled = busy;
    btn.setAttribute("aria-busy", String(busy));
    btn.innerHTML = busy
      ? '<span class="cf-spin" aria-hidden="true">↻</span> Checking…'
      : "↻ Refresh";
  }
  function refreshOdds() {
    if (oddsBusy) return;
    setOddsBusy(true);
    Promise.allSettled([loadWireOdds(), loadPoly()]).finally(() => setOddsBusy(false));
  }

  document.addEventListener("DOMContentLoaded", () => {
    loadStoredKey();
    refreshOdds();
    CF.$("#odds-refresh").addEventListener("click", refreshOdds);
    CF.$("#odds-key-go").addEventListener("click", loadFullBoard);
    CF.$("#odds-key").addEventListener("keydown", (event) => { if (event.key === "Enter") loadFullBoard(); });
    CF.$("#odds-key-clear").addEventListener("click", () => {
      CF.$("#odds-key").value = "";
      try { localStorage.removeItem(KEY_LS); } catch (e) { /* ignore */ }
      CF.$("#oddsapi-board").innerHTML = "";
      CF.toast("Key cleared from this browser");
    });
    // Auto-refresh odds + markets every 60 s while the tab is open (CF.refresh
    // in common.js handles hidden-tab skip + catch-up on return; refreshOdds
    // carries the in-flight guard so a beat that lands mid-refresh stands down).
    // The Odds API full board stays manual on purpose: free tier is 500 req/mo.
    CF.refresh.register(refreshOdds, 60e3);
  });
})();
