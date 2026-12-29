/* Runs on every page: copy buttons and the offline worker. */
import { copy } from "./ui.js";
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-copy]");
  if (b) copy(b.dataset.copy, b.dataset.done || "Copied");
});
if ("serviceWorker" in navigator && location.protocol === "https:" && window === window.top)
  navigator.serviceWorker.register("sw.js").catch(() => {});
for (const ad of document.querySelectorAll(".adsbygoogle")) if (ad.dataset.adSlot) { try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch { /* blocked */ } }
