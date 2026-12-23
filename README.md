# Muzika

Small static web app that pulls live track and artist data from multiple music providers, normalizes each provider's JSON into one shared shape, and merges matching items into a single card with links to every provider that has them.

## Live providers (no API keys)

| Provider | Class | Tracks | Artists | How |
| --- | --- | --- | --- | --- |
| iTunes Search API | `ItunesProvider` | yes | yes | `fetch()` — JSON + CORS, no key |
| Deezer API | `DeezerProvider` | yes | yes | JSONP (`output=jsonp`) because Deezer sends no CORS header |

Only the two live providers in `app/providers/` are registered; they hit the real APIs on every search and every home-chart load, so there are no local JSON catalogues.

## Featured home screen (charts, not a search)

- **iTunes**: Top Songs RSS (`https://itunes.apple.com/us/rss/topsongs/limit=10/json`, keyless, CORS) enriched with one `lookup` request for full track metadata. iTunes has no top-artists feed, so its featured artists are the unique artists from that top-songs chart.
- **Deezer**: charts via JSONP — `/chart/0/tracks?limit=10` and `/chart/0/artists?limit=10`.
- `MusicService.featured()` merges those charts with the same grouping/dedupe rules as search. No artist name is hardcoded for the home screen.

## Run locally

```bash
python3 -m http.server 8080
```

Open `http://localhost:8080`.

## Run with Docker

```bash
docker build -t musicmap .
docker run --rm -p 8080:80 musicmap
```

Open `http://localhost:8080`. The image is plain `nginx:alpine` serving the static files with gzip and cache headers.

## Architecture (low coupling, SRP)

```
┌──────────────────────┐
│       MusicView      │  DOM rendering only; no fetch, no merge
└──────────▲───────────┘
           │ render(result, providers, viewMode, featured)
┌──────────┴───────────┐
│   MusicController    │  state: query, active providers, viewMode, debounce, stale-run guard
└──────────▲───────────┘
           │ search(query, ids) / featured(ids)
┌──────────┴───────────┐
│     MusicService     │  Promise.allSettled, normalize → group/merge, errors
└──────────▲───────────┘
           │ depends only on the ProvideMusic contract
   ┌───────┴───────────┐
   │    ProvideMusic   │  abstract base: id, label, search(query), featured()
   └──▲─────────────▲──┘
      │             │
┌─────┴─────┐ ┌─────┴──────┐
│  Itunes   │ │  Deezer    │  adapters: raw JSON / JSONP → normalized shapes
│ Provider  │ │ Provider   │
└───────────┘ └────────────┘
```

- **ProvideMusic** — the contract. Defines `id`, `label`, `async search(query)` and `async featured()`, both returning `{ tracks, artists }`. Nothing else in the codebase knows provider-specific JSON.
- **ItunesProvider / DeezerProvider** — adapters only. They call the provider, unwrap its response and return normalized objects. Adding a provider means one new class extending `ProvideMusic`.
- **MusicService** — business logic only. Runs providers in parallel with `Promise.allSettled`, aggregates results and per-provider errors, merges tracks/artists into groups with one entry per provider. Knows nothing about the DOM.
- **MusicController** — UI state and flow. Holds the query, active providers, debounce timer and a run counter to discard stale responses. Calls the service and passes results to the view.
- **MusicView** — DOM only. Builds chips, cards, artist rows and the status line from the already-processed result. No fetching, no merging.
- **main.js** — composition root: instantiates providers, service, view, controller and calls `controller.init()`.

## UI layout (dark dashboard)

Diagrammes PlantUML en français : `docs/architecture-fr.md` (`docs/sequence.puml`, `docs/classes.puml`, `docs/composants.puml` + PNG rendus).

The landing screen is **Featured**, loaded from provider charts via `MusicService.featured()` (no search query; input empty). Typing a query switches to search results; clearing the field returns to Featured. Clicking the **logo** or the **All** nav item returns to the Featured home screen and clears the query (featured results are cached so returning is instant; provider toggles refetch). `Tracks` / `Artists` filter whichever content is currently shown.

