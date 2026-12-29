/* "Call the score": a prediction kept on this device only. */
import { pickVerdict } from "./bears.js";
import { esc, pickOf, put, toast } from "./ui.js";
import { store } from "./data.js";

export function pickBlock(el, g) {
  if (!el || !g || g.them.abbr === "TBD") return;
  const saved = pickOf(g.id);
  if (g.state !== "pre") {
    const v = pickVerdict(saved, g);
    return put(el, saved ? `<p class="call"><b>Your call: Bears ${esc(saved.bears)}, ${esc(g.them.nick)} ${esc(saved.other)}.</b> ${v ? esc(v) : "Locked in at kickoff."}</p>` : "");
  }
  const box = (id, label, val) => `<div class="stepper"><label for="${id}">${esc(label)}</label><div><button type="button" data-step="-1" aria-label="One less for ${esc(label)}">−</button><input id="${id}" name="${id}" type="number" inputmode="numeric" min="0" max="99" required value="${esc(val)}"><button type="button" data-step="1" aria-label="One more for ${esc(label)}">+</button></div></div>`;
  put(el, `<form class="pick"><h2>Call the score</h2><div class="pick-row">${box("pick-bears", "Bears", saved?.bears ?? 24)}${box("pick-other", g.them.nick, saved?.other ?? 17)}<button class="btn" type="submit">${saved ? "Change my call" : "Save my call"}</button></div><p class="fine">${saved ? "Saved on this device. You can change it until kickoff." : "Saved on this device only. Come back after the game to see how you did."}</p></form>`);
  const form = el.querySelector("form");
  if (form.dataset.on) return;
  form.dataset.on = "1";
  form.addEventListener("click", (e) => {
    const d = Number(e.target.dataset?.step);
    if (!d) return;
    const i = e.target.parentElement.querySelector("input");
    i.value = Math.min(99, Math.max(0, (Number(i.value) || 0) + d));
  });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (Date.now() >= Date.parse(g.date) && g.timeSet) return toast("The game has kicked off, so calls are closed.");
    const v = { bears: Number(form["pick-bears"].value), other: Number(form["pick-other"].value) };
    if (!store.set(`cf.pick.${g.id}`, v)) return toast("This browser isn’t letting the site save your call.");
    toast(`Saved: Bears ${v.bears}, ${g.them.nick} ${v.other}`);
    el.__html = null; pickBlock(el, g);
  });
}
