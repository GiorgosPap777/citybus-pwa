# Λεωφορεία — Citybus PWA

An installable web app for the **citybus.gr** live bus network. Pick your stop from a map, see how
many minutes until each bus arrives, and watch the approaching buses move in real time.

Opens on **Heraklion** by default. **28 of the 30 cities** on the platform work with no
configuration — the app discovers each one by itself.

**Live instance: <https://bus.gpap.cloud>** — open it on your phone and add it to your home screen.

[![Docker Image](https://img.shields.io/docker/v/giorgospap777/citybus-pwa?label=docker&sort=semver)](https://hub.docker.com/r/giorgospap777/citybus-pwa)

> Unofficial community app. It reads the same public API the official site uses.

## Features

- **Map of every stop** in the city, tap one to open it.
- **Live arrivals** — line, destination and minutes, refreshed every 15 seconds. A bus without GPS,
  whose minutes come from the timetable, is marked **≈** so you know not to look for it on the map.
- **Timetable** — the next scheduled departures, rolling into the following days once a stop's
  service has ended (up to a week ahead: *tomorrow*, then weekdays). Shown on its own when no bus is
  due in the next 30 minutes, opened by itself at a quiet stop, and one tap away at a busy one.
- **Buses on the map**, coloured by line, gliding smoothly between updates.
- **Tap a bus to follow it** — draws its route on the map, picks out the stops it still has to call
  at (the ones it has passed fade), counts how many stops away it is, and frames the bus together
  with your stop; **Back** returns to every bus due there.
- **Tell me when it's close** — tap the bell beside a bus and the phone notifies you and vibrates when
  it is 2, 5 or 10 minutes away (your choice, in settings). Works while the app is open or in the
  background; no account, no push server. With notifications off, the app says what happened, and
  when, as soon as you come back to it.
- **A panel that gets out of the way** — drag it down (or just move the map) to shrink it to a strip
  of the next buses, and see the whole map. On a computer or a wide screen it sits beside the map
  instead.
- **Back works like an app** — the phone's back gesture closes settings, stops following a bus, then
  steps back through the stops you opened, and only then leaves the app.
- **Near me** — sorts stops by distance using your phone's GPS, and keeps updating as you walk. In
  another city it offers to switch to it.
- **Stop search** that ignores accents and case — `Πανεπιστήμιο` finds `ΠΑΝΕΠΙΣΤΗΜΙΟ` — and reads
  Greeklish: `panepistimio` and `panepisthmio` find it too. Words match in any order and with any
  ending, so `agios nikolaos` finds `ΑΓΙΟΥ ΝΙΚΟΛΑΟΥ`. Each result shows the lines that stop there,
  which is how to tell apart two stops with the same name.
- **Share a stop** — a link like `/?city=irakleio&stop=0122` opens the app on that stop.
- **Honest when the network isn't** — requests give up after a few seconds instead of hanging, the
  strip of buses says when its minutes are old or the connection is down, and everything retries
  by itself when the network returns.
- **Favourites** — save your home and work stops; they open first, no map needed.
- **Name stops yourself** — tap the pencil beside a stop's name to give it your own ("Home", "Agios
  Minas → port"), for when two stops share a name. The official name stays underneath.
- **Greek and English**, including translated stop, line and city names.
- **Installable** — add to your home screen and it runs like a native app.

## Quick start

### Use the hosted one

<https://bus.gpap.cloud> — nothing to install. On Android open it in Chrome and choose *Add to Home
Screen*; on iOS use Safari's Share sheet.

### Run your own

```bash
docker run -d --name citybus -p 3000:3000 -v citybus-cache:/data giorgospap777/citybus-pwa
```

Open <http://localhost:3000>. Image: [`giorgospap777/citybus-pwa`](https://hub.docker.com/r/giorgospap777/citybus-pwa).

To put it on a domain with HTTPS, see [DEPLOY.md](DEPLOY.md).

### From source, for development

Two terminals. The API server:

```bash
cd server && npm install && npm run dev
```

The front end, which proxies `/api` to it:

```bash
cd web && npm install && npm run dev
```

Then open the URL Vite prints.

For a production-style run, build the front end once and let the server host everything on one port:

```bash
cd web && npm run build && cd ../server && npm start
```

That serves the whole app on `http://localhost:3000`.

**Requires Node 20.12 or newer** (native `fetch`, `--env-file-if-exists`).

## Why there is a server

`rest.citybus.gr` sends CORS headers only for its own origin:

```
access-control-allow-origin: https://irakleio.citybus.gr
vary: Origin
```

Any other origin gets no CORS headers at all, so **a browser cannot call the API directly** from a
domain you control. (`curl` works because curl ignores CORS.) The Node app in `server/` is a thin
proxy that also:

- scrapes each city's bearer token and agency code from that city's own page,
- refreshes the token automatically when it expires — they last 48 hours,
- caches stops and lines for 24 hours, and live arrivals for 10 seconds,
- caps its own request rate to citybus.gr, however many people use it.

That last one matters. The 10-second cache means twenty people watching the same stop produce one
upstream request per 10 seconds instead of twenty. If you fork this, please keep it.

## Configuration

Copy `server/.env.example` to `server/.env`. Everything is optional:

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `3000` | Port to listen on |
| `DEFAULT_CITY` | `irakleio` | City the app opens on — any citybus.gr subdomain slug |
| `DEFAULT_LANG` | `el` | `el` or `en` |
| `CACHE_DIR` | `.cache` | Where stop and line caches persist between restarts |

`DEFAULT_CITY` only sets the starting point. Users pick their own city and language in the app's
settings, stored per browser.

Valid slugs are the citybus.gr subdomains — `irakleio`, `chania`, `patra`, `volos`, `larisa`,
`corfu`, `ioannina`, and so on. The app discovers each city's agency code by itself.

Two of the 30, **`trikala` and `yper-xanthi`**, have a citybus.gr site but no data in the API —
`/stops` and `/lines` both return 404 for their agency codes. They still appear in the city picker
(the list is scraped from citybus.gr). Once the server has tried one and found it empty, the picker
greys it out as "no data"; until then, picking it shows a "this city does not publish stop data"
message. It is an upstream gap, not something this app can fix.

## Deploying

Runs as a single container from the published image. On a server that already has **Nginx Proxy
Manager** in front of it:

```bash
docker compose up -d
```

Then add a proxy host pointing at port `3000` and request a certificate. Full walkthrough, including
the exact NPM settings and the update procedure, is in **[DEPLOY.md](DEPLOY.md)**.

**HTTPS is required, not cosmetic:** installing a PWA and reading GPS both need a secure context.
`localhost` is exempt, so development needs nothing extra.

Without Docker, [Caddy](https://caddyserver.com) in front of `npm start` is the smallest option:

```
bus.example.gr {
    reverse_proxy localhost:3000
}
```

To install on a phone, open the site in Chrome (Android) or Safari (iOS) and choose **Add to Home
Screen**. It then runs full screen with no browser chrome.

## Project layout

```
server/          Express proxy + token manager + cache; serves web/dist in production
  src/citybus.js   all upstream contact lives here
web/             React 19 + Vite + Leaflet PWA
  src/components/  StopMap · StopSheet · HomePanel · SettingsSheet
  src/hooks/       useStops · useLiveArrivals · useSchedule · useGeolocation · useFavourites
                   useStopNames · useArrivalAlert · useRouteSequence · …
AGENTS.md        architecture notes, API reference, and why the tricky code is shaped as it is
DEPLOY.md        putting it on a server behind Nginx Proxy Manager
```

## API

The proxy exposes only what the app needs:

```
GET /api/config                             defaults this deployment started with
GET /api/cities                             all citybus.gr cities
GET /api/:city/stops?lang=el                every stop with coordinates
GET /api/:city/lines?lang=el                lines with colours and routes
GET /api/:city/stops/:code/live?lang=el     arrivals plus live vehicle positions
GET /api/:city/stops/:code/schedule?lang=el next timetabled departures from now
GET /api/:city/lines/:line/routes/:route/shape  one route's street path, simplified
GET /api/:city/routes/:route/sequence       the stops one route calls at, in order
```

City slugs are validated against `[a-z0-9-]` before being interpolated into a hostname, so the proxy
can only ever reach a `citybus.gr` subdomain.

A `404` from the upstream live endpoint means *either* an unknown stop *or* no buses due in the next
30 minutes. The second is far more common, so it is surfaced as "no buses", not as an error.

A city that is not on citybus.gr is a `404`, and stop, line and route codes that the city's stop list
does not contain are answered without asking the upstream. Made-up names cost it nothing.

## Map tiles

Tiles come from OpenStreetMap, which asks that heavy applications not use their public servers. At
community scale this is fine. If it grows, change `TILE_URL` in `web/src/components/StopMap.jsx` to
another provider — it is kept as a constant for exactly that.

## Contributing

`AGENTS.md` is the orientation doc: the API reference, the data quirks, and — most usefully — the
reasoning behind the parts of the code that look over-engineered but are load-bearing. Read it before
changing the polling, caching, or map-fitting logic.

User-facing strings live in `web/src/i18n.js` and need adding in both `el` and `en`.
