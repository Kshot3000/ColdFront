# The Cold Front

An independent Chicago Bears fan site: https://coldfronthq.com

It is a static site on GitHub Pages. There are no packages to install and no server.

## How it works

- `src/` holds the page content. `npm run build` wraps it in the shared head, menu and footer from `scripts/build.mjs` and writes the `.html` files at the root. Edit `src/`, never the root pages.
- `src/site.mjs` holds the owner's details: domain, X handle, AdSense ID, bitcoin address.
- `data/` holds small JSON files made by `scripts/harvest.mjs` from ESPN, the National Weather Service, Google News, YouTube and Polymarket. `.github/workflows/refresh.yml` runs it every three hours, and hourly during Sunday and Monday games.
- Pages paint the saved data first, then ask ESPN for live scores, schedule, standings and news from the visitor's browser. A failed feed keeps its last good copy.
- `js/lib/normalize.js` turns ESPN's payloads into one shape for both paths. `js/lib/bears.js` holds the reasoning, such as whether a win clinches the division. Both are plain functions with tests.

## Commands

```sh
python3 -m http.server 8080   # view the site at http://localhost:8080
npm run build                 # after editing src/, css/ or js/
npm run harvest               # refresh data/ by hand
npm test                      # Node 20.19 or newer
```

## Rules the site keeps

- Nothing is invented. When a number is missing, the page says so and links to a source.
- A scheduled 0-0 is not a score. An unknown injury status is never shown as healthy.
- Player totals are added up from box scores and match ESPN's team totals.
- Regular season and postseason are requested separately, because ESPN's default schedule only returns the current one.
- No team logos. Photo credits are in `img/ATTRIBUTION.txt`.
- Score calls (`cf.pick.<game id>`), favorites (`cf.favorites`) and the snow setting (`cf.snow`) stay in the visitor's browser.