```
┌──────────────┬────────────────────────────────────────────────────┐
│ Muzika       │  [ ⌕  Search…                    ]   status        │
│              ├────────────────────────────────────────────────────┤
│ BROWSE       │  Featured Tracks                                   │
│ • All        │  ┌────────┐ ┌────────┐ ┌────────┐ ┌────────┐       │
│   Tracks     │  │ cover  │ │ cover  │ │ cover  │ │ cover  │       │
│   Artists    │  └────────┘ └────────┘ └────────┘ └────────┘       │
│              │  title      title      title      title           │
│ PROVIDERS    │  artist     artist     artist     artist           │
│ ● iTunes     │  album      album      album      album            │
│ ● Deezer     │  [iTunes]   [Deezer]                              │
│              │                                                    │
│ TRY SEARCHING│  Featured Artists                                  │
│ daft punk    │  (pic)     (pic)      (initials)   (pic)           │
│ frank ocean  │  Daft Punk Frank Ocean Radiohead   Tame Impala     │
└──────────────┴────────────────────────────────────────────────────┘
```

- Image handling: track artwork comes from iTunes (`600x600bb`, search or lookup) or Deezer (`cover_big`/`cover_medium`); artist photos come from Deezer (`picture_xl` → `picture_big` → `picture_medium`). On merged cards the primary provider's cover fills the tile and each other provider's cover appears as a small thumbnail in the bottom-left stack. iTunes' artist search and Top Songs feed return no photo, so iTunes-only artists fall back to a deterministic gradient with initials. Broken image URLs fall back the same way via the `error` listener.
- While a request is in flight, `MusicView.setLoading()` hides the result groups and shows three accent dots animated in the center of the content area; `render()` clears the loader and restores the cards. `prefers-reduced-motion` disables the bounce.

## Normalized shapes

Track:

```js
{
  provider: "deezer",
  id: "67238732",
  title: "Instant Crush (feat. Julian Casablancas)",
  artist: "Daft Punk",
  album: "Random Access Memories",
  artwork: "https://cdn-images.dzcdn.net/.../500x500-000000-80-0-0.jpg",
  durationMs: 337000,
  url: "https://www.deezer.com/track/67238732",
  isrc: "USQX91300105"
}
```

Artist:

```js
{
  provider: "deezer",
  id: "27",
  name: "Daft Punk",
  genre: null,
  country: null,
  note: "37 albums · 5.3M fans",
  url: "https://www.deezer.com/artist/27",
  image: "https://cdn-images.dzcdn.net/.../500x500-000000-80-0-0.jpg"
}
```

## Cross-provider merge (`MusicService`)

- Tracks merge on `slug(baseTitle(title)) + slug(primaryArtist(artist))`. `baseTitle` strips `(feat. …)` / `- Remastered`-style suffixes; `primaryArtist` cuts at `feat.`, `ft.`, `&`, `,` so `"Daft Punk, Pharrell Williams & Nile Rodgers"` (iTunes) and `"Daft Punk feat. Pharrell Williams"` (Deezer) both map to `daft-punk`.
- Artists merge on `slug(name)`.
- Only one entry per provider is kept per group (duplicate Deezer edits collapse into one chip). Merged cards show the provider chips to indicate which providers carry the track; no numeric badge.

## Project layout

```
index.html
assets/style.css
nginx.conf
Dockerfile
package.json
app/
  main.js               composition root
  core/
    ProvideMusic.js     provider contract (search + featured)
    MusicService.js     aggregation, merging, errors
  providers/
    ItunesProvider.js   live fetch adapter + RSS charts
    DeezerProvider.js   live JSONP adapter + charts
  ui/
    MusicController.js  query/state/debounce/featured flow
    MusicView.js        DOM rendering + loading dots
  utils/
    format.js           slug, title/artist normalization, duration, palette
docs/
  architecture-fr.md    PlantUML diagrams + class roles (French)
  sequence.puml         sequence diagram source
  sequence.png
  classes.puml          class diagram source
  classes.png
  composants.puml       component diagram source
  composants.png
assets/
  style.css
  logo.svg
  fonts/
```

## Adding a provider

1. Create `app/providers/<Name>Provider.js` with a class extending `ProvideMusic`.
2. Set `id`, `label` in the constructor and implement `search(query)` and `featured()`, both returning `{ tracks, artists }` in the shapes above.
3. Add it to the array in `app/main.js`. Filter chips, error reporting and merging pick it up automatically.

For keyed APIs (Spotify, Apple Music), put the secret exchange in a small server-side proxy and have the provider call that proxy; the browser never holds credentials.

## Branding

- Name: **Muzika**; logo mark in `assets/logo.svg` (equalizer-M glyph, used in the sidebar and as the favicon).
- Display font: self-hosted **MuseoModerno** variable (`assets/fonts/museomoderno-latin*.woff2`, Google Fonts, OFL) used for the brand, section headings, track titles and artist names via `--font-display` in `assets/style.css`. Body/meta text stays system sans.
