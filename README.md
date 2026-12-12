# InstantWicket — Frontend

React + TypeScript + Vite client for the InstantWicket live cricket scoring app.

## Setup

```bash
npm install
cp .env.example .env    # then point VITE_Api at your backend
npm run dev
```

The API base URL must include the `/v1` prefix. When testing on a phone over
your LAN, use your machine's LAN IP in `VITE_Api` and add that origin to the
backend's `CORS_ORIGINS`.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Vite dev server (bound to `0.0.0.0` for LAN testing) |
| `npm run build` | Typecheck (`tsc -b`) then production build |
| `npm run lint` | ESLint over the whole project |
| `npm run preview` | Serve the production build locally |

Both `tsc -b` and `eslint .` are currently clean; keep them that way.

## Layout

```
src/
  Api/          axios instance + auth calls (token & 401 handling live here)
  components/   presentational components, grouped by feature
  hooks/        React Query hooks, one module per resource
  layouts/      shells that wrap routed pages
  pages/        one component per route
  store/        zustand stores (auth, theme) persisted to localStorage
  types/api.ts  shapes returned by the Go API — import these, don't re-declare
  utils/        pure helpers (overs formatting, API error extraction)
```

### Conventions

- **Types come from `src/types/api.ts`.** Anything crossing the network should
  use those interfaces rather than a locally redeclared shape or `any`.
- **Errors go through `getApiError`** (`src/utils/apiError.ts`) instead of
  `catch (e: any) { e.response?.data?.error }`.
- **Use `@/` for imports** from `src` — the alias is configured in both
  `vite.config.ts` and `tsconfig.app.json`.
- **Polling queries must be gated** on `usePageVisible()` and, where relevant,
  on whether the match has finished. Unconditional `refetchInterval` is the
  app's main source of idle traffic.
- **No `alert()`** — the app uses `react-hot-toast` everywhere.

## Deploying

Hosted on Vercel; `vercel.json` rewrites all paths to `index.html` for the SPA
router. Set `VITE_Api` in the Vercel project settings to the API's base URL
including `/v1` � `.env` is gitignored and never reaches the build.

**Deploy the backend before this client.** It relies on endpoints and response
fields added in the same release: `GET /player_stats/:id/matches`, the
`status=` filter on `GET /matches`, and `total`/`has_more` in that response.
Shipping the client first leaves profile match history empty, makes every
match-list tab show all statuses, and hides "Load More".

## Routes

| Path | Auth | Notes |
| --- | --- | --- |
| `/` | public | Dashboard, live matches |
| `/players`, `/player_stats/:id` | public | Player directory and profiles |
| `/matches`, `/match/:id` | public | Match list and detail |
| `/auth` | public | Sign in / sign up |
| `/settings` | protected | Profile and theme |
| `/new-match` | protected | Match setup wizard |
| `/match/live`, `/matches/:matchId/score` | protected | Live scoring |

Being signed in is necessary but not sufficient to score a match: the API only
accepts scoring writes from the match's creator or its nominated umpire.
