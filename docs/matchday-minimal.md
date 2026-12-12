# Matchday Minimal

This checkpoint implements the approved mobile hierarchy at 390 × 844:
compact app chrome, a greeting and New match action, a dark scoreboard,
Around the ground filters and rows, then personal career numbers. Desktop
keeps the existing route shell and places the featured match and feed in
adjacent columns at 768 px and above. The prior Matchday photograph and
design proposal are archived in the review backup.

## Appearance

The three existing theme IDs and their storage key are retained. Pure
electric yellow is the shared brand accent, and yellow actions use black
text. Core neutrals use equal RGB channels. Volt Arena retains a warm
canvas and glass tint. The scoreboard and docks share the dark surface
tokens in `src/styles/tokens.css`, while errors and success retain their
functional colors.

Both docks use the same route list and active state. Classic is the default
when a stored preference is absent or invalid. The preference is independent
of the color theme and stored only on the device. Capsule sizing uses a
60 px outer height and 12 px nominal horizontal inset. Its active surface
slides within the equal-width route tracks. The profile and Create controls
retain their current destination when styles change. The dock previews use
the same track, glyphs, variant rules, and color tokens as the actual docks.

## API and timing

- `GET /matches` supplies matches for All, Live (API `ongoing`), Completed
  and Abandoned. Featured selection favors a live match the signed-in user
  can score, then a live public match, then a ready fixture or recent result.
- `GET /scoring/live/:id` supplies the active batting side, runs, wickets,
  legal balls, and chase target. The match summary remains available when
  live detail cannot refresh. The chase indicator uses target minus current
  runs and overs limit × 6 minus legal deliveries.
- A known innings at zero shows its recorded zero. A side without innings
  evidence shows a dash. The feed distinguishes an ongoing fixture with no
  scoring yet from one already live.
- `GET /player_stats/:id` supplies career runs, wickets and matches. Missing
  inputs render dashes or an unavailable state instead of numeric fallbacks.
- A visible, connected page refreshes its read queries. When the connection
  drops, the open page keeps its last available scores and marks them offline.
  Cold offline startup would require a future caching feature.
- The UI formats the overs limit as returned by the API. It does not infer a
  named competition format, official logos, or unsupported chase adjustments.

Framer Motion drives the capsule selection, score changes and feed fades.
Existing reduced-motion rules still apply. FE-01 notification timing,
dismissal, and server-confirmed success rules are retained. No scoring
mutation retries are introduced.

## Later work

Preserve the current authentication layout and animations. The future
registration flow must support email and phone number, with server-validated
six-digit OTPs sent exclusively by email, following the ForgePath pattern.
Keep guest access, existing players, and separate InstantWicket email
configuration. Live scoring redesign awaits its own visual approval.
