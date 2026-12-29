#!/usr/bin/env node
/* Writes the HTML pages at the repository root from src/.
   Shared parts (head, menu, footer) live here once. Run: npm run build */
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { SITE, SOCIALS } from "../src/site.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const at = (...p) => path.join(ROOT, ...p);
const hash = (f) => createHash("sha256").update(fs.readFileSync(at(f))).digest("hex").slice(0, 8);
const css = `css/site.css?v=${hash("css/site.css")}`;

const MENU = [["games.html", "Games"], ["team.html", "Team"], ["stats.html", "Stats"], ["news.html", "News"], ["injuries.html", "Injuries"], ["highlights.html", "Highlights"], ["odds.html", "Odds"], ["history.html", "History"]];
const REST = [["practice.html", "Visit Soldier Field"], ["about.html", "About"]];
const TABS = [["index.html", "Home", "M3 11 12 4l9 7v9h-6v-6H9v6H3z"], ["games.html", "Games", "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4"], ["team.html", "Team", "M8 4 3 7l2 5 2-1v9h10v-9l2 1 2-5-5-3a4 4 0 0 1-8 0z"], ["news.html", "News", "M4 5h16v14H4zM8 9h8M8 12h8M8 15h5"]];

export const mark = `<svg class="mark" viewBox="0 0 44 30" aria-hidden="true"><path d="M0 21h44v5H0z"/><path d="M3 21 11 3l8 18zM25 21l8-18 8 18z"/></svg>`;

function page(file) {
  const raw = fs.readFileSync(at("src", file), "utf8");
  const m = raw.match(/^<!--([\s\S]*?)-->\n/);
  const meta = JSON.parse(m[1]), body = raw.slice(m[0].length).trim();
  const name = file.replace(".html", ""), url = `${SITE.url}/${name === "index" ? "" : file}`;
  const title = name === "index" ? meta.title : `${meta.title} | The Cold Front`;
  const here = (h) => (h === (meta.under || file) ? ' aria-current="page"' : "");
  const a = ([h, t]) => `<a href="${h}"${here(h)}>${t}</a>`;
  const script = fs.existsSync(at("js/pages", `${name}.js`)) ? `\n<script type="module" src="js/pages/${name}.js?v=${hash(`js/pages/${name}.js`)}"></script>` : "";
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">${name === "404" ? '\n<base href="/">' : ""}
<title>${title}</title>
<meta name="description" content="${meta.description}">
<meta name="theme-color" content="#0b162a">
<meta name="color-scheme" content="light dark">${meta.noindex ? '\n<meta name="robots" content="noindex">' : `\n<link rel="canonical" href="${url}">`}
<meta property="og:site_name" content="The Cold Front">
<meta property="og:type" content="website">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${meta.description}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${SITE.url}/img/og-image.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="The Cold Front, a Chicago Bears fan site">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:site" content="${SITE.handle}">
<link rel="icon" type="image/svg+xml" href="img/favicon.svg">
<link rel="apple-touch-icon" href="img/apple-touch-icon.png">
<link rel="manifest" href="manifest.webmanifest">
<link rel="preload" href="fonts/big-shoulders-display.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="fonts/libre-franklin.woff2" as="font" type="font/woff2" crossorigin>${meta.head ? `\n${meta.head}` : ""}
<link rel="stylesheet" href="${css}">
<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${SITE.ads}" crossorigin="anonymous"></script>
</head>
<body class="p-${name}">
<a class="skip" href="#main">Skip to the page</a>
<header class="top">
<a class="brand" href="index.html">${mark}<span>The Cold Front</span></a>
<nav class="menu" aria-label="Main">${MENU.map(a).join("")}</nav>
</header>
<main id="main">
${body}
</main>
<footer class="foot">
<div class="cols">
<div><p class="brand">${mark}<span>The Cold Front</span></p><p>An independent Chicago Bears fan site, built by <a href="${SITE.x}" target="_blank" rel="noopener">${SITE.handle}</a>. It has no tie to the NFL or the Chicago Bears.</p></div>
<nav aria-label="All pages"><ul>${[...MENU, ...REST].map((x) => `<li>${a(x)}</li>`).join("")}</ul></nav>
<nav aria-label="Bears elsewhere"><ul>${SOCIALS.map(([t, u]) => `<li><a href="${u}" target="_blank" rel="noopener">${t}</a></li>`).join("")}</ul></nav>
</div>
<div class="tip"><button class="btn ghost" type="button" data-copy="${SITE.btc}" data-done="Bitcoin address copied. Thank you.">Tip in bitcoin</button><a href="about.html#donate">Other ways to help</a></div>
<p class="fine">Scores and stats come from ESPN, forecasts from the National Weather Service, market prices from Polymarket.</p>
</footer>
<nav class="tabs" aria-label="Quick">${TABS.map(([h, t, d]) => `<a href="${h}"${here(h)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>${t}</a>`).join("")}<button type="button" popovertarget="sheet"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>More</button></nav>
<div id="sheet" class="sheet" popover><nav aria-label="More pages">${[...MENU.filter(([h]) => !TABS.some(([t]) => t === h)), ...REST].map(a).join("")}</nav></div>
<script type="module" src="js/lib/site.js?v=${hash("js/lib/site.js")}"></script>${script}
</body>
</html>
`;
}

export function build() {
  return fs.readdirSync(at("src")).filter((f) => f.endsWith(".html")).map((f) => [f, page(f)]);
}
export function sitemap(pages) {
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.filter(([, h]) => !h.includes('content="noindex"')).map(([f]) => `  <url><loc>${SITE.url}/${f === "index.html" ? "" : f}</loc></url>`).join("\n")}\n</urlset>\n`;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const pages = build();
  for (const [f, html] of pages) fs.writeFileSync(at(f), html);
  fs.writeFileSync(at("sitemap.xml"), sitemap(pages));
  console.log(`Built ${pages.length} pages`);
}
