import { load } from "../lib/data.js";
import { put, esc, dateOnly, $, unavailable } from "../lib/ui.js";
const v = (await load("videos")) || [];
const clean = (t) => t.replace(/\s*\|\s*(Chicago Bears|\d{4} (NFL|Regular) Season.*)$/i, "").replace(/^HIGHLIGHTS:\s*/i, "");
const card = (x) => `<li><button type="button" data-v="${esc(x.id)}" data-t="${esc(x.title)}"><img src="https://i.ytimg.com/vi/${esc(x.id)}/hqdefault.jpg" alt="" loading="lazy" onerror="this.remove()"><b>${esc(clean(x.title))}</b><span class="fine">${x.src === "nfl" ? "NFL" : "Chicago Bears"}, ${dateOnly(x.at)}</span></button></li>`;
if (!v.length) put("#reels", unavailable("The video list", "https://www.youtube.com/@ChicagoBears", "YouTube"));
else {
  put("#reels", `<ul class="vids">${v.filter((x) => x.reel).map(card).join("")}</ul>`);
  put("#more", `<ul class="vids">${v.filter((x) => !x.reel).map(card).join("")}</ul>`);
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-v]");
  if (!b) return;
  put("#player", `<div class="frame"><iframe src="https://www.youtube-nocookie.com/embed/${b.dataset.v}?autoplay=1&rel=0" title="${esc(b.dataset.t)}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></div><p><b>${esc(clean(b.dataset.t))}</b> <a href="https://www.youtube.com/watch?v=${b.dataset.v}" target="_blank" rel="noopener">Open on YouTube</a></p>`);
  $("#player").scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
});
