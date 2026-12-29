import test from "node:test";
import assert from "node:assert/strict";
import * as N from "../js/lib/normalize.js";
import * as B from "../js/lib/bears.js";

globalThis.localStorage = { getItem: () => null, setItem() {} };
const UI = await import("../js/lib/ui.js");

const ev = (o = {}) => ({
  id: o.id || "1", date: o.date || "2026-10-04T17:00Z", timeValid: o.timeValid ?? true, seasonType: { type: o.type || 2 }, week: { number: o.week || 4 },
  competitions: [{ status: { type: { state: o.state || "post", name: o.name || "STATUS_FINAL", shortDetail: "Final" } }, venue: { fullName: "Soldier Field" }, odds: o.odds,
    competitors: [
      { homeAway: o.away ? "away" : "home", team: { id: 3, abbreviation: "CHI", displayName: "Chicago Bears", shortDisplayName: "Bears" }, score: o.us ?? { value: 24, displayValue: "24" } },
      { homeAway: o.away ? "home" : "away", team: { id: o.opp || 8, abbreviation: "DET", displayName: "Detroit Lions", shortDisplayName: "Lions" }, score: o.them ?? "17" }] }],
});
const g = (o) => N.ours(N.game(ev(o)));
const t = (abbr, w, l, id, x = {}) => ({ abbr, id, nick: abbr, w, l, t: 0, clinch: null, ...x });

