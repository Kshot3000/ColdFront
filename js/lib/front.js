/* The season drawn as a weather map front.
   Wins are cold-front triangles, losses are warm-front domes, and both grow
   with the margin. Drawn across on wide screens and down the page on phones. */
import { esc, gameUrl, score, shortDay, statusText, vs, weekName } from "./ui.js";

const size = (m) => 12 + Math.min(Math.abs(m), 28) / 28 * 44; // 12 to 56 px

/* `across`: tooth points up or down. Otherwise it points right or left. */
function mark(g, across) {
  const L = 60, half = 20; // each cell is 40 wide along the front, 120 deep
  let shape = "";
  if (g.bye) shape = "";
  else if (g.result === "W") { const s = size(g.margin); shape = across ? `<path class="win" d="M2 ${L}L20 ${L - s}L38 ${L}Z"/>` : `<path class="win" d="M${L} 2L${L + s} 20L${L} 38Z"/>`; }
  else if (g.result === "L") { const s = size(g.margin); shape = across ? `<path class="loss" d="M4 ${L}A16 ${s} 0 0 0 36 ${L}Z"/>` : `<path class="loss" d="M${L} 4A${s} 16 0 0 0 ${L} 36Z"/>`; }
  else if (g.result === "T") shape = `<circle class="loss" cx="${across ? half : L}" cy="${across ? L : half}" r="7"/>`;
  else shape = across ? `<path class="next" d="M8 ${L}L20 ${L - 18}L32 ${L}"/>` : `<path class="next" d="M${L} 8L${L + 18} 20L${L} 32"/>`;
  return across
    ? `<svg viewBox="0 0 40 120" preserveAspectRatio="none" aria-hidden="true"><line x1="0" x2="40" y1="${L}" y2="${L}"/>${shape}</svg>`
    : `<svg viewBox="0 0 120 40" preserveAspectRatio="none" aria-hidden="true"><line y1="0" y2="40" x1="${L}" x2="${L}"/>${shape}</svg>`;
}

export function seasonFront(games) {
  const list = games.filter((g) => g.type === 2);
  const rows = [];
  list.forEach((g, i) => {
    const prev = list[i - 1];
    if (prev && g.week - prev.week === 2) rows.push({ bye: true, week: g.week - 1 });
    rows.push(g);
  });
  rows.push(...games.filter((g) => g.type === 3));
  const next = rows.find((g) => !g.bye && !g.done);
  return `<ol class="front">${rows.map((g) => g.bye
    ? `<li class="bye"><span class="cell"><span class="who">Bye</span>${mark(g, true)}${mark(g, false)}<span class="pts"></span></span></li>`
    : `<li${g === next ? ' class="is-next"' : ""}><a class="cell" href="${gameUrl(g)}" aria-label="${esc(`${weekName(g)}, ${vs(g)}: ${g.done ? `${g.result === "W" ? "won" : g.result === "L" ? "lost" : "tied"} ${score(g)}` : shortDay(g)}`)}">
        <span class="who"><span class="at">${g.isHome ? "" : "at "}</span><b class="nick">${esc(g.them.nick)}</b><b class="abbr">${esc(g.them.abbr)}</b></span>${mark(g, true)}${mark(g, false)}<span class="pts">${g.done ? score(g) : g.state === "in" ? "Live" : esc(g.called || shortDay(g).replace(/^\w+, /, ""))}</span></a></li>`).join("")}</ol>`;
}
