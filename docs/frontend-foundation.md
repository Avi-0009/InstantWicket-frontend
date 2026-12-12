# FE-01 visual foundation

## Theme and surface conventions

Sport Editorial is the CSS and bootstrap default. The root theme controls the
semantic values for canvas, surface, copy, accents, actions, statuses, focus, glass
and charts. Midnight Stadium is the dark color scheme. Volt Arena keeps dark
copy and dark actions on a warm canvas. The brand yellow is separate from accent
ink and the foreground on a filled action.

The pre-paint script and Zustand read the same storage key. The old dark preference
maps to Midnight Stadium. The old light preference and unknown values map to Sport
Editorial. When storage is unavailable, the current page still supports the theme
selector and the next load starts with Sport Editorial.

The reusable surfaces are `glass-surface` (theme adaptive), `glass-light`,
`glass-dark`, `glass-warm` and `foundation-card` (solid). Glass starts with an
opaque fallback, then applies a bounded tint and 12 px blur in browsers that support
it. Inputs, scoring surfaces, and the toast text area use solid colors. Inverse glass
uses its own foreground and focus color.

Geist supplies interface text. Space Grotesk supplies display headings and the
wordmark. Scores and statistics use tabular numerals. Both variable fonts are
local assets with their SIL Open Font License files. The font sources are the
[Geist upstream project](https://github.com/vercel/geist-font) and
[Space Grotesk upstream project](https://github.com/floriankarsten/space-grotesk),
distributed through the [Google Fonts repository](https://github.com/google/fonts).
The app makes no remote font requests at runtime.

Controls use a 10 px radius and the default button and select targets are 44 px.
Panels use a 16 px radius. Floating elements use a larger radius and a stronger
shadow. Color and entry transitions have separate duration tokens. CSS, Framer
Motion and Chart.js honor reduced motion.

The innings comparison uses recorded totals. Delivery history is required for
a cumulative score progression chart. Player analytics use recorded career counts.
Run composition subtracts runs attributed to fours and sixes from total runs and
labels the remainder as other runs.

## Notification conventions

Use `notify.success`, `notify.error`, `notify.warning`, `notify.info`, or
`notify.track` from `src/lib/notifications.ts`. Use `notify.apiError` for API
failures with a user-facing fallback. Rendered messages contain approved local
copy and selected plain-language translations of known response codes or conflicts.
Raw response bodies and exception strings stay out of the renderer.

A repeated message of the same severity updates the existing toast. An async
operation replaces its loading message by ID after it settles. Callers still own
their pending state and error handling. A toast never triggers another scoring
write. Alerts use assertive announcements for failures and polite announcements
for other states. Pause timers during hover or keyboard focus. The renderer shows
at most two notices and uses safe-area offsets away from the scoring pad. The
profile dialog hosts notices inside its focus boundary during a save.

## Authentication follow-up

- Registration will support an email address and phone number.
- Follow ForgePath's secure email verification and password recovery pattern
  with server-validated six-digit OTPs and branded transactional emails.
- Deliver OTPs exclusively by email. SMS OTP is out of scope.
- Preserve guest access and the existing registration and sign-in animations.
- Evaluate Brevo using separate InstantWicket configuration and credentials.

## Tooling

Playwright MCP covers viewport, keyboard, accessibility-tree, console, and
network inspection. Node REPL covers token contrast checks. Component behavior
comes from the existing Radix UI and React Hot Toast packages. Use direct
official [Radix UI documentation](https://www.radix-ui.com/primitives/docs/overview/introduction)
and [React Hot Toast documentation](https://react-hot-toast.com/docs/use-toaster).
[Context7](https://github.com/upstash/context7) is an option for versioned documentation
lookup. [shadcn MCP](https://ui.shadcn.com/docs/mcp) is an option for browsing approved
component registries. Both are optional and neither is required for this checkpoint.
[Figma MCP](https://developers.figma.com/docs/figma-mcp-server/) can provide design
context if there is an authorized design file to read. Use read-only file access
for a design review. [Chrome DevTools MCP](https://github.com/ChromeDevTools/chrome-devtools-mcp)
can supplement Playwright when a browser performance trace is needed.
Use existing Playwright accessibility snapshots and manual keyboard checks first.
[axe-core](https://github.com/dequelabs/axe-core) can add repeatable automated checks
in a later checkpoint. No tool installation is required for this foundation.