test("scores parse from ESPN's object and string forms", () => {
  assert.deepEqual([g().us.score, g().them.score, g().result, g().margin], [24, 17, "W", 7]);
  assert.equal(g({ away: true, us: "3", them: "9" }).result, "L");
  assert.equal(g({ us: "20", them: "20" }).result, "T");
});
test("a scheduled 0-0 is not a result, and neither is a postponed game", () => {
  const s = g({ state: "pre", us: "0", them: "0" });
  assert.deepEqual([s.us.score, s.done, s.result], [null, false, null]);
  assert.equal(g({ name: "STATUS_POSTPONED", us: "0", them: "0" }).done, false);
});
test("the season keeps its record when ESPN moves on to the postseason", () => {
  const s = N.season({ season: { year: 2026 }, events: [ev({ id: "1" }), ev({ id: "9", type: 1 })] }, { season: { year: 2026 }, events: [ev({ id: "2", type: 3, date: "2027-01-17T18:00Z" })] });
  const games = B.bearsGames(s);
  assert.equal(games.length, 2, "preseason is left out");
  assert.equal(B.record(games).text, "1-0");
  assert.equal(B.record(games, 3).text, "1-0");
});
test("front page focus: live, then just finished, then next", () => {
  const now = Date.parse("2026-10-05T00:00Z"), next = g({ id: "2", state: "pre", date: "2026-10-11T17:00Z" });
  assert.equal(B.focus([g(), g({ id: "3", state: "in" })], now).mode, "live");
  assert.equal(B.focus([g(), next], now).mode, "final");
  assert.equal(B.focus([g(), next], now + 864e5).mode, "next");
  assert.equal(B.focus([g(), next], now + 30 * 864e5).mode, "over", "a stale scheduled game is never next");
});
test("win-the-North line only appears when it is mathematically true", () => {
  const next = g({ id: "n", state: "pre", week: 17 }), won = g({ id: "w" }), lost = g({ id: "w", us: "3", them: "30" });
  const north = (det, min = [10, 5]) => [t("CHI", 12, 3, "3"), t("DET", ...det, "8"), t("MIN", ...min, "16"), t("GB", 8, 7, "9")];
  assert.equal(B.winsNorth(next, [won, next], north([11, 3])), true, "tie at 13-4 falls to the Bears on a season sweep");
  assert.equal(B.winsNorth(next, [lost, next], north([11, 3])), false, "a split series is not enough");
  assert.equal(B.winsNorth(next, [won, next], north([11, 3], [12, 3])), false, "Minnesota could still finish ahead");
  assert.equal(B.winsNorth(next, [won, next], north([10, 5])), true);
  const done = north([10, 5]); done[0].clinch = "z";
  assert.equal(B.winsNorth(next, [won, next], done), false, "already won");
});
test("division line", () => {
  assert.equal(B.northLine([t("CHI", 12, 3), t("Lions", 11, 3)]), "The Bears lead the Lions by half a game.");
  assert.equal(B.northLine([t("CHI", 10, 5), t("Lions", 12, 3)]), "The Bears trail the Lions by 2 games.");
  assert.equal(B.northLine([t("CHI", 10, 5), t("Lions", 10, 5)]), "The Bears and Lions are level at the top.");
});
test("injury wording: unknown is never healthy, unavailable is always out", () => {
  assert.equal(N.severity("Active"), 0);
  for (const s of ["Out", "Injured Reserve", "Suspended", "Suspension", "PUP", "Inactive", "Physically Unable to Perform"]) assert.equal(N.severity(s), 4, s);
  assert.equal(N.severity("dtd"), 1);
  assert.equal(N.severity("Something new"), 2);
});
test("betting line reads from the Bears' side", () => {
  const o = [{ spread: -4.5, overUnder: 51.5 }];
  assert.equal(UI.lineText(g({ state: "pre", odds: o })), "Bears favored by 4.5");
  assert.equal(UI.lineText(g({ state: "pre", away: true, odds: o })), "Bears getting 4.5");
  assert.equal(UI.lineText(g({ state: "pre", odds: [{ spread: 0 }] })), "Pick ’em");
  assert.equal(UI.lineText(g({ state: "pre", odds: [{ details: "x" }] })), null, "no spread, no line");
});
test("games without a set time keep their Eastern date", () => {
  const x = g({ state: "pre", date: "2027-01-10T05:00Z", timeValid: false });
  assert.equal(UI.day(x), "Sunday, January 10");
  assert.equal(UI.time(x), "Time to be announced");
  assert.equal(UI.time(g({ date: "2027-01-03T21:25Z" })).replace(/\s/g, " "), "3:25 PM CT");
});
test("calendar files fold at 75 octets and unfold to the same text", () => {
  const x = { ...g({ state: "pre" }), tv: "Fox – ESPN – a very long list of broadcasters that needs folding" };
  const ics = UI.calendar(x);
  for (const l of ics.split("\r\n")) assert.ok(new TextEncoder().encode(l).length <= 75, l);
  assert.match(ics.replace(/\r\n /g, ""), /that needs folding\. https:\/\/coldfronthq\.com\/game\.html#1/);
  assert.match(UI.calendar({ ...x, timeSet: false, date: "2027-01-10T05:00Z" }), /DTSTART;VALUE=DATE:20270110/);
});
test("text from feeds cannot become markup or script links", () => {
  assert.equal(UI.esc(`<img src=x onerror="a">'`), "&lt;img src=x onerror=&quot;a&quot;&gt;&#39;");
  assert.equal(UI.link("javascript:alert(1)"), "#");
});
test("weather index climbs with cold and wind", () => {
  const a = B.frontIndex({ f: 75, mph: 5 }), b = B.frontIndex({ f: 30, mph: 12 }), c = B.frontIndex({ f: -5, mph: 30, sky: "Heavy Snow" });
  assert.ok(a.score < 10 && b.score > 45 && c.score === 100, `${a.score} ${b.score} ${c.score}`);
  assert.equal(B.kickoffWeather({ ...g({ state: "pre" }), venue: "Lambeau Field" }, []), null);
});
test("score calls", () => {
  assert.equal(B.pickVerdict({ bears: 24, other: 17 }, g()), "You called it exactly.");
  assert.match(B.pickVerdict({ bears: 30, other: 20 }, g()), /^Right result/);
  assert.match(B.pickVerdict({ bears: 10, other: 20 }, g()), /^Wrong result/);
  assert.equal(B.pickVerdict({ bears: 24, other: 17 }, g({ state: "in" })), null);
});
test("live scoreboard and stale markets", () => {
  assert.deepEqual(N.markets([{ slug: "a", markets: [
    { question: "Will Chicago Bears win the 2026 NFC North?", outcomePrices: '["0.635","0.365"]', volume: "100" },
    { question: "Will the Bears make the 2027 NFL Playoffs?", outcomePrices: '["1","0"]', volume: "900", closed: true },
    { question: "Will Tyreek Hill sign with the Chicago Bears?", outcomePrices: '["0.1","0.9"]', volume: "900" }] }]).map((m) => [m.label, m.chance]), [["Win the NFC North", 63.5]]);
});
