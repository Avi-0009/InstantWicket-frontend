# InstantWicket — Frontend

A responsive live cricket scoring and match analytics application built with React, TypeScript and Vite. Follow matches, organize squads, record deliveries and explore player performance from desktop or mobile.

**[Live application](https://instantwicket.vercel.app/)** · **[Backend repository](https://github.com/Avi-0009/InstantWicket-backend/tree/source-clean)**

## Features

- Public match discovery, live scorecards, player profiles, career history and analytics.
- Email verification, email or phone sign-in, password recovery and protected account settings.
- T10, T20, ODI and custom limited-overs matches with flexible squads, guest players, common players, solo batting, toss and optional umpire assignment.
- Ball-by-ball scoring, extras, free hits, supported dismissals, retirement and return, undo, innings transitions and match results.
- Responsive navigation, theme preferences, shareable match and player links, search, filters and pagination.
- Server-authoritative scoring, stale-action protection, request reconciliation after interrupted writes and session synchronization across tabs.

See the backend's [cricket lifecycle documentation](https://github.com/Avi-0009/InstantWicket-backend/blob/source-clean/docs/cricket-lifecycle.md) for supported playing conditions and limitations. DLS and super overs are not implemented.

## Technology

| Area | Stack |
| --- | --- |
| UI | React, TypeScript, Tailwind CSS, Radix UI, Lucide, Framer Motion |
| Build and routing | Vite, React Router |
| Data and state | TanStack Query, Axios, Zustand, Zod |
| Charts and feedback | Chart.js, react-chartjs-2, react-hot-toast |
| Verification | ESLint, TypeScript, Node tests, Playwright |
| Hosting | Vercel |

## Local development

Install Node.js (a compatible Node 24 LTS release is recommended) and npm. Start a matching local backend using its README.

```bash
npm ci
cp .env.example .env
npm run dev
```

On Windows PowerShell, use `Copy-Item .env.example .env` instead of `cp` if preferred. Edit `.env` to point to your local API:

```dotenv
VITE_Api=http://localhost:8080/v1
```

The variable name is case-sensitive and the URL must include `/v1`. For LAN testing, use the backend machine's LAN IP and allow the actual frontend origin in the backend's `CORS_ORIGINS`. Vite exposes `VITE_` variables to browser code; never put secrets in them.

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start Vite development server |
| `npm run build` | Typecheck and build production assets |
| `npm run lint` | Run ESLint |
| `npm run preview` | Preview the production build locally |

## Project structure

```text
src/
  Api/          HTTP client and authentication requests
  components/   Feature-based UI components
  hooks/        React Query and shared hooks
  layouts/      Routed application shells
  pages/        Route components
  store/        Client state and preferences
  types/        API contracts
  utils/        Error and formatting helpers
  lib/          Shared application logic
  styles/       Application styles
tests/         Regression and interaction checks
```

Use shared API types, `getApiError`, and the `@/` source alias. Gate polling on page visibility and match lifecycle. Use the existing notification system instead of `alert()`; do not force reloads to hide state synchronization defects.

## Routes and access

| Path | Access |
| --- | --- |
| `/` | Public dashboard |
| `/players`, `/player_stats/:id` | Public player discovery and profiles |
| `/matches`, `/match/:id` | Public match discovery and details |
| `/auth` | Sign-in and registration |
| `/settings` | Authenticated account |
| `/new-match` | Authenticated match setup |
| `/match/live`, `/matches/:matchId/score` | Protected scoring routes |

The backend remains the authority for authorization: only the match creator or assigned umpire may perform scoring writes.

## Reliability and testing

The December 2026 interaction reliability release addressed blocked fielder clicks, stale selections, profile loading races, cross-tab logout, late authentication responses, stale score data and interrupted scoring requests.

```bash
npm run lint
npm run build
node --test tests/interaction/chaos-diagnostics.test.cjs
```

The [interaction suite](tests/interaction/README.md) documents the pinned Playwright Core 1.66.0 runner, browser setup and disposable PostgreSQL requirements. It exercises the real Go API, authentication, cricket scoring, concurrent writes, session expiration and fault recovery. Never run it against production data.

Release verification covered Chromium, Windows Playwright WebKit and Firefox functional workflows. The Firefox chaos run passed its functional assertions but returned exit code 1 because of a diagnostic classifier mismatch. The classifier correction passed nine targeted unit tests and offline replay of the captured diagnostics; it was not rerun end to end in Firefox. Native Safari was not tested.

## Deployment

The production frontend uses Vercel and the `main` branch. Set the production `VITE_Api` to `https://instantwicket-backend.onrender.com/v1`. The SPA routing and legacy hostname redirect are configured through `vercel.json` and the Vercel project domains.

Deploy compatible backend changes first, verify readiness and authentication capability, then publish the frontend. Preserve the official domain and existing production configuration.
