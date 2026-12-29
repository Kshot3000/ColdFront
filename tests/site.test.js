import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { build, sitemap } from "../scripts/build.mjs";
import * as B from "../js/lib/bears.js";

const root = new URL("..", import.meta.url), read = (f) => fs.readFileSync(new URL(f, root), "utf8"), has = (f) => fs.existsSync(new URL(f, root));
const data = (n) => JSON.parse(read(`data/${n}.json`));
const pages = build();

test("built pages match src (run: npm run build)", () => {
  for (const [f, html] of pages) assert.ok(read(f) === html, `${f} is out of date`);
  assert.equal(read("sitemap.xml"), sitemap(pages));
});
test("every address from the old site still works", () => {
  for (const f of ["index", "news", "games", "highlights", "stats", "odds", "injuries", "practice", "team", "about", "404"]) assert.ok(has(`${f}.html`), f);
  assert.equal(read("CNAME").trim(), "coldfronthq.com");
});
test("local links, images and scripts exist, and each page has one h1", () => {
  for (const [f, html] of pages) {
    for (const [, u] of html.matchAll(/(?:href|src|srcset)="([^"]+)"/g)) {
      if (/^(https?:|tel:|#|\/$)/.test(u)) continue;
      assert.ok(has(u.split(/[?#]/)[0]), `${f} -> ${u}`);
    }
    assert.ok((html.match(/<h1/g) || []).length <= 1, f);
    const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
    assert.equal(new Set(ids).size, ids.length, `${f} repeats an id`);
  }
});
test("ads, wallets and referral links are intact", () => {
  for (const [f, html] of pages) assert.match(html, /client=ca-pub-3316742664595468/, f);
  const all = pages.map((p) => p[1]).join("");
  for (const s of ["9372124334", "6745960998", "9688828263", "3GnR7TWBXAB3pPztBWpNF4LMNEX5yX8vZK", "9fcM5RWnAjmP4vx5bnW6yohB6H9bLq8sJbaPLHtwZLtQPB32Pvy", "addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v", "vLoDh9A8ch54gJmkbqrE?referrer=fancyjaguar1280", "kalshi.com/t/9g8izs5o"]) assert.ok(all.includes(s), s);
  assert.match(read("ads.txt"), /pub-3316742664595468/);
});
test("saved data agrees with itself", () => {
  const games = B.bearsGames(data("season")), r = B.record(games);
  const chi = data("standings").flatMap((d) => d.teams).find((t) => t.abbr === "CHI");
  // The two feeds can be a few minutes apart right after a game.
  assert.ok(Math.abs(r.w + r.l + r.t - (chi.w + chi.l + chi.t)) <= 1, `${r.text} vs ${B.recordText(chi)}`);
  for (const g of games.filter((x) => x.done)) {
    const s = JSON.parse(read(`data/games/${g.id}.json`));
    assert.equal(B.bearsGames({ games: [s.game] })[0].us.score, g.us.score, g.id);
  }
  const sum = (c, k) => data("players").reduce((n, p) => n + (p.cats[c]?.[k] || 0), 0);
  const team = data("team-stats").us, near = (a, b) => Math.abs(a - Number(b.replace(/,/g, ""))) <= 60;
  assert.ok(near(sum("passing", "passingYards"), team["passing.passingYards"]) || r.n === 0);
});
