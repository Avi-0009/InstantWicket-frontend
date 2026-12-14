# Local interaction regression suite

This Windows test suite needs a matching clean backend checkout, Go, Node, the existing frontend dependencies, Playwright Core 1.66.0 with matching Chromium, Firefox, or WebKit, and an isolated PostgreSQL test cluster. Never point it at application data. Run the modes sequentially.

In the first PowerShell window, start the Vite development server with a loopback API address for this process only.

```powershell
Set-Location D:\InstantWicket\InstantWicket-frontend
$env:VITE_Api = 'http://127.0.0.1:18082/v1'
npm.cmd run dev -- --host 127.0.0.1 --port 15182 --strictPort
```

In a second window set PW_CORE to the absolute directory of the installed playwright-core package. Set IW_AUTH_TEST_DSN privately to a disposable database accepted by the backend's isolatedAuthDB guard (loopback, port 55433, instantwicket_auth_test, sslmode=disable). No production credentials, API server, or mail provider are required.

```powershell
Set-Location D:\InstantWicket\InstantWicket-frontend
foreach ($case in 'desktop','touch','race','chaos','long','pages','keys','edge','away','faults','wickets','expiry') {
  node tests/interaction/run.cjs D:\InstantWicket\Backend-Source-Publication\repo $case
  if ($LASTEXITCODE) { throw "Failed case $case" }
}
```

The launcher overlays a Go test file into the server package for one test invocation. Each run uses a separate disposable schema, migrations and a real loopback HTTP server. The browser routes its API traffic to the ephemeral test port. Test mail goes to a private pipe. Verification, cooldowns and session checks run on the server. No production bypass is built into either application.

- desktop and touch cover registration, setup, scoring through a chase, statistics, settings, logout and recovery. Allow the server's actual one-minute recipient cooldown.
- race uses two authorized sessions. chaos covers interrupted writes, reconciliation, and abandonment.
- long and pages cover pagination, lost match creation responses, public and unassigned access, and fallback links.
- keys covers keyboard, layout and resend. edge exercises errors, an advanced browser clock and empty states.
- away changes navigation while login is pending. faults injects HTTP errors and network loss.
- wickets submits every supported dismissal type, checks the permanent delivery and scorecard, selects and plays the next batter, then undoes both deliveries. It also checks retired hurt, return and the retirement undo boundary.
- expiry checks a short-lived JWT against the real clock and ages a distinct PostgreSQL session through a loopback-only fixture. Both paths verify protected-route recovery after sign-in.

Set IW_BROWSER to firefox or webkit to use a matching Playwright browser installation. It defaults to chromium. Windows WebKit results apply to that Playwright build. Native Safari requires a separate run on Apple hardware.

OTP tests dispatch a synthetic paste with explicit clipboard data and assert the normalized field value before sending the real verification request. Share tests check the exact URL and require the native clipboard write to resolve after clicking Share. They do not request clipboard permissions or read from the system clipboard.

The chaos case prints the two scoring abort records, the corresponding Request failures, and full console diagnostics with source locations and available stacks. Run `node --test tests/interaction/chaos-diagnostics.test.cjs` for the fault-correlation classifier checks.

Checks use Playwright's normal actionability and condition waits. Negative cases deliberately cause rejected HTTP requests and browser network errors. Inspect the final diagnostic summary alongside assertions. Tests never force clicks or retry whole cases automatically.
