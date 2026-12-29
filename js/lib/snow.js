/* Light snow over the lead photo. Off for reduced motion, in hidden tabs,
   and whenever a visitor has switched it off. */
import { store } from "./data.js";
export function snow(host, button) {
  if (!host) return;
  const cv = document.createElement("canvas"), c = cv.getContext?.("2d");
  if (!c) return;
  cv.className = "snow"; cv.setAttribute("aria-hidden", "true"); host.append(cv);
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  let on = store.get("cf.snow") !== "off", raf = 0, W, H, flakes = [], last = 0, seen = true;
  const fit = () => {
    W = host.clientWidth; H = host.clientHeight; const d = Math.min(devicePixelRatio || 1, 2);
    cv.width = W * d; cv.height = H * d; c.setTransform(d, 0, 0, d, 0, 0);
    flakes = Array.from({ length: Math.round(Math.min(130, W * H / 4200)) }, () => ({ x: Math.random() * W, y: Math.random() * H, r: 0.8 + Math.random() ** 2 * 2.6, s: Math.random() * 6.28 }));
  };
  const draw = (t) => {
    raf = requestAnimationFrame(draw);
    const dt = Math.min(50, t - last) / 1000; last = t;
    c.clearRect(0, 0, W, H); c.fillStyle = "#fff"; c.beginPath();
    for (const f of flakes) {
      f.y += (18 + f.r * 16) * dt; f.x += (10 + Math.sin(t / 1400 + f.s) * 12) * dt;
      if (f.y > H + 4) { f.y = -4; f.x = Math.random() * W; } if (f.x > W + 4) f.x = -4;
      c.moveTo(f.x + f.r, f.y); c.arc(f.x, f.y, f.r, 0, 6.29);
    }
    c.fill();
  };
  const sync = () => {
    const run = on && !calm.matches && !document.hidden && seen;
    if (run && !raf) { last = performance.now(); raf = requestAnimationFrame(draw); }
    if (!run && raf) { cancelAnimationFrame(raf); raf = 0; if (!on || calm.matches) c.clearRect(0, 0, W, H); }
    if (button) { button.hidden = calm.matches; button.textContent = on ? "Stop the snow" : "Let it snow"; }
  };
  fit(); new ResizeObserver(fit).observe(host);
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; sync(); }).observe(host);
  document.addEventListener("visibilitychange", sync); calm.addEventListener("change", sync);
  button?.addEventListener("click", () => { on = !on; store.set("cf.snow", on ? "on" : "off"); sync(); });
  sync();
}
