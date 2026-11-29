/* The Cold Front — live fan headquarters. */
"use strict";
(function () {
  let countdown = 0, predictionGame = null, predictionOppAbbr = "OPP";
  let shareGame195 = null; // v1.195.0 — the game the hero Share button sends; repainted with the hero
  /* v1.199.0 — your call gets its verdict. A saved pick (cf.pick.<id>) was
     write-only after kickoff: the toggle disables, the form stays hidden, and
     the pick was never compared with the game it predicted — when the hero
     rolled to the next game it was simply orphaned on the device. This grades
     a pick against the real score, in the hero's own voice: an exact score
     is an exact call, the right winner (or a called tie) is a hit, anything
     else is an honest miss, and a live game reports on-track / off-the-pace
     against the current score. Anything unprovable — no pick, corrupt pick,
     placeholder scores, a pre-game — returns null and the strip stays
     hidden, so the verdict can never invent a result. */
  const pickVerdict199 = (saved, oppAbbr, state, bears, opp) => {
    if (!saved) return null;
    const pb = Number(saved.bears), po = Number(saved.other);
    if (!Number.isFinite(pb) || !Number.isFinite(po)) return null;
    if (!Number.isFinite(bears) || !Number.isFinite(opp)) return null;
    const pick = "CHI " + pb + " · " + oppAbbr + " " + po;
    const actual = "CHI " + bears + " · " + oppAbbr + " " + opp;
    const pickWin = pb > po ? 1 : pb < po ? -1 : 0;
    const actWin = bears > opp ? 1 : bears < opp ? -1 : 0;
    if (state === "post") {
      if (pb === bears && po === opp) return { cls: "is-exact", text: "🎯 Exact call! Your pick: " + pick + " — final: " + actual + "." };
      if (pickWin === actWin) return { cls: "is-hit", text: "✓ You called it. Your pick: " + pick + " — final: " + actual + "." };
      return { cls: "", text: "Your call missed. Your pick: " + pick + " — final: " + actual + "." };
    }
    if (state === "in") {
      const on = pickWin === actWin;
      return { cls: on ? "is-hit" : "", text: "Your call: " + pick + " — live: " + actual + (on ? " · on track." : " · off the pace.") };
    }
    return null;
  };
  let stndEntered = false; // v1.41.0 — .cf-enter on the standings only at first paint; the 5-minute refresh re-renders stay instant
  /* v1.204.0 — a home refresh keeps the page. Every panel below
     auto-refreshes (the hero every 30 s, the north slate, week
     clock and odds pulse every minute, the rest every 2–5), and a
     beat whose feed stayed down past every fallback used to
     replace the good paint with an unavailable/quiet state — the
     failure-overwrite half of the blank-on-refresh class that
     v1.202.0 (stats) and v1.203.0 (news/injuries/practice/
     highlights) closed on their pages. The roster page's line
     holds here too: a failed refresh keeps the last good paint
     and admits it on the panel's pill ("Refresh unavailable ·
     previous view"). Each flag below records that its panel has
     painted a real answer; a loader whose source ANSWERED — even
     with an honest empty or quiet state — still repaints, so
     only a genuine miss (the fetch threw, or, for the hero, the
     schedule itself rejected) ever stands down. */
  let heroPainted = false;      // loadMatchup painted a real game
  let standingsPainted = false; // loadStandings painted the table
  let northPainted = false;     // loadNorth painted the slate
  let newsPainted = false;      // loadNews painted stories (either wire)
  let injHomePainted = false;   // loadInjuries painted the snapshot
  let clockPainted = false;     // loadWeekClock painted a phase from a real game
  let oddsPainted = false;      // loadOddsPulse painted the pulse
  let deskPainted = false;      // loadSundayDesk painted the desk
  let filmPainted = false;      // loadFilmRoom painted the teaser
  const show = (selector, text) => { CF.$(selector).textContent = text; };
  // v1.58.0 — the live differential chip answers every keystroke.
  // v1.199.0 — hoisted from the DOMContentLoaded handler to IIFE scope:
  // loadMatchup has called it since v1.58.0 whenever a saved pick exists,
  // but a const inside the handler was never in loadMatchup's scope — a
  // returning pick-holder's first paint threw ReferenceError there and
  // skipped the rest of the paint (countdown, live-title sync). At IIFE
  // scope the call site and the click/input listeners share one function.
  const updatePredictionDiff = () => {
    const diff = CF.$("#prediction-diff");
    if (!diff) return;
    const rawB = CF.$("#prediction-bears").value.trim(), rawO = CF.$("#prediction-other").value.trim();
    const bears = Number(rawB), other = Number(rawO);
    const ok = (raw, v) => raw !== "" && Number.isInteger(v) && v >= 0 && v <= 99;
    diff.className = "prediction-diff";
    if (!ok(rawB, bears) || !ok(rawO, other)) { diff.textContent = ""; return; }
    if (bears > other) { diff.textContent = "BEARS BY " + (bears - other); diff.classList.add("is-bears"); }
    else if (other > bears) { diff.textContent = predictionOppAbbr + " BY " + (other - bears); diff.classList.add("is-opp"); }
    else { diff.textContent = "DEAD EVEN"; diff.classList.add("is-tie"); }
  };

  async function loadMatchup() {
    const [board, schedule] = await Promise.allSettled([CF.API.getScoreboard(), CF.API.getSchedule()]);
    let game = board.status === "fulfilled" ? CF.API.bearsGameFromScoreboard(board.value.data) : null;
    let source = game ? board.value.source : null;
    if (schedule.status === "fulfilled") {
      renderSeason(schedule.value);
      /* v1.114.0 — a scoreboard game still flagged "pre" hours after kickoff
         is a stale snapshot, not the next game (the nightly-baked board goes
         stale after Monday night). Trust the schedule instead, so the hero
         never bills last night's game as "Next kickoff". */
      if (CF.API.preGameKickoffStale(game)) game = null;
      if (!game) {
        const next = CF.API.nextBearsGameFromSchedule(schedule.value.data);
        game = next?.game;
        source = schedule.value.source;
      }
    }
    /* v1.204.0 — a hero refresh whose schedule read rejected
       outright (the board alone cannot resolve the next game, and
       the code below already labels that pill "Feed unavailable")
       keeps the game already on the card: no quiet-state wipe, and
       the countdown interval survives because we return before it
       is cleared. A schedule that ANSWERED with no next game is a
       real answer and still paints the quiet state below. */
    if (!game && heroPainted && schedule.status === "rejected") {
      show("#ng-pill", "Refresh unavailable · previous view");
      return;
    }
    clearInterval(countdown);
    const card = CF.$("#next-game");
    /* v1.37.0 — reset the hero card's Bears identity and result state on each paint. */
    /* v1.139.0 — the quiet state (no matchup) also resets each paint. */
    card.classList.remove("final", "bears-won", "is-quiet");
    card.querySelectorAll(".side").forEach((s) => s.classList.remove("is-bears", "winner", "loser"));
    /* v1.62.0 — the frost-skeleton first paint announces via #ng-skel-status;
       remove it once the card paints real content (or the quiet state). */
    CF.$("#ng-skel-status")?.remove();
    if (!game) {
      /* v1.139.0 — the matchup rows collapse in the quiet state: frozen
         skeleton blocks (the away/home "badges") no longer linger where
         no matchup exists. The card becomes a slim composed notice. */
      card.classList.add("is-quiet");
      heroPainted = false; // v1.204.0 — the quiet state is a definitive paint, not a kept game
      show("#ng-title", "Waiting for the next Bears matchup");
      show("#ng-pill", schedule.status === "fulfilled" ? "Schedule quiet" : "Feed unavailable");
      show("#ng-meta", "The official schedule is one click away in the game center.");
      show("#ng-countdown", "");
      CF.$("#ng-cal").hidden = true;
      CF.$("#ng-share").hidden = true;
      shareGame195 = null;
      /* v1.199.0 — the quiet state carries no verdict either. */
      const verdictQuiet199 = CF.$("#prediction-verdict");
      if (verdictQuiet199) { verdictQuiet199.hidden = true; verdictQuiet199.textContent = ""; verdictQuiet199.className = "prediction-verdict"; }
      CF.$("#prediction-toggle").disabled = true;
      CF.syncLiveTitle(null);
      return;
    }
    if (CF.paintKickoffBanner) CF.paintKickoffBanner({ id: game.id, date: game.date,
      home: game.home.abbr === "CHI", oppAbbr: game.home.abbr === "CHI" ? game.away.abbr : game.home.abbr });
    const status = game.state === "in" ? "Live now" : game.state === "post" ? "Final" : "Next kickoff";
    show("#ng-title", game.name);
    show("#ng-away-abbr", game.away.abbr);
    show("#ng-home-abbr", game.home.abbr);
    /* v1.37.0 — the orange identity follows the Bears, not the home team. */
    const bearsHome37 = game.home.abbr === "CHI";
    const bearSide37 = CF.$("#ng-" + (bearsHome37 ? "home" : "away") + "-abbr").closest(".side");
    const oppSide37 = CF.$("#ng-" + (bearsHome37 ? "away" : "home") + "-abbr").closest(".side");
    if (bearSide37) bearSide37.classList.add("is-bears");
    /* v1.37.0 — finals carry the family winner treatment on the hero card. */
    const num37 = (v) => (v == null || v === "" ? NaN : Number(v));
    const bs37 = num37(bearsHome37 ? game.home.score : game.away.score);
    const os37 = num37(bearsHome37 ? game.away.score : game.home.score);
    const cachedSuffix = source !== "live" ? " · cached" : "";
    let pillCls37 = "pill" + (game.state === "in" ? " live" : "");
    let pillText37 = status + cachedSuffix;
    if (game.state === "post" && Number.isFinite(bs37) && Number.isFinite(os37)) {
      card.classList.add("final");
      if (bs37 > os37) {
        if (bearSide37) bearSide37.classList.add("winner");
        if (oppSide37) oppSide37.classList.add("loser");
        card.classList.add("bears-won");
        pillCls37 += " won";
        pillText37 = "BEARS WIN · Final" + cachedSuffix;
      } else if (bs37 < os37) {
        if (bearSide37) bearSide37.classList.add("loser");
        if (oppSide37) oppSide37.classList.add("winner");
      }
    }
    show("#ng-pill", pillText37);
    CF.$("#ng-pill").className = pillCls37;
    /* v1.99.0 — the kicker must not lie about a final: the pill can read
       "BEARS WIN · Final" while the static kicker still says "Next up",
       a self-contradiction in the hero's credibility anchor (fresh-eyes
       live QA, 2026-09-29). The kicker now follows the game state. */
    const kicker99 = CF.$("#ng-kicker");
    if (kicker99) kicker99.textContent = game.state === "in" ? "Live now · Chicago Bears"
      : game.state === "post" ? "Last result · Chicago Bears" : "Next up · Chicago Bears";
    for (const side of ["home", "away"]) show("#ng-" + side + "-score", game.state === "pre" ? "" : (game[side].score ?? "—"));
    show("#ng-mid", game.venue);
    show("#ng-meta", CF.fmtDate(game.date) + " · " + (game.timeValid ? (CF.kickoffTime(game.date) || "Time TBD") : "Time TBD") + (game.tv ? " · " + game.tv : ""));
    CF.$("#game-detail-link").href = "games.html?date=" + CF.dateInput(game.date) + "&game=" + encodeURIComponent(game.id) + "#boxscore";
    /* v1.194.0 — "Add to calendar" joins the footer, but only while there is
       a future kickoff worth saving: pre-game with a real, feed-confirmed
       kickoff time (calendarHref refuses timeValid=false flex placeholders).
       A live or final game hides it again on the next paint, so the link
       never offers an event that already started. */
    const cal194 = CF.$("#ng-cal");
    const calHref194 = game.state === "pre" ? CF.calendarHref(game) : "";
    cal194.hidden = !calHref194;
    if (calHref194) {
      cal194.href = calHref194;
      cal194.setAttribute("download", "bears-" + CF.dateInput(game.date) + ".ics");
      cal194.setAttribute("aria-label", "Add to calendar: " + game.name + ", " + CF.fmtDate(game.date) + " " + (CF.kickoffTime(game.date) || ""));
    }
    /* v1.195.0 — "Share" joins the footer for every resolved game the
       share text can describe honestly: a pre-game with a matchup line,
       a live game or final with real scores. The button keeps the game
       it will send (shareGame195) so a click between refresh beats can
       never share a different game than the card is showing. */
    const share195 = CF.$("#ng-share");
    const shareText195 = CF.shareTextForGame(game);
    share195.hidden = !shareText195;
    shareGame195 = shareText195 ? game : null;
    if (shareText195) share195.setAttribute("aria-label", "Share this game: " + game.name);
    // v1.108.0 — "Make your call" is only enabled for the upcoming game.
    // When disabled, say WHY so it doesn't read as a dead widget.
    const pt = CF.$("#prediction-toggle");
    const ptOpen = game.state === "pre";
    pt.disabled = !ptOpen;
    pt.title = ptOpen
      ? "Make your call — lock in a score prediction before kickoff"
      : (game.state === "in"
        ? "Game's underway — predictions are closed; they reopen before the next game"
        : "That game's in the books — predictions reopen before the next game");
    if (predictionGame?.id !== game.id) {
      predictionGame = game;
      const opponent = game.home.abbr === "CHI" ? game.away.abbr : game.home.abbr;
      predictionOppAbbr = opponent;
      show("#prediction-opponent-name", opponent);
      show("#prediction-opponent-abbr", opponent);
      let saved;
      try { saved = JSON.parse(localStorage.getItem("cf.pick." + game.id) || "null"); } catch (_) { /* optional preference */ }
      if (saved) {
        CF.$("#prediction-bears").value = saved.bears;
        CF.$("#prediction-other").value = saved.other;
        show("#prediction-status", "Your pick: CHI " + saved.bears + " · " + opponent + " " + saved.other + ". Saved on this device.");
        updatePredictionDiff();
      }
    }
    /* v1.199.0 — paint the verdict strip on every beat (the pick is re-read
       from the device each time, so a pick saved moments before kickoff
       grades too): live and final games with a saved pick and real scores
       show how the call is doing / did; everything else keeps it hidden. */
    const verdict199 = CF.$("#prediction-verdict");
    if (verdict199) {
      let savedPick199 = null;
      try { savedPick199 = JSON.parse(localStorage.getItem("cf.pick." + game.id) || "null"); } catch (_) { /* storage unavailable — no verdict */ }
      const v199 = pickVerdict199(savedPick199, bearsHome37 ? game.away.abbr : game.home.abbr, game.state, bs37, os37);
      if (v199) {
        verdict199.hidden = false;
        verdict199.textContent = v199.text;
        verdict199.className = "prediction-verdict" + (v199.cls ? " " + v199.cls : "");
      } else {
        verdict199.hidden = true;
        verdict199.textContent = "";
        verdict199.className = "prediction-verdict";
      }
    }
    let lastCountdown = null;
    const renderCountdown = () => {
      const remaining = Math.max(0, Date.parse(game.date) - Date.now());
      if (!remaining) { show("#ng-countdown", "Kickoff time — waiting for the live board"); clearInterval(countdown); return; }
      const values = [Math.floor(remaining / 86400000), Math.floor(remaining / 3600000) % 24, Math.floor(remaining / 60000) % 60, Math.floor(remaining / 1000) % 60];
      /* v1.227.0 — the unit labels agree with their numbers. The
         v1.223.0 count-agreement sweep closed every count noun built
         by concatenation, but these labels are picked from an array
         by index, so that sweep's grep could not see them: the hero
         read "01 days" for the whole last day before every kickoff
         and "01 hours" for an hour after that. The two full-word
         units carry both forms and singularize at exactly 1; "min"
         and "sec" are abbreviations and never change. */
      const unitLabels = [["day", "days"], ["hour", "hours"], ["min", "min"], ["sec", "sec"]];
      // v1.13.0 — tick the changed day/hour/minute units with a gentle pop.
      CF.$("#ng-countdown").innerHTML = values.map((n, i) =>
        '<div class="unit' + (i < 3 && lastCountdown && lastCountdown[i] !== n ? " tick" : "") + '"><b>' +
        String(n).padStart(2, "0") + '</b><span>' + unitLabels[i][n === 1 ? 0 : 1] + "</span></div>").join("");
      lastCountdown = values;
    };
    if (game.state === "pre" && game.timeValid && CF.kickoffTime(game.date)) { renderCountdown(); countdown = setInterval(renderCountdown, 1000); }
    else show("#ng-countdown", game.state === "in" ? game.display : "");
    /* v1.190.0 — the tab keeps score while the Bears are live
       (and after today's final); every refresh beat re-syncs it. */
    CF.syncLiveTitle(game);
    heroPainted = true; // v1.204.0 — a real game is on the card now
  }

  function renderSeason(result) {
    const games = CF.API.scheduleList(result.data).filter((game) => game.completed && game.scoreMe != null && game.scoreOpp != null);
    let wins = 0, losses = 0, ties = 0, points = 0, allowed = 0;
    for (const game of games) {
      const a = Number(game.scoreMe), b = Number(game.scoreOpp);
      points += a; allowed += b;
      if (a > b) wins++; else if (a < b) losses++; else ties++;
    }
    CF.countUp("#season-record", [wins, losses].concat(ties ? [ties] : []).map((n) => ({ n })), "–");
    if (games.length) {
      CF.countUp("#season-points", [{ n: points / games.length, decimals: 1 }], "");
      CF.countUp("#season-diff", [{ n: points - allowed, signed: true }], "");
    }
    show("#season-name", (result.data.season?.displayName || "Current season") + " · " + CF.sourceLabel(result.source));
  }

  async function loadStandings() {
    try {
      const result = await CF.API.getStandings();
      const division = CF.API.divisionTable(result.data);
      if (!division?.rows.length) throw new Error("No division data");
      show("#div-pill", CF.sourceLabel(result.source));
      paintRaceBars(division.rows, CF.$("#div-race"));
      /* v1.41.0 — standings glow-up: Bears row carries the 🐻 identity chip,
         the division leader carries a 👑 DIV LEAD chip (glowing when it's us),
         Pct reads in display numerals. */
      standingsPainted = true; // v1.204.0 — a real table is on the page now
      CF.$("#div-table tbody").innerHTML = division.rows.map((row, i) =>
        '<tr class="stnd-row' + (row.isMe ? " stnd-me" : "") + '">' +
        '<td class="strong stnd-team">' +
        (row.isMe ? '<span class="stnd-bear" aria-hidden="true">🐻</span>' : "") +
        CF.esc(row.name) +
        (i === 0 ? ' <span class="stnd-crown' + (row.isMe ? " hot" : "") + '">👑 DIV LEAD</span>' : "") +
        "</td>" +
        '<td class="num">' + row.w + '</td><td class="num">' + row.l + '</td>' +
        '<td class="num stnd-pct">' + Number(row.pct).toFixed(3).replace(/^0/, "") + "</td></tr>"
      ).join("");
      CF.$("#div-table").classList.add("stnd");
      const stndWrap = CF.$("#division .tbl-wrap");
      if (stndWrap) {
        stndWrap.classList.add("stnd");
        if (!stndEntered) {
          stndWrap.classList.add("cf-enter");
          CF.$("#div-race").classList.add("stnd", "cf-enter");
          stndEntered = true;
        }
      }
    } catch (_) {
      // v1.204.0 — a failed refresh keeps the table (and the race
      // bars this catch never cleared, so the panel no longer
      // half-wipes); the unavailable row is a first-paint state.
      if (standingsPainted) { show("#div-pill", "Refresh unavailable · previous view"); return; }
      show("#div-pill", "Unavailable");
      CF.$("#div-table tbody").innerHTML = '<tr><td colspan="4" class="dim">Standings are temporarily unavailable. <a href="https://www.espn.com/nfl/standings" target="_blank" rel="noopener">ESPN standings ↗</a></td></tr>';
    }
  }

  async function loadNorth() {
    try {
      const result = await CF.API.getWeekScoreboard();
      const games = (result.data.events || []).map(CF.API.gameFromEvent).filter((game) => [game.home.abbr, game.away.abbr].some((team) => ["CHI", "DET", "GB", "MIN"].includes(team)));
      show("#north-pill", CF.sourceLabel(result.source));
      northPainted = true; // v1.204.0 — the slate answered; whatever it holds is the paint
      CF.$("#north-games").innerHTML = games.length ? games.map((game) => {
        const ours = [game.home.abbr, game.away.abbr].includes("CHI");
        // v1.30.0 — final-result treatment for our game: a Bears win warms the
        // score, a Bears loss recedes the row (mirroring the game cards).
        let resultCls = "";
        if (ours && game.state === "post" && game.home.score != null && game.away.score != null) {
          const bears = game.home.abbr === "CHI" ? Number(game.home.score) : Number(game.away.score);
          const opp = game.home.abbr === "CHI" ? Number(game.away.score) : Number(game.home.score);
          if (Number.isFinite(bears) && Number.isFinite(opp)) resultCls = bears > opp ? "bears-win" : (bears < opp ? "bears-loss" : "");
        }
        const chip = ours ? '<span class="our-chip">🐻 Our game</span>' : "";
        return '<a class="mini-game ' + (ours ? ("our-game " + resultCls).trim() : '') + '" href="games.html?date=' + CF.dateInput(game.date) + '"><div><strong>' + CF.esc(game.away.abbr + " @ " + game.home.abbr) + '</strong><span>' + CF.esc(CF.fmtDate(game.date) + " · " + (game.timeValid ? (CF.kickoffTime(game.date) || "Time TBD") : "Time TBD")) + '</span>' + chip + '</div><div class="mini-status"><strong>' + (game.state === "pre" ? '↗' : CF.esc((game.away.score ?? "—") + ' – ' + (game.home.score ?? "—"))) + '</strong><span>' + CF.esc(game.state === "pre" ? (game.tv || "Scheduled") : game.display) + '</span></div></a>';
      }).join("") : '<div class="empty">No NFC North games in this week’s feed. <a href="games.html">Explore the schedule ↗</a></div>';
    } catch (_) {
      // v1.204.0 — a failed refresh keeps the slate a fan is reading.
      if (northPainted) { show("#north-pill", "Refresh unavailable · previous view"); return; }
      show("#north-pill", "Unavailable");
      CF.$("#north-games").innerHTML = '<div class="empty">The weekly slate is temporarily unavailable. <a href="games.html">Open the game center ↗</a></div>';
    }
  }

  /* v1.116.0 — the home wire's imageless cards were all the same photo: the
     fallback (and the dead-image onerror swap) pointed at the single
     soldier-field.webp, so whenever the feed shipped no images — the wide
     wire never ships any — the row read as a wall of identical pictures.
     Fallback art is now composed in place with the same story-aware
     glyph + tint the news list got in v1.106.0 (CF.thumbGlyph/CF.thumbTint),
     and a 404ing feed image swaps to that composed art instead of the one
     shared photo. */
  function storyArt(item, img) {
    const glyph = CF.thumbGlyph(item), tint = CF.thumbTint(item);
    if (!img) return '<span class="story-art story-art-fallback ' + tint + '" data-glyph="' + glyph + '" aria-hidden="true"><span class="story-art-glyph">' + glyph + '</span></span>';
    return '<span class="story-art"><img class="story-image" loading="lazy" src="' + CF.esc(img) + '" alt=""' +
      ' data-glyph="' + glyph + '" data-tint="' + tint + '" onerror="CF.storyArtFallback(this)"></span>';
  }
  function story(item) {
    const title = item.heading || item.title || "Bears news";
    const url = CF.safeURL(item.links?.web?.href || item.link, "https://www.chicagobears.com/news");
    const raw = item.images && item.images[0] && item.images[0].url;
    const photo = raw ? CF.safeURL(raw, "") : "";
    return '<a class="story-card" href="' + CF.esc(url) + '" target="_blank" rel="noopener">' + storyArt(item, photo) + '<div class="story-copy"><span class="story-source">' + CF.esc(item.source || "ESPN · Bears wire") + '</span><h3>' + CF.esc(title) + '</h3><div class="story-end"><span>' + CF.esc(CF.timeAgo(item.published || item.date)) + '</span><span aria-hidden="true">Read story ↗</span></div></div></a>';
  }
  function tickerGroup(items, hidden) {
    return '<span class="wt-group"' + (hidden ? ' aria-hidden="true"' : "") + ">" + items.map((item) => {
      const title = item.heading || item.title || "Bears news";
      const url = CF.safeURL(item.links?.web?.href || item.link, "https://www.chicagobears.com/news");
      return '<a class="wt-item" href="' + CF.esc(url) + '" target="_blank" rel="noopener"' + (hidden ? ' tabindex="-1"' : "") + '><span class="wt-src">' + CF.esc(item.source || "Wire") + "</span>" + CF.esc(title) + '</a><span class="wt-sep" aria-hidden="true">❄</span>';
    }).join("") + "</span>";
  }
  function paintTicker(items) {
    const track = CF.$("#wire-ticker-track");
    if (!track || !items.length) return;
    const slice = items.slice(0, 8);
    track.innerHTML = tickerGroup(slice, false) + tickerGroup(slice, true);
  }
  async function loadNews() {
    try {
      const items = await CF.API.getNews();
      if (!items.length) throw new Error("No news");
      newsPainted = true; // v1.204.0
      CF.$("#home-news").innerHTML = items.slice(0, 4).map(story).join("");
      paintTicker(items);
      // v1.94.0 — the wire pill says when it was last read, not just its source.
      // v1.127.0 — the stamp wears the payload's own age, not the paint time.
      CF.freshStamp(CF.$("#wire-pill"), CF.sourceLabel(CF.API.newsSource?.source) + " · ESPN", CF.dataEpoch(CF.API.newsSource));
    } catch (_) {
      try {
        const items = await CF.API.getGoogleNews("Chicago Bears", 4);
        newsPainted = true; // v1.204.0 — the fallback wire is a real paint too
        CF.$("#home-news").innerHTML = items.map(story).join("");
        paintTicker(items);
        // v1.94.0 — the wire pill says when it was last read, not just its source.
        // v1.127.0 — a snapshot-served wire wears the snapshot's harvest
        // time ("Cached wire · 4d ago"), not the paint time.
        CF.freshStamp(CF.$("#wire-pill"), CF.API.rssSource === "cache" ? "Cached wire" : "Across the wire",
          (CF.API.rssSource === "cache" && CF.API.rssEpoch) ? CF.API.rssEpoch : Date.now());
      } catch (_) {
        // v1.204.0 — both wires down on a refresh keeps the stories
        // and leaves the ticker running; the empty state and the
        // hidden ticker are first-paint states.
        if (newsPainted) { show("#wire-pill", "Refresh unavailable · previous view"); return; }
        show("#wire-pill", "Feed unavailable");
        const ticker = CF.$("#wire-ticker");
        if (ticker) ticker.hidden = true;
        CF.$("#home-news").innerHTML = '<div class="empty">The wire is temporarily quiet. <a href="https://www.chicagobears.com/news" target="_blank" rel="noopener">Read the latest on Bears.com ↗</a></div>';
      }
    }
  }

  async function loadInjuries() {
    try {
      const result = await CF.API.getLeagueInjuries();
      const report = CF.API.bearsInjuryRows(result.data);
      if (!report.found) throw new Error("No Bears report");
      const rows = report.rows.filter((row) => row.status?.toLowerCase() !== "active");
      // v1.94.0 — the pill says when the report was last read, not just its source.
      // v1.127.0 — the stamp wears the payload's own age, not the paint time.
      CF.freshStamp(CF.$("#inj-home-pill"), CF.sourceLabel(result.source) + " · league report", CF.dataEpoch(result));
      if (result.source === "live") await paintHomeInjuryMove(rows);
      injHomePainted = true; // v1.204.0
      CF.$("#home-injuries tbody").innerHTML = rows.length ? rows.slice(0, 4).map((row) => { const sev = CF.injStatusCls(row.status); return '<tr class="inj-sev-' + sev + '"><td class="strong">' + CF.esc(row.name) + '</td><td>' + CF.esc(row.pos) + '</td><td>' + CF.esc(row.injury || "No additional detail") + '</td><td><span class="st ' + sev + '">' + CF.esc(CF.injStatusLabel(row.status)) + '</span></td></tr>'; }).join("") : '<tr><td colspan="4" class="dim">No players listed in the current feed. Check the official report before kickoff.</td></tr>';
    } catch (_) {
      // v1.204.0 — a failed refresh keeps the snapshot on the page.
      if (injHomePainted) { show("#inj-home-pill", "Refresh unavailable · previous view"); return; }
      show("#inj-home-pill", "Report unavailable");
      CF.$("#home-injuries tbody").innerHTML = '<tr><td colspan="4" class="dim">The league report did not answer. <a href="injuries.html">Check roster flags and the full report ↗</a></td></tr>';
    }
  }

  function paintRaceBars(rows, root) {
    if (!root) return;
    if (!rows || !rows.length) {
      root.innerHTML = "";
      root.hidden = true;
      return;
    }
    const maxW = Math.max(1, ...rows.map((r) => Number(r.w) || 0));
    root.hidden = false;
    root.innerHTML = '<div class="race-caption">Division race · wins</div>' +
      rows.map((row) => {
        const w = Number(row.w) || 0;
        const pct = Math.round((w / maxW) * 100);
        return '<div class="race-row' + (row.isMe ? " me" : "") + '" title="' + CF.esc(row.abbr + " " + w + "-" + (row.l != null ? row.l : "—")) + '">' +
          '<span class="race-abbr">' + CF.esc(row.abbr) + "</span>" +
          '<span class="race-track"><span class="race-fill" style="width:' + pct + '%"></span></span>' +
          '<span class="race-wl">' + CF.esc(String(w)) + "-" + CF.esc(row.l != null ? String(row.l) : "—") + "</span>" +
          "</div>";
      }).join("");
  }

  /* ---------- news (top 4) ---------- */
  /* The injuries page (js/injuries.js paintMovement) is the canonical writer
     of the device prior snapshot — the homepage only READS here. If the
     homepage also wrote its rows as the prior, the first page viewed would
     eat the movement: the homepage once reported "2 changes vs prior" while
     injuries.html, diffing against the homepage's rows, saw "No report
     movement". With only injuries.html writing, both pages diff against the
     same stored snapshot and agree. */
  async function paintHomeInjuryMove(rows) {
    const host = CF.$("#home-inj-movement");
    if (!host || !CF.diffInjuryMovement) return;
    try {
      const prior = await CF.loadInjuryPrior();
      const diff = CF.diffInjuryMovement(rows || [], prior && prior.rows);
      // Compact on home — skip quiet state to keep the snapshot lean.
      host.innerHTML = CF.injuryMovementHTML(diff, { maxNew: 3, maxUp: 2, maxRem: 2 });
    } catch (e) { host.innerHTML = ""; }
    // No CF.injSnapSet here — injuries.html owns the prior snapshot (see above).
  }

  function formatDeskLineBits(line) {
    if (!line || !line.lines || !line.lines.length) return null;
    const l = line.lines[0];
    const bits = [];
    if (l.spread) {
      // v1.243.0 — the Spread bit is the HOME line (that is what
      // it paints whenever the home side arrives), and a spread's
      // two sides are one line mirrored: away +3.5 IS home -3.5.
      // The old fallback painted the away value raw when the home
      // side was missing, so the chip claimed the opposite line
      // (probe cf-probe-243.cjs: pre-fix chips read "Spread 3.5"
      // for a -3.5 home line). The fallback now mirrors the away
      // side; with neither side there is no bit, as before.
      const h = (typeof l.spread === "object")
        ? (l.spread.home != null ? l.spread.home : (l.spread.away != null ? -l.spread.away : null))
        : l.spread;
      if (h != null) bits.push({ k: "Spread", v: Number(h) === 0 ? "PK" : String(h) });
    }
    if (l.total != null) bits.push({ k: "O/U", v: String(l.total) });
    if (l.ml) {
      // v1.244.0 — the ML bit is the HOME price, and a moneyline
      // cannot be mirrored the way v1.243.0 mirrors a one-sided
      // spread: the away price is the OPPONENT's price, and no
      // arithmetic turns it into the home price (the book's
      // margin is unknown). The old fallback painted the away
      // value raw when the home side was missing, so the chip
      // claimed the opponent's price (probe cf-probe-244.cjs:
      // pre-fix chips read "ML 145" — Philadelphia's +145 — on a
      // book that shipped no home price at all). With no home
      // price there is no ML bit; the wire board still paints
      // both ML rows honestly, the missing side as the dash.
      const m = (typeof l.ml === "object")
        ? (l.ml.home != null ? l.ml.home : null)
        : l.ml;
      if (m != null) bits.push({ k: "ML", v: String(m) });
    }
    return bits.length ? { book: l.book || "Wire", bits } : null;
  }

  async function loadSundayDesk() {
    const root = CF.$("#sunday-desk");
    const pill = CF.$("#sunday-desk-pill");
    if (!root) return;
    let g = null, sched = null, src = "live";
    let schedFailed = false; // v1.204.0 — the schedule threw (vs answered with no next game)
    try {
      const sc = await CF.API.getSchedule();
      sched = sc.data;
      src = sc.source || "live";
      g = CF.API.nextBearsGameFromSchedule(sc.data);
    } catch (e) { schedFailed = true; /* schedule quiet */ }
    if (!g) {
      // v1.204.0 — a schedule that never answered keeps the desk a
      // fan is reading; one that answered with no next game still
      // paints the honest empty state below.
      if (schedFailed && deskPainted) {
        if (pill) { pill.textContent = "Refresh unavailable · previous view"; pill.className = "tag"; }
        return;
      }
      if (pill) { pill.textContent = "quiet"; pill.className = "tag"; }
      root.innerHTML =
        '<div class="pulse-empty dim">No next kickoff on the board yet. ' +
        '<a href="games.html">Games →</a></div>';
      return;
    }
    const matchup = (g.home ? "vs " : "@ ") + (g.opp || "opponent");
    const last = CF.API.lastMeetingVs(sched, g.oppAbbr);
    const rest = CF.API.restDaysBefore(sched, g.date);
    const hist = CF.API.meetingsVs ? CF.API.meetingsVs(sched, g.oppAbbr, 5) : [];

    let restBit = "—";
    let restSub = "Needs a prior completed game";
    if (rest && rest.days != null) {
      restBit = rest.days + (rest.days === 1 ? " day" : " days");
      restSub = "Since " + CF.fmtDate(rest.last.date) +
        (rest.last.oppAbbr ? (" vs " + rest.last.oppAbbr) : "");
    }

    let lastBit = "Not met yet";
    let lastSub = "vs " + (g.oppAbbr || "OPP") + " · no meeting in the season log";
    if (last) {
      const site = last.home ? "vs" : "@";
      const score = (last.scoreMe != null && last.scoreMe !== "" && last.scoreMe !== "–")
        ? (String(last.scoreMe) + "–" + String(last.scoreOpp))
        : "final";
      lastBit = site + " " + (last.oppAbbr || g.oppAbbr || "OPP");
      lastSub = CF.fmtDate(last.date) + " · " + score + (last.result ? " · " + last.result : "");
    }

    let histHTML = "";
    if (hist && hist.length) {
      histHTML =
        '<div class="desk-hist">' +
        hist.map((m) =>
          '<span class="wl-chip wl-' + m.wl.toLowerCase() + '" title="' +
          CF.esc(CF.fmtDate(m.date) + " · " + m.wl) + '">' + CF.esc(m.wl) + "</span>"
        ).join("") +
        "</div>";
    }

    let wireHTML = "";
    let polyHTML = "";
    let lineOk = false, polyOk = false;
    try {
      const r = await CF.API.getOdds();
      const line = CF.API.oddsForGame(r.data, g.id);
      const fmt = formatDeskLineBits(line);
      if (fmt) {
        lineOk = true;
        wireHTML =
          '<div class="desk-line">' +
          fmt.bits.map((b) =>
            '<span class="desk-chip"><span class="k">' + CF.esc(b.k) + "</span><b>" + CF.esc(b.v) + "</b></span>"
          ).join("") +
          '<span class="desk-book dim">' + CF.esc(fmt.book) + "</span></div>";
      }
    } catch (e) { /* quiet */ }
    try {
      const events = await CF.API.getPolymarket(60);
      const bears = CF.API.polymarketBears(events);
      let top = null;
      for (const ev of bears) {
        for (const m of (ev.markets || [])) {
          if (m.yes != null) { top = m; break; }
        }
        if (top) break;
      }
      if (top) {
        polyOk = true;
        // v1.108.0 — cent rounding keeps yes+no at exactly 100 (no 51¢/50¢).
        const yesC380 = Math.round(top.yes * 100);
        const noC380 = top.no != null ? 100 - yesC380 : null;
        polyHTML =
          '<div class="desk-poly-row">' +
          '<span class="desk-chip yes"><span class="k">' + CF.esc(top.yesLabel || "Yes") + '</span><b>' + yesC380 + "¢</b></span>" +
          (noC380 != null
            ? '<span class="desk-chip no"><span class="k">' + CF.esc(top.noLabel || "No") + '</span><b>' + noC380 + "¢</b></span>"
            : "") +
          '<a class="dim" href="' + CF.esc(top.url) + '" target="_blank" rel="noopener" title="' +
          CF.esc(top.question) + '">Polymarket ↗</a></div>';
      }
    } catch (e2) { /* quiet */ }

    /* v1.197.0 — the desk reads the sky where the game is: the
       kickoff line now takes the game itself, so an away week paints
       the venue city's weather (CF.venueWeatherFor under the hood)
       instead of going silent, and the source pill below names
       game-day weather only when a line actually painted. */
    let wxHTML = "";
    if (CF.kickoffWeatherHTML) {
      try { wxHTML = await CF.kickoffWeatherHTML(g); } catch (e3) { wxHTML = ""; }
    }

    // v1.69.0 — fan-facing status copy: the pill names the live sources feeding
    // the desk in plain words, not developer shorthand.
    if (pill) {
      const bits = [];
      bits.push(src === "live" ? "Live schedule" : "Schedule snapshot");
      if (lineOk) bits.push("Wire line");
      if (polyOk) bits.push("Polymarket");
      if (wxHTML) bits.push("Game-day weather");
      // v1.94.0 — the pill names its sources AND when they were last read.
      CF.freshStamp(pill, bits.join(" · "), Date.now());
      pill.className = "tag";
    }

    deskPainted = true; // v1.204.0 — a real desk is on the page now
    root.innerHTML =
      '<div class="desk-accent" aria-hidden="true"></div>' +
      '<div class="desk-head">' +
      '<div class="desk-kicker"><span class="k">Next kickoff</span></div>' +
      '<div class="desk-match">' + CF.esc(matchup) + "</div>" +
      '<div class="desk-when dim"><b>' + CF.esc(CF.fmtDate(g.date)) + "</b> · " +
      CF.esc(CF.kickoffTime(g.date) || "TBD") +
      (g.tv ? " · TV " + CF.esc(g.tv) : "") +
      (g.home ? " · Home · Soldier Field" : " · Away") +
      "</div></div>" +
      (wxHTML || "") +
      '<div class="desk-grid">' +
      '<div class="matchup-stat"><span class="k">Rest</span><div class="v">' + CF.esc(restBit) +
      '</div><div class="s">' + CF.esc(restSub) + "</div></div>" +
      '<div class="matchup-stat"><span class="k">Last meeting</span><div class="v">' + CF.esc(lastBit) +
      '</div><div class="s">' + CF.esc(lastSub) + "</div></div>" +
      "</div>" +
      (histHTML
        ? '<div class="desk-hist-wrap"><span class="k">Recent vs ' + CF.esc(g.oppAbbr || "OPP") +
          "</span>" + histHTML + "</div>"
        : "") +
      (wireHTML || polyHTML
        ? '<div class="desk-markets">' +
          (wireHTML
            ? '<div class="desk-mkt"><span class="k">Wire line</span>' + wireHTML + "</div>"
            : "") +
          (polyHTML
            ? '<div class="desk-mkt"><span class="k">Polymarket</span>' + polyHTML + "</div>"
            : "") +
          "</div>"
        : '<div class="desk-markets"><div class="dim" style="font-size:13px">No wire line or Bears market right now · <a href="odds.html">Odds →</a></div></div>') +
      // v1.69.0 — footnote is pure provenance now: the section header already
      // carries the "Full desk →" link, so the old "Games Sunday desk →"
      // duplicate read like leftover developer scaffolding.
      '<p class="src-note" style="margin-top:12px;margin-bottom:0">Rest &amp; recent meetings come from the season log.</p>';
  }

  /* ---------- odds / Polymarket pulse (compact, near week clock) ---------- */
  function formatLineBits(line) {
    if (!line || !line.lines || !line.lines.length) return null;
    const l = line.lines[0];
    const bits = [];
    if (l.spread) {
      const h = (typeof l.spread === "object") ? (l.spread.home != null ? l.spread.home : (l.spread.away != null ? -l.spread.away : null)) : l.spread;
      if (h != null) bits.push({ k: "Spread", v: Number(h) === 0 ? "PK" : String(h) });
    }
    if (l.total != null) bits.push({ k: "O/U", v: String(l.total) });
    if (l.ml) {
      // v1.244.0 — no raw away fallback for the ML bit (see
      // formatDeskLineBits): a one-sided moneyline paints no
      // ML bit, never the opponent's price.
      const m = (typeof l.ml === "object") ? (l.ml.home != null ? l.ml.home : null) : l.ml;
      if (m != null) bits.push({ k: "ML", v: String(m) });
    }
    return bits.length ? { book: l.book || "Wire", bits } : null;
  }

  async function loadOddsPulse() {
    const root = CF.$("#odds-pulse");
    const pill = CF.$("#odds-pulse-pill");
    if (!root) return;
    let gameLabel = "";
    let gameId = null;
    try {
      const sc = await CF.API.getSchedule();
      const ng = CF.API.nextBearsGameFromSchedule(sc.data);
      if (ng) {
        gameId = ng.id;
        gameLabel = (ng.home ? "vs " : "@ ") + (ng.oppAbbr || ng.opp) + " · " + CF.fmtDate(ng.date);
      }
    } catch (e) { /* schedule quiet */ }

    let wireHTML = "";
    let wireOk = false;
    let wireAnswered = false; // v1.204.0 — the wire feed answered (vs threw)
    try {
      const r = await CF.API.getOdds();
      wireAnswered = true;
      const line = CF.API.oddsForGame(r.data, gameId);
      const fmt = formatLineBits(line);
      if (fmt) {
        wireOk = true;
        wireHTML =
          '<div class="pulse-block">' +
          '<div class="pulse-label">Wire line' + (gameLabel ? ' · ' + CF.esc(gameLabel) : "") + "</div>" +
          '<div class="pulse-chips">' +
          fmt.bits.map((b) => '<span class="pulse-chip"><span class="k">' + CF.esc(b.k) + '</span><b>' + CF.esc(b.v) + "</b></span>").join("") +
          "</div>" +
          '<div class="pulse-sub">' + CF.esc(fmt.book) + ' · <a href="odds.html">full board →</a></div>' +
          "</div>";
      }
    } catch (e) { /* odds quiet */ }

    let polyHTML = "";
    let polyOk = false;
    let polyAnswered = false; // v1.204.0 — the market feed answered (vs threw)
    try {
      const events = await CF.API.getPolymarket(80);
      polyAnswered = true;
      const bears = CF.API.polymarketBears(events);
      let top = null;
      for (const ev of bears) {
        for (const m of (ev.markets || [])) {
          if (m.yes != null) { top = m; break; }
        }
        if (top) break;
      }
      if (top) {
        polyOk = true;
        // v1.108.0 — cent rounding keeps yes+no at exactly 100 (no 51¢/50¢).
        const yes = Math.round(top.yes * 100);
        const noC = top.no != null ? 100 - yes : null;
        polyHTML =
          '<div class="pulse-block">' +
          '<div class="pulse-label">Polymarket pulse</div>' +
          '<div class="pulse-q">' + CF.esc(top.question) + "</div>" +
          '<div class="pulse-chips">' +
          '<span class="pulse-chip yes"><span class="k">' + CF.esc(top.yesLabel || "Yes") + '</span><b>' + yes + "¢</b></span>" +
          (noC != null ? '<span class="pulse-chip no"><span class="k">' + CF.esc(top.noLabel || "No") + '</span><b>' + noC + "¢</b></span>" : "") +
          "</div>" +
          '<div class="pulse-sub"><a href="' + CF.esc(top.url) + '" target="_blank" rel="noopener">market ↗</a> · <a href="odds.html">more →</a></div>' +
          "</div>";
      }
    } catch (e2) { /* poly quiet */ }

    if (!wireOk && !polyOk) {
      // v1.204.0 — if NEITHER feed even answered, this beat is a
      // miss, not news: keep the pulse already on the page. A feed
      // that answered with no line/market still paints the honest
      // empty state below.
      if (!wireAnswered && !polyAnswered && oddsPainted) {
        if (pill) { pill.textContent = "Refresh unavailable · previous view"; pill.className = "tag"; }
        return;
      }
      if (pill) { pill.textContent = "quiet"; pill.className = "tag"; }
      root.innerHTML =
        '<div class="pulse-empty dim">No live line or Bears market right now' +
        (gameLabel ? " (next: " + CF.esc(gameLabel) + ")" : "") +
        '. <a href="odds.html">Odds board →</a></div>';
      oddsPainted = true; // the honest empty is a definitive paint too
      return;
    }
    if (pill) {
      // v1.94.0 — the pill says when the pulse was last read, not just its source.
      CF.freshStamp(pill, (wireOk && polyOk) ? "wire + poly" : (wireOk ? "wire" : "polymarket"), Date.now());
      pill.className = "tag";
    }
    oddsPainted = true; // v1.204.0
    root.innerHTML = wireHTML + polyHTML;
  }

  /* ---------- week clock (practice → media → gameday → film) ---------- */
  function weekPhaseFromGame(game, schedGame) {
    const g = (game && (game.home || game.away) && (game.home.abbr === "CHI" || game.away.abbr === "CHI"))
      ? game
      : schedGame;
    if (!g || !g.date) {
      return {
        active: "practice",
        note: "Schedule is quiet — Midweek default. Practice notes and the wire stay warm until the next kickoff lands.",
        pill: "fallback",
      };
    }
    const kick = new Date(g.date).getTime();
    if (isNaN(kick)) {
      return { active: "practice", note: "Kickoff time unclear — showing the Midweek practice beat.", pill: "fallback" };
    }
    const hours = (kick - Date.now()) / 3600e3;
    const when = CF.fmtDate(g.date) + (CF.kickoffTime(g.date) ? " · " + CF.kickoffTime(g.date) : "");
    const opp = g.opp || (g.away && g.home ? ((g.home.abbr === "CHI" ? g.away.abbr : g.home.abbr)) : "opponent");
    if (game && game.state === "in") {
      return { active: "gameday", note: "<b>Live now</b> — board is the beat. " + CF.esc(when), pill: "live" };
    }
    if (game && game.state === "post" && hours > -60) {
      return { active: "film", note: "<b>Final in the books</b> — film &amp; numbers until the next week starts. " + CF.esc(when), pill: "film" };
    }
    if (hours <= 30) {
      return { active: "gameday", note: "<b>Gameday window</b> vs " + CF.esc(String(opp)) + " — " + CF.esc(when), pill: "gameday" };
    }
    if (hours <= 72) {
      return { active: "media", note: "<b>Media week</b> — pressers &amp; the wire before " + CF.esc(when), pill: "media" };
    }
    if (hours <= 120) {
      return { active: "practice", note: "<b>Practice week</b> toward " + CF.esc(String(opp)) + " · " + CF.esc(when), pill: "practice" };
    }
    return { active: "practice", note: "Next up: <b>" + CF.esc(String(opp)) + "</b> · " + CF.esc(when) + " — facility days first.", pill: "practice" };
  }

  function paintWeekClock(phase) {
    const root = CF.$("#week-clock");
    const note = CF.$("#week-clock-note");
    const pill = CF.$("#week-clock-pill");
    if (!root) return;
    const deep = {
      practice: "practice.html#tracker",
      media: "news.html#news-list",
      gameday: "games.html#board",
      film: "stats.html#lastbox",
    };
    CF.$$(".week-clock-phase", root).forEach((el) => {
      const key = el.getAttribute("data-phase");
      const on = key === phase.active;
      el.classList.toggle("is-active", on);
      el.setAttribute("aria-current", on ? "step" : "false");
      if (deep[key]) el.setAttribute("href", deep[key]);
    });
    if (note) note.innerHTML = phase.note;
    if (pill) {
      pill.textContent = phase.pill || "week";
      pill.className = "tag" + (phase.pill === "live" ? " live" : "");
    }
    if (CF.applyGamedayMode) {
      const hot = phase.active === "gameday" || phase.pill === "live";
      CF.applyGamedayMode(hot, phase.pill === "live" ? "live" : (hot ? "gameday" : ""));
    }
  }

  async function loadWeekClock() {
    let game = null, schedGame = null;
    let answered = false; // v1.204.0 — at least one source answered
    try {
      const sb = await CF.API.getScoreboard();
      answered = true;
      game = CF.API.bearsGameFromScoreboard(sb.data);
      /* v1.115.0 — the nightly-baked scoreboard can sit ~24h stale after a
         game (a "pre" game whose kickoff is past the 6h grace window). The
         week clock used to crown that stale game the active GAMEDAY phase —
         hours <= 30 catches negative hours too — so a calm Wednesday read
         "gameday NOW vs the team that already played". The stale-pre game
         gets the same guard as the hero (v1.114.0) and the clock falls back
         to the schedule's true next game. */
      if (CF.API.preGameKickoffStale(game)) game = null;
    } catch (e) { /* board quiet */ }
    try {
      const sc = await CF.API.getSchedule();
      answered = true;
      schedGame = CF.API.nextBearsGameFromSchedule(sc.data);
    } catch (e2) { /* schedule quiet */ }
    /* v1.204.0 — total silence on a refresh keeps the phase already
       on the clock: the fallback phase below is a first-paint (or
       genuinely schedule-less) state, and crowning a calm Midweek
       fallback over a real gameday phase because both feeds
       blinked would be a false phase change. The clock's pill is a
       phase label, not a freshness claim, so the kept phase needs
       no admission — it simply stays true. */
    if (!answered && clockPainted) return;
    clockPainted = !!(game || schedGame);
    paintWeekClock(weekPhaseFromGame(game, schedGame));
  }



  /* ---------- film-room teaser (after a final) ----------
     Compact last-box leaders when a completed Bears game is fresh —
     deep-links to stats last-box + games. Hidden when nothing final. */
  function filmLeaderCell(l) {
    // The separating space lives INSIDE the dim span's text so naive text
    // extraction keeps it ("Case Keenum QB · CHI", not "Case KeenumQB · CHI").
    return CF.esc(l.player) +
      (l.pos || l.teamAbbr
        ? '<span class="dim">' + CF.esc(" " + [l.pos, l.teamAbbr].filter(Boolean).join(" · ")) + "</span>"
        : "");
  }

  async function loadFilmRoom() {
    const root = CF.$("#film-room");
    const pill = CF.$("#film-room-pill");
    const section = CF.$("#film-room-section");
    if (!root) return;
    let last = null;
    let filmSchedFailed = false; // v1.204.0 — the schedule threw (vs answered with no last game)
    try {
      const r = await CF.API.getSchedule();
      const rows = CF.API.scheduleList(r.data);
      const now = Date.now();
      last = rows
        .filter((g) => new Date(g.date).getTime() < now - 3 * 3600e3 && g.scoreMe != null && g.scoreOpp != null)
        .sort((a, b) => new Date(b.date) - new Date(a.date))[0];
    } catch (e) { filmSchedFailed = true; /* schedule quiet */ }
    if (!last) {
      // v1.204.0 — a schedule that never answered keeps the teaser
      // on the page; one that answered with no completed game
      // still hides it below.
      if (filmSchedFailed && filmPainted) {
        if (pill) { pill.textContent = "Refresh unavailable · previous view"; pill.className = "tag"; }
        return;
      }
      if (section) section.hidden = true;
      root.innerHTML = "";
      filmPainted = false;
      if (pill) { pill.textContent = "quiet"; pill.className = "tag"; }
      return;
    }
    // Keep teaser warm for ~5 days after the final — otherwise hide.
    const ageH = (Date.now() - new Date(last.date).getTime()) / 3600e3;
    if (ageH > 120) {
      if (section) section.hidden = true;
      root.innerHTML = "";
      filmPainted = false;
      if (pill) { pill.textContent = "archived"; pill.className = "tag"; }
      return;
    }
    try {
      const ev = await CF.API.bearsGameEvent(last.id);
      const c = (ev.competitions || [])[0] || {};
      const leaders = (CF.API.eventLeaders(ev) || []).filter((leader) => leader.teamAbbr === "CHI").slice(0, 4);
      const site = last.home ? "vs" : "@";
      const score = String(last.scoreMe) + "–" + String(last.scoreOpp);
      const result = CF.API.meetingResult(last) || "Final";
      if (section) section.hidden = false;
      if (pill) {
        pill.textContent = "last final";
        pill.className = "tag";
      }
      filmPainted = true; // v1.204.0
      root.innerHTML =
        '<div class="film-room-card">' +
        '<div class="film-room-head">' +
        '<div class="film-kicker"><span class="k">Film room</span></div>' +
        '<div class="film-match"><b>' + CF.esc(result + " ") + "</b>" +
        CF.esc(site + " " + (last.oppAbbr || last.opp || "OPP") + " ") +
        '<span class="dim">' + CF.esc(score + " · " + CF.fmtDate(last.date)) + "</span></div>" +
        "</div>" +
        (leaders.length
          ? '<div class="film-leaders" role="list">' +
            leaders.map((l) =>
              '<div class="film-leader" role="listitem">' +
              '<span class="k">' + CF.esc(l.label) + "</span>" +
              '<span class="film-who">' + filmLeaderCell(l) + "</span>" +
              '<span class="film-line">' + CF.esc(l.display) + "</span></div>"
            ).join("") +
            "</div>"
          : '<p class="dim" style="margin:8px 0 0;font-size:13px">Leaders quiet on the wire — score still stands.</p>') +
        '<div class="film-actions">' +
        '<a class="btn small" href="stats.html#lastbox">Full last box →</a>' +
        '<a class="btn small" href="games.html">Games log →</a>' +
        '<a class="btn small" href="stats.html">Stats →</a>' +
        "</div></div>";
    } catch (e2) {
      // v1.204.0 — the event feed missing a refresh keeps the
      // teaser already on the page instead of hiding the section.
      if (filmPainted) {
        if (pill) { pill.textContent = "Refresh unavailable · previous view"; pill.className = "tag"; }
        return;
      }
      if (section) section.hidden = true;
      root.innerHTML = "";
      if (pill) { pill.textContent = "feed quiet"; pill.className = "tag"; }
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    for (const [fn, interval] of [[loadMatchup,30000],[loadStandings,300000],[loadNorth,60000],[loadNews,300000],[loadInjuries,300000],[loadWeekClock,60000],[loadOddsPulse,60000],[loadSundayDesk,60000],[loadFilmRoom,120000]]) {
      fn(); CF.refresh.register(fn, interval);
    }
    /* v1.195.0 — Share sends the resolved game out: the platform share
       sheet where one exists, the clipboard (with a "Link copied"
       answer in the label) where it doesn't. A cancelled sheet changes
       nothing; an unavailable path says so, briefly, in the label. */
    const shareBtn195 = CF.$("#ng-share");
    let shareTimer195 = 0;
    shareBtn195.addEventListener("click", async () => {
      if (!shareGame195) return;
      const status = await CF.shareGame(shareGame195);
      if (status !== "copied" && status !== "unavailable") return;
      const original195 = shareBtn195.innerHTML;
      shareBtn195.textContent = status === "copied" ? "✓ Link copied" : "Share unavailable";
      clearTimeout(shareTimer195);
      shareTimer195 = setTimeout(() => { shareBtn195.innerHTML = original195; }, 2400);
    });
    CF.$("#prediction-toggle").addEventListener("click", () => {
      const form = CF.$("#prediction-form");
      form.hidden = !form.hidden;
      CF.$("#prediction-toggle").setAttribute("aria-expanded", String(!form.hidden));
      if (!form.hidden) { updatePredictionDiff(); CF.$("#prediction-bears").focus(); }
    });
    for (const id of ["#prediction-bears", "#prediction-other"]) {
      CF.$(id).addEventListener("input", updatePredictionDiff);
    }
    CF.$("#prediction-form").addEventListener("submit", (event) => {
      event.preventDefault();
      if (!predictionGame || !event.target.reportValidity()) return;
      const bears = Number(CF.$("#prediction-bears").value), other = Number(CF.$("#prediction-other").value);
      const opponent = predictionGame.home.abbr === "CHI" ? predictionGame.away.abbr : predictionGame.home.abbr;
      let stored = false;
      try { localStorage.setItem("cf.pick." + predictionGame.id, JSON.stringify({ bears, other })); stored = true; } catch (_) { /* storage unavailable */ }
      show("#prediction-status", "Your pick: CHI " + bears + " · " + opponent + " " + other + (stored ? ". Saved on this device." : ". Storage is unavailable; your pick lasts for this visit."));
    });
  });
})();
