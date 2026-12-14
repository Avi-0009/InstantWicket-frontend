// Runs only under the disposable Go test overlay. No shared credentials or storage state.
const playwright = require(process.env.PW_CORE), assert = require('node:assert/strict'), crypto = require("node:crypto");
assert.match(process.env.AUDIT_ADDR, /^127\.0\.0\.1:\d+$/);
const inbox = require("node:readline").createInterface({ input: process.stdin })[Symbol.asyncIterator]();
const origin = "http://127.0.0.1:15182", api = "http://127.0.0.1:18082/v1";
const mode = process.env.CASE, narrow = mode !== 'desktop';
const engine = process.env.IW_BROWSER || 'chromium';
const chaos = { faults: [], network: [], consoleMessages: [], responses: [], pageErrors: [] };
const faultForRequest = new WeakMap();
const consoleReads = [];
let registered = 0, browser, step = '', p, ctx, fail = 0, errors = [], net = [], logs = [], track = [];
const report = (s) => { step = s; console.log('> ' + s); };
const check = (ok, s) => { console.log((ok ? 'PASS ' : 'FAIL ') + s); if (!ok)
    fail++; };
const btn = (s, page = p) => page.getByRole("button", { name: s, exact: typeof s === 'string' });
const link = (s, page = p) => page.getByRole("link", { name: s, exact: typeof s === 'string' });
const act = async (l) => { if (mode === 'touch')
    await l.tap();
else
    await l.click(); };
const click = (s, page) => act(btn(s, page)), goto = path => p.goto(origin + path);
const wait = async (fn, arg, page = p) => page.waitForFunction(fn, arg, { timeout: 5000 });
const label = (s) => p.getByLabel(s, { exact: true });
const fill = (name, v) => p.locator('input[name="' + name + '"]:visible').last().fill(v);
function watch(page) {
    page.setDefaultTimeout(5000);
    page.on('pageerror', e => {
        errors.push(e.name);
        if (mode === 'chaos') chaos.pageErrors.push({ text: e.message, stack: e.stack });
    });
    page.on('console', m => {
        if (!['error', 'warning'].includes(m.type())) return;
        logs.push(m.text().match(/Failed to load resource: (?:net::[A-Z_]+|the server responded with a status of [0-9]+)/)?.[0] ?? m.type());
        if (mode !== 'chaos') return;
        const entry = { type: m.type(), text: m.text(), location: m.location(), step, stacks: [] };
        chaos.consoleMessages.push(entry);
        const reads = m.args().map(arg => arg.evaluate(value =>
            value instanceof Error ? value.stack : null).catch(() => null));
        consoleReads.push(Promise.all(reads).then(stacks => { entry.stacks = stacks.filter(Boolean); }));
    });
    page.on('requestfailed', r => {
        const error = r.failure().errorText;
        net.push([new URL(r.url()).pathname.replace(/[a-f0-9-]{30,}/g, ':id'), error]);
        if (mode === 'chaos') chaos.network.push({
            method: r.method(), url: r.url(), error, step, faultId: faultForRequest.get(r),
        });
    });
    page.on('response', r => {
        if (!r.url().includes('/v1/')) return;
        const method = r.request().method();
        const path = new URL(r.url()).pathname;
        track.push([method, path.replace(/[a-f0-9-]{30,}/g, ':id'), r.status()]);
        if (mode === 'chaos') chaos.responses.push({ method, path, url: r.url(), status: r.status() });
    });
}
const account = i => ({ name: 'Tester ' + i, phone: '800000000' + i, email: 'tester' + i + '@example.invalid', pwd: crypto.randomBytes(i === 1 ? 11 : 3).toString('hex') });
const host = account(1), ump = account(2);
// The fake outbound provider passes codes over a private pipe. Never log them.
async function nextMail() {
    let timer;
    try {
        return (await Promise.race([inbox.next(), new Promise((_, reject) => timer = setTimeout(() => reject(Error('No test mail')), 5000))])).value;
    }
    finally {
        clearTimeout(timer);
    }
}
async function register(a) {
    report('protected redirect + registration ' + a.name);
    await goto('/new-match');
    await label('Email or phone number').waitFor();
    await act(btn(/sign up/i).filter({ visible: true }).first());
    await fill('name', a.name);
    await fill('email', a.email);
    await fill('phone', a.phone);
    await fill('password', 'ab123');
    await fill('confirm', 'ab123');
    await click(/create account/i);
    await p.getByText(/Use at least 6 characters/).waitFor();
    await fill('password', a.pwd);
    await fill('confirm', a.pwd);
    await click('Show password');
    await click('Hide password');
    await click(/create account/i);
    await label("Verification code").waitFor();
    const code = await nextMail();
    registered = Date.now();
    if (a === host) {
        await fill("code", code === '000000' ? '111111' : '000000');
        await click("Verify code");
        await p.getByText('Code invalid or expired.').waitFor();
        check(await btn(/Resend in/).isDisabled(), 'resend cooldown');
    }
    await pasteVerificationCode(code);
    await click('Verify code');
    await p.waitForURL('**/new-match');
    await p.getByText('Choose a format').waitFor();
}
async function pasteVerificationCode(code) {
    assert(typeof code === 'string' && /^[0-9]{6}$/.test(code), 'mail fixture must deliver a six-digit OTP');
    const input = label('Verification code');
    const verify = btn('Verify code');
    await p.getByRole('dialog').locator('form[aria-busy="false"]').waitFor();
    assert(await input.isEnabled(), 'code input must be ready for paste');
    await input.fill(code.slice(0, 5));
    assert(await verify.isDisabled(), 'incomplete code must be rejected');
    const handled = await input.evaluate((el, text) => {
        // Gecko can discard the DataTransfer supplied to the ClipboardEvent constructor.
        // Give React's paste handler an explicit payload and let it update the input.
        const paste = new Event('paste', { bubbles: true, cancelable: true });
        Object.defineProperty(paste, 'clipboardData', {
            value: { getData: type => ['text/plain', 'text'].includes(type) ? text : '' },
        });
        return !el.dispatchEvent(paste);
    }, code.slice(0, 3) + '-' + code.slice(3));
    assert(handled, 'the OTP field must handle the paste event');
    assert(await input.inputValue() === code, 'the OTP handler must preserve all six pasted digits');
    assert(await verify.isEnabled(), 'a complete pasted code must enable verification');
    check(true, 'OTP paste normalizes the code and enables verification');
}

async function assertCopiedShareURL(pathname, message, section = p) {
    const expectedURL = new URL(pathname, origin).href;
    await p.evaluate(() => {
        // Exercise the clipboard fallback on every browser, independently of Web Share support.
        Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
        const clipboard = navigator.clipboard;
        const nativeWrite = clipboard.writeText.bind(clipboard);
        window.__iwVerifiedWrites = [];
        Object.defineProperty(clipboard, 'writeText', {
            configurable: true,
            async value(text) {
                await nativeWrite(text);
                window.__iwVerifiedWrites.push(text);
            },
        });
    });
    try {
        await act(section.getByRole('button', { name: 'Share', exact: true }));
        const success = p.getByText('Link copied.', { exact: true });
        const failure = p.getByText('Could not share this link.', { exact: true });
        await success.or(failure).waitFor();
        assert(await success.isVisible(), 'Share must confirm a successful native clipboard write');
        const written = await p.evaluate(() => window.__iwVerifiedWrites);
        assert.deepEqual(written, [expectedURL], 'Share must write the exact canonical URL once. ' +
            JSON.stringify({expected: expectedURL, written}));
        check(true, message);
    } finally {
        await p.evaluate(() => {
            delete navigator.share;
            delete navigator.clipboard.writeText;
            delete window.__iwVerifiedWrites;
        });
    }
}

async function login(a, phone = false) {
    await label('Email or phone number').fill(phone ? a.phone : a.email);
    await p.locator('input[aria-label="Password"]').fill(a.pwd);
    const size = await p.locator('input[aria-label="Password"]').evaluate(e => e.value.length);
    check(size === a.pwd.length, 'login accepts full registration password');
    if (size !== a.pwd.length)
        return;
    await click("Sign In");
    await p.waitForURL(url => url.pathname != '/auth');
}
async function test() {
    assert(['chromium', 'firefox', 'webkit'].includes(engine), 'unsupported Playwright browser');
    browser = await playwright[engine].launch({ headless: true });
    ctx = await browser.newContext({ viewport: { width: narrow ? 360 : 1440, height: narrow ? 800 : 960 }, hasTouch: mode === 'touch', isMobile: mode === 'touch', reducedMotion: mode === 'touch' ? 'reduce' : 'no-preference' });
    await ctx.route('**/*', r => r.request().url().startsWith(api + '/') ? r.continue({ url: r.request().url().replace('127.0.0.1:18082', process.env.AUDIT_ADDR) }) : /^(http:\/\/127\.0\.0\.1:15182\/|data:|blob:)/.test(r.request().url()) ? r.continue() : r.abort());
    p = await ctx.newPage();
    watch(p);
    if (mode === 'expiry') {
        await register(host);
        const server = 'http://' + process.env.AUDIT_ADDR + '/v1';
        const currentToken = () => p.evaluate(() => JSON.parse(localStorage.getItem('instantwicket-auth')).state.token);
        const authorized = (token, path, method = 'GET') =>
            fetch(server + path, { method, headers: { Authorization: 'Bearer ' + token } });
        const current = await currentToken();
        assert.equal((await authorized(current, '/auth/profile')).status, 200);
        const result = await authorized(current, '/__audit/session?expiry=jwt', 'POST');
        assert.equal(result.status, 200);
        const short = (await result.json()).token;
        assert.equal((await authorized(short, '/auth/profile')).status, 200, 'short-lived token initially works');
        await p.evaluate(token => {
            const key = 'instantwicket-auth';
            const account = JSON.parse(localStorage.getItem(key));
            account.state.token = token;
            localStorage.setItem(key, JSON.stringify(account));
        }, short);
        await p.reload();
        await p.getByText('Choose a format').waitFor();
        await p.waitForURL(url => url.pathname === '/auth' && url.searchParams.get('next') === '/new-match', { timeout: 12000 });
        assert(!(await currentToken()), 'expired browser session should clear');
        assert.equal((await authorized(short, '/auth/profile')).status, 401);
        check(true, 'JWT expires on the real clock and protected route redirects');
        await login(host);
        await p.getByText('Choose a format').waitFor();
        const session = await currentToken();
        assert.equal((await authorized(session, '/auth/profile')).status, 200);
        assert.equal((await authorized(session, '/__audit/session?expiry=database', 'POST')).status, 204);
        assert.equal((await authorized(session, '/auth/profile')).status, 401);
        await goto('/settings');
        await p.waitForURL(url => url.pathname === '/auth' && url.searchParams.get('next') === '/settings');
        assert(!(await currentToken()), 'expired browser session should clear');
        await login(host);
        await p.getByRole('heading', { name: 'Settings' }).waitFor();
        assert.equal((await authorized(await currentToken(), '/auth/profile')).status, 200);
        check(true, 'expired PostgreSQL session rejected and re-login restores the requested page');
        return;
    }
    if (mode === 'keys') {
        report('narrow, tablet and keyboard');
        for (const width of [320, 393, 430, 768, 1024, 1440]) {
            await p.setViewportSize({ width, height: 780 });
            await goto('/');
            await btn("Appearance").waitFor();
            await p.keyboard.press('Tab');
            check(await p.evaluate(() => document.activeElement?.matches('.skip-link') && getComputedStyle(document.activeElement).outlineStyle !== 'none'), width + ' skip focus');
            await p.keyboard.press("Enter");
            await btn('Appearance').press("Space");
            await p.getByText('Midnight Stadium', { exact: true }).click();
            await p.keyboard.press('Escape');
            await wait(() => document.activeElement?.getAttribute('aria-label') === 'Appearance');
            check(await btn("Appearance").evaluate(b => document.activeElement === b), width + ' return focus');
            await act(link('Matches'));
            await p.getByText("No matches in this filter").waitFor();
            check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), width + ' directory width');
            await btn("Live").press("Enter");
            check(await btn("Live").getAttribute("aria-pressed") === 'true', width + ' keyboard filter');
            await act(link("InstantWicket home"));
            await click("Appearance");
            await p.getByText('Sport Editorial', { exact: true }).click();
            await p.keyboard.press('Escape');
            await act(link("Profile"));
            await label("Email or phone number").waitFor();
            check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), width + ' auth width');
            await click("Forgot password?");
            await click("Close verification");
        }
        await p.setViewportSize({ width: 320, height: 720 });
        await goto("/auth");
        await label('Email or phone number').waitFor();
        await click("Sign Up");
        await act(p.locator("div:not([inert]) > p").getByRole("button", { name: "Sign In", exact: true }));
        await click("Sign Up");
        await fill('name', ump.name);
        await fill('email', ump.email);
        await fill('phone', ump.phone);
        await fill('password', ump.pwd);
        await fill('confirm', ump.pwd);
        await click("Create Account");
        await label('Verification code').waitFor();
        const old = await nextMail();
        await btn("Resend code").waitFor({ timeout: 63000 });
        await click("Resend code");
        const current = await nextMail();
        if (old !== current) {
            await fill("code", old);
            await click("Verify code");
            await p.getByText('Code invalid or expired.').waitFor();
        }
        await fill("code", current);
        await click("Verify code");
        await p.waitForURL(origin + '/');
        check(true, "six-character registration, real one-minute resend and supersession");
        return;
    }
    if (mode === 'edge') {
        await p.setViewportSize({ width: 1024, height: 768 });
        await goto('/auth');
        await label("Email or phone number").waitFor();
        await click('SWITCH TO SIGN UP');
        await p.getByText('Create Account', { exact: true }).first().waitFor();
        await click('SWITCH TO SIGN IN');
        await click('Forgot password?');
        await p.clock.install();
        await fill('email', ump.email);
        await click('Send email code');
        await click('Use a different email');
        await fill('email', account(3).email);
        await click('Send email code');
        await label("Verification code").waitFor();
        await p.clock.fastForward(601000);
        await click("Start again");
        await p.keyboard.press('Escape');
        await goto('/__review/motion');
        for (const action of ['Four', 'Six', 'Wicket', 'Free hit', 'Consecutive boundaries'])
            await click(action);
        await register(host);
        await act(link('Matches'));
        await act(link('Home'));
        await act(p.locator('.mm-yellow-action:not(.mm-new-match)').first());
        await act(link('Matches'));
        await act(link("New match"));
        await act(link('Matches'));
        await act(link("Settings"));
        await p.route('**/player_stats/*', r => r.fulfill({ status: 500, json: {} }));
        await p.reload();
        await click(/Edit account and playing styles/);
        await btn("Retry loading profile").waitFor();
        await p.unroute("**/player_stats/*");
        await click('Retry loading profile');
        await btn('Save changes').waitFor();
        await click("Close editor");
        await act(link("Home"));
        await p.route("**/matches/mine**", r => r.fulfill({ status: 500, json: {} }));
        await p.reload();
        await btn('Retry').last().waitFor();
        await p.unroute("**/matches/mine**");
        await act(btn("Retry").last());
        await p.getByText("No hosted or umpired matches yet").first().waitFor();
        check(true, "auth clock, alternate email, empty account and retry actions");
        return;
    }
    if (mode === 'faults') {
        report('errors, guards and navigation');
        await goto('/unknown');
        await act(link("Browse matches"));
        await goto('/missing');
        await act(link('Back to Matchday'));
        await act(link('Sign in').first());
        await act(link('View Live Scores'));
        await act(link('All matches'));
        await act(link('Players').first());
        await p.locator('.player-directory li').first().waitFor();
        await ctx.setOffline(true);
        await p.getByText(/Offline .* Showing saved players/).waitFor();
        await ctx.setOffline(false);
        await p.getByText('Career directory').waitFor();
        await p.route('**/auth/config', r => r.fulfill({ status: 500, json: {} }));
        await goto('/auth');
        await btn('Try again').waitFor();
        await p.unroute('**/auth/config');
        await click('Try again');
        await label('Email or phone number').waitFor();
        await click('Show password');
        await click('Hide password');
        await label('Email or phone number').fill(host.email);
        await p.locator('input[aria-label=Password]').fill(host.pwd);
        for (const status of [400, 401, 403, 404, 409, 429, 500]) {
            await p.route('**/auth/login', r => r.fulfill({ status, json: {} }), { times: 1 });
            await click('Sign In');
            await p.locator('.auth-view form .text-destructive').first().waitFor();
            check(await btn("Sign In").isEnabled(), "login releases after " + status);
        }
        await register(host);
        await goto('/settings');
        await click(/Edit account and playing styles/);
        await p.getByRole('dialog').waitFor();
        await p.locator('select[name=batting]').selectOption('Left Handed');
        await p.locator('select[name=bowling]').selectOption('None');
        await p.locator('input[name=phone]').fill("8000000008");
        await p.route('**/auth/profile', async (r) => r.request().method() === 'PUT' ? r.fulfill({ status: 500, json: {} }) : r.continue({ url: r.request().url().replace('127.0.0.1:18082', process.env.AUDIT_ADDR) }));
        await click("Save changes");
        await btn("Save changes").waitFor();
        check(await p.locator('select[name=batting]').inputValue() === 'Left Handed', 'form retained after failure');
        await p.unroute('**/auth/profile');
        await click("Save changes");
        await p.getByRole('dialog').waitFor({ state: 'hidden' });
        await click(/Edit account and playing styles/);
        await btn("Close editor").waitFor();
        await wait(() => document.querySelector('select[name=batting]')?.value === 'Left Handed');
        check(await p.locator('input[name=phone]').inputValue() === "8000000008", 'phone edit persisted');
        await click("Close editor");
        await p.route('**/matches/mine**', r => r.fulfill({ status: 401, json: {} }));
        await act(link("InstantWicket home"));
        await link("Sign in").first().waitFor();
        await act(link("Profile").first());
        await p.waitForURL('**/auth**');
        check(true, "protected 401 removes session and blocks profile");
        return;
    }
    if (mode === 'away') {
        await register(host);
        await goto('/settings');
        await click('Sign out');
        await p.waitForURL("**/auth");
        let release, hold = new Promise(r => release = r);
        await p.route('**/auth/login', async (r) => {
            const res = await r.fetch({ url: r.request().url().replace('127.0.0.1:18082', process.env.AUDIT_ADDR) });
            await hold;
            await r.fulfill({ response: res });
        }, { times: 1 });
        await label("Email or phone number").fill(host.email);
        await p.locator('input[aria-label=Password]').fill(host.pwd);
        await click("Sign In");
        await btn(/Signing In/).waitFor();
        await act(link("View Live Scores"));
        await act(link("Players"));
        await p.locator('.player-directory li').first().waitFor();
        const returned = p.waitForResponse(r => r.url().includes('/auth/login'));
        release();
        await returned;
        await p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
        check(new URL(p.url()).pathname === '/players' && await link('Sign in').first().isVisible(), 'late sign in does not override guest choice');
        return;
    }
    if (['long', 'pages'].includes(mode)) {
        await register(host);
        report("creation lost response, no duplicate");
        await act(link("Matches"));
        await act(link("Home"));
        await act(p.locator('.mm-new-match'));
        await click("Continue");
        await label("Team A name").fill("Rain");
        await label("Team B name").fill("Wind");
        await act(p.getByText('Allow solo batting'));
        await click("Continue");
        const box = p.getByRole("searchbox");
        const pick = async (i) => { await box.fill('Ro'); await box.fill('Roster 0' + i); await act(p.locator('.fixture-results label').filter({ hasText: 'Roster 0' + i })); };
        await pick(1);
        await click('Deselect Roster 01');
        await pick(1);
        await click('Assign to Rain');
        await pick(2);
        await click("Assign to Wind");
        await click("Continue");
        await click("Rain");
        await click("Bat first");
        let sample, firstId;
        await p.route("**/matches/match", async (r) => {
            sample = r.request().postDataJSON();
            const res = await r.fetch({ url: r.request().url().replace('127.0.0.1:18082', process.env.AUDIT_ADDR) });
            assert.equal(res.status(), 201);
            firstId = (await res.json()).match.id;
            await r.abort('failed');
        }, { times: 1 });
        await click("Create and score");
        await btn("Retry same request").waitFor();
        await p.reload();
        await click("Retry same request");
        await p.waitForURL('**/score');
        check(p.url().endsWith('/' + firstId + '/score'), 'same match confirmed after reload');
        await act(p.getByRole('combobox', { name: 'Striker' }));
        await act(p.getByRole("option", { name: 'Roster 01' }));
        await act(p.getByRole('combobox', { name: 'Bowler' }));
        await act(p.getByRole("option", { name: 'Roster 02' }));
        await click('Start first innings');
        await click('Wicket');
        await click("Bowled");
        await click(/confirm wicket/i);
        await btn("Start second innings").waitFor();
        await click("Undo ball");
        await btn('Dot ball').waitFor();
        await click("Back to match");
        await p.getByText("Match centre", { exact: true }).waitFor();
        report("pagination through real fixtures");
        const server = 'http://' + process.env.AUDIT_ADDR + '/v1';
        const auth = await p.evaluate(() => JSON.parse(localStorage.getItem('instantwicket-auth')).state.token);
        const post = async (path, body) => {
            const r = await fetch(server + path, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + auth }, body: JSON.stringify(body) });
            if (!r.ok)
                throw Error("Fixture write failed: " + r.status);
            return r.json();
        };
        if (mode === 'pages') {
            for (let i = 0; i < 40; i++) {
                const board = await (await fetch(server + '/scoring/live/' + firstId)).json();
                await post('/scoring/ball', { request_id: crypto.randomUUID(), expected_delivery_sequence: board.latest_delivery_seq ?? 0, innings_id: board.innings_id, over_number: Math.floor(i / 6), ball_number: i % 6 + 1, striker_id: sample.team_a_players[0].id, bowler_id: sample.team_b_players[0].id, is_legal_ball: true, runs_from_bat: i % 3 === 0 ? 2 : 0 });
            }
            await p.reload();
            await click("Commentary");
            await click("Load older deliveries");
            await wait(() => document.querySelectorAll('.cricket-commentary li').length === 40);
            await click("Analytics");
            await act(btn('Show chart data').first());
            await click("More chart data");
            check(await p.locator('.sports-table tbody tr').count() >= 40, 'expanded chart table');
            await click('Squads');
            const profileLink = link('Roster 01');
            const profilePath = await profileLink.getAttribute('href');
            assert(profilePath?.startsWith('/player_stats/'));
            await act(profileLink);
            // History can change while React still displays the match page's Share button.
            const profile = p.locator('.career-hero');
            await profile.getByRole('heading', {name: 'Roster 01', exact: true}).waitFor();
            await assertCopiedShareURL(profilePath, 'player copy', profile);
            report('error links');
            await act(p.locator('.product-breadcrumb a'));
            await goto('/player_stats/' + crypto.randomUUID());
            await act(link('Browse players'));
            await goto('/match/' + crypto.randomUUID());
            await act(link("Back to matches"));
            await goto('/matches/' + crypto.randomUUID() + '/score');
            await act(link("Back to matches"));
            await act(link("Create"));
            await p.getByText("Choose a format").waitFor();
            await act(link("Matches"));
            await act(link("Home"));
            await p.route('**/matches/mine**', r => r.fulfill({ status: 500, json: {} }));
            await p.reload();
            await p.locator('.mm-home').getByText('Retry', { exact: true }).last().waitFor();
            await p.unroute('**/matches/mine**');
            await act(btn('Retry').first());
            await link('Resume scoring').waitFor();
            check(true, "homepage recovers");
            await act(link("Settings"));
            await click("Sign out");
            // A full navigation immediately after logout must not revive the old user.
            await register(ump);
            await goto("/matches/" + firstId + "/score");
            await act(link("Open match centre"));
            await p.getByText("Match centre", { exact: true }).waitFor();
            check(!await link("Resume scoring").count(), "unassigned account stays read-only");
            return;
        }
        for (let i = 0; i < 25; i++) {
            const m = (await post('/matches/match', { ...sample, request_id: crypto.randomUUID(), team_a_name: 'Rain ' + i })).match;
            if (i < 3) {
                const a = sample.team_a_players[0].id, b = sample.team_b_players[0].id;
                for (const inning of [1, 2]) {
                    const one = inning === 1;
                    const striker = one ? a : b, bowler = one ? b : a;
                    const res = await post('/scoring/start', { innings_no: inning, match_id: m.id, batting_team_id: one ? m.team_a_id : m.team_b_id, bowling_team_id: one ? m.team_b_id : m.team_a_id, striker_id: striker, bowler_id: bowler });
                    await post('/scoring/ball', { request_id: crypto.randomUUID(), innings_id: res.innings_id, over_number: 0, ball_number: 1, striker_id: striker, bowler_id: bowler, is_legal_ball: true, runs_from_bat: one ? 0 : 1, is_wicket: one, ...(one ? { out_player_id: striker, wicket_type: 'bowled' } : {}) });
                }
                await post('/scoring/match/' + m.id + '/complete', {});
            }
        }
        await act(link("Home"));
        await click("Next");
        await p.getByText(/Page 2 .* 26/).waitFor();
        await click("Previous");
        await act(p.locator('.mm-feed-link').first());
        await p.waitForURL('**/match/*');
        await act(link('Matches'));
        await click("Load more matches");
        await p.getByText(/24 of 26/).waitFor();
        await act(p.locator('.fixture-match').first());
        await p.waitForURL('**/match/*');
        await act(link('Matches'));
        await act(link("Continue scoring").first());
        await click("Back to match");
        await act(link("Players"));
        await label('Find a player by name').fill('Roster 01');
        await act(p.locator('.player-directory li:only-child a'));
        await click("All career");
        await click("Load earlier matches");
        await p.getByText(/3 appearances in view/).waitFor();
        const radar = p.locator('.analytics-radar button');
        await radar.first().waitFor();
        for (const b of await radar.all()) {
            await act(b);
            check(await b.getAttribute('aria-pressed') === 'true', 'radar');
        }
        await p.reload();
        await click("All career");
        await click("Look for older batting figures");
        await p.getByText(/3 appearances in view/).waitFor();
        await p.reload();
        await click("All career");
        await click("All history");
        await click("Load more matches");
        await p.getByText(/3 appearances in view/).waitFor();
        await act(p.locator('.career-history a').first());
        await act(btn('Match analytics'));
        await act(btn(/^Inspect over/).first());
        await act(p.locator("nav.product-segments").getByText('Overview'));
        await act(p.locator(".fixture-final button").first());
        await act(link('Players'));
        await act(p.locator('.player-directory a').first());
        await act(link('Players').last());
        await act(link('Home'));
        await act(link('View profile'));
        await act(link("Settings"));
        await act(link("Cricket profile"));
        await act(link('Settings'));
        await act(link("Browse match centre"));
        await act(link("Home"));
        await act(p.locator(".mm-feature-action"));
        await click("Back to match");
        await act(link("Settings"));
        await click("Sign out");
        await goto('/match/' + firstId);
        await p.getByText('Match centre', { exact: true }).waitFor();
        check(!await link("Resume scoring").count(), "guest read-only");
        return;
    }
    let umpPage;
    if (mode === 'race') {
        const firstPage = p;
        const guest = await browser.newContext({ viewport: { width: 768, height: 960 } });
        await guest.route('**/*', r => r.request().url().startsWith(api + '/') ? r.continue({ url: r.request().url().replace('127.0.0.1:18082', process.env.AUDIT_ADDR) }) : r.request().url().startsWith(origin + '/') ? r.continue() : r.abort());
        p = await guest.newPage();
        watch(p);
        await register(ump);
        umpPage = p;
        p = firstPage;
        await register(host);
    }
    else if (['chaos', 'wickets'].includes(mode)) {
        await register(host);
    }
    else {
        {
            report('cold auth config');
            let unlock;
            const gate = new Promise(r => unlock = r);
            await p.route('**/auth/config', async (r) => { await gate; await r.continue({ url: r.request().url().replace('127.0.0.1:18082', process.env.AUDIT_ADDR) }); }, { times: 1 });
            await goto('/auth');
            await p.getByPlaceholder('Phone Number').waitFor();
            check(await btn('Forgot password?').isDisabled(), 'recovery guarded until capability loaded');
            {
                unlock();
                await label('Email or phone number').waitFor();
            }
            await register(host);
            await p.reload();
            await p.getByText('Choose a format').waitFor();
            const second = await ctx.newPage();
            watch(second);
            await second.goto(origin + '/profile');
            await link('Settings', second).waitFor();
            await goto('/settings');
            const revocation = p.waitForResponse(r => r.url().endsWith('/auth/logout'));
            await click('Sign out');
            await p.waitForURL('**/auth');
            check((await revocation).ok(), 'server revoked outgoing session');
            await second.waitForURL('**/auth**');
            await login(host);
            check(new URL(second.url()).pathname === '/auth', 'cross-tab protected page follows logout');
        }
        {
            report('edit while loading');
            let resolve;
            const gate = new Promise(r => resolve = r);
            await p.route('**/player_stats/*', async (r) => { await gate; await r.continue({ url: r.request().url().replace('127.0.0.1:18082', process.env.AUDIT_ADDR) }); });
            await goto('/settings?edit=1');
            await p.getByRole('dialog').waitFor();
            const input = p.locator('input[name=name]');
            check(!await input.isVisible(), 'late playing styles cannot overwrite form input');
            const done = p.waitForResponse(r => r.url().includes('/player_stats/'));
            resolve();
            await done;
            await input.waitFor();
            {
                await input.fill('Edited Tester');
                await click('Save changes');
                await p.getByRole('dialog').waitFor({ state: 'hidden' });
                await p.getByText('Edited Tester', { exact: true }).waitFor();
            }
            await p.unroute('**/player_stats/*');
            await goto('/auth');
            await label('Email or phone number').fill(host.email);
            await p.locator('[aria-label=Password]').fill(ump.pwd);
            await click('Sign In');
            await p.getByText(/Invalid credentials or too many attempts/).waitFor();
            check(await p.evaluate(() => !!JSON.parse(localStorage.getItem('instantwicket-auth')).state.token), 'unrelated public login error preserves signed-in session');
        }
        await goto('/new-match');
    }
    report('create + search');
    await click(/^T20/);
    await click(/^ODI/);
    await click(/^T10/);
    await click(/^Custom/);
    await label("Overs per innings").fill("2");
    await click("Continue");
    await label('Team A name').fill("Lions");
    await label("Team B name").fill("Hawks");
    await click("Back");
    await click("Continue");
    if (mode === 'race') {
        await click(/Choose an umpire/);
        await p.getByRole('searchbox').fill('Tester 2');
        await click('Tester 2');
        await click('Remove Tester 2');
        await click(/Choose an umpire/);
        await p.getByRole('searchbox').fill(ump.phone);
        await click('Tester 2');
    }
    await act(p.getByText('Allow common players'));
    await act(p.getByText('Allow solo batting'));
    await click("Continue");
    const search = p.getByRole('searchbox');
    await search.fill('Roster');
    await click("Load more players");
    await p.locator('.fixture-results label').nth(29).waitFor();
    await click('Load more players');
    await p.locator('.fixture-results label').nth(33).waitFor();
    const pick = async (i) => act(p.locator('.fixture-results label').filter({ hasText: 'Roster ' + String(i).padStart(2, '0') }));
    await pick(24);
    await pick(1);
    await pick(2);
    await pick(3);
    if (mode === 'chaos') {
        for (let i = 8; i <= 20; i++) await pick(i);
    }
    await click("Assign to Lions");
    await click('Move Roster 24 to Hawks');
    await click('Remove Roster 24 from Hawks');
    await pick(4);
    await pick(5);
    await pick(6);
    await click("Assign to Hawks");
    await pick(7);
    await click("Assign to both");
    await p.getByLabel('Captain').first().selectOption({ label: 'Roster 01' });
    await p.getByLabel('Wicketkeeper').first().selectOption({ label: 'Roster 02' });
    if (mode === 'wickets') await p.getByLabel('Wicketkeeper').last().selectOption({ label: 'Roster 05' });
    await search.fill('New Cricket');
    await p.getByText("No matching players.").waitFor();
    await click("Add a guest player");
    await label('Guest name').fill('New Cricket');
    await label('Guest phone').fill('8000000007');
    await click('Add to selection');
    await btn("Deselect New Cricket").waitFor();
    await p.locator('.fixture-results label').filter({ hasText: 'New Cricket' }).waitFor();
    check(await p.locator('.fixture-results label').filter({ hasText: 'New Cricket' }).count() === 1, 'guest refreshed active search');
    await click('Assign to Lions');
    await p.reload();
    await p.getByText("Build the squads").waitFor();
    await click("Continue");
    await click("Toss a coin");
    await click('Lions');
    await click('Bowl first');
    await click('Bat first');
    await click("Create and score");
    await p.waitForURL('**/score');
    await p.getByText("Start play").waitFor();
    const scoreUrl = p.url(), matchID = scoreUrl.split('/').at(-2);
    const menu = p.locator('.score-menu summary');
    const controls = async () => { if (!await p.locator('.score-menu[open]').count())
        await act(menu); };
    await controls();
    check(!await btn("End innings").count(), 'no invalid end before start');
    await p.keyboard.press('Escape');
    check(!await p.locator('.score-menu[open]').count(), 'controls Escape');
    if (await p.locator('.score-menu[open]').count())
        await act(menu);
    const choose = async (name, option) => { await act(p.getByRole("combobox", { name, exact: true })); await act(p.getByRole("option", { name: option, exact: true })); };
    const player = i => 'Roster 0' + i;
    async function start(a, b, c, inning) {
        await choose('Striker', player(a));
        await choose('Non-striker', player(b));
        await choose('Bowler', player(c));
        await click('Start ' + inning + ' innings');
        await btn('Dot ball').waitFor();
    }
    if (mode === 'chaos') {
        report("large squad scroll controls");
        await p.setViewportSize({width: 360, height: 530});
        await act(p.getByRole('combobox', { name: 'Striker', exact: true }));
        const box = p.getByRole('listbox');
        const viewport = box.locator('[data-radix-select-viewport]');
        await box.locator('div:has(> svg.lucide-chevron-down)').hover();
        await wait(() => document.querySelector('[data-radix-select-viewport]').scrollTop > 0);
        await box.locator('div:has(> svg.lucide-chevron-up)').hover();
        await wait(() => document.querySelector('[data-radix-select-viewport]').scrollTop === 0);
        check(await viewport.isVisible(), 'both directions scroll the picker');
        await p.keyboard.press('Escape');
        await p.setViewportSize({width: 360, height: 800});
    }
    report('opening');
    await start(1, 2, 4, 'first');
    const assertScore = async (runs, w, balls) => {
        await wait(([s, b]) => document.querySelector('.score-board-main strong')?.textContent === s && document.querySelector('.score-board-main span')?.textContent.startsWith(b + ' /') && document.querySelector('.score-toolbar [data-synced=true]'), [runs + '/' + w, balls]);
    };
    const run = async (title, r, w, b) => { await click(title); await assertScore(r, w, b); };
    if (mode === 'wickets') {
        report("dismissal types, next batter and undo");
        const livePath = '/scoring/live/' + matchID;
        const read = async path => {
            const result = await fetch('http://' + process.env.AUDIT_ADDR + '/v1' + path);
            assert.equal(result.status, 200, path);
            return result.json();
        };
        const first = await read(livePath);
        const readCard = async () => (await read('/scoring/scorecard/' + matchID)).scorecard;
        const roster = await readCard();
        const id = n => roster.find(row => row.player_name === player(n)).player_id;
        const ledger = () => read('/scoring/deliveries/' + matchID + '?innings_id=' + first.innings_id);
        const cases = [
            { label: 'Bowled', kind: 'bowled', credit: true },
            { label: 'Caught', kind: 'caught', credit: true, fielder: 5, stat: 'catches' },
            { label: 'Caught & bowled', kind: 'caught_and_bowled', credit: true, automatic: 4 },
            { label: 'LBW', kind: 'lbw', credit: true },
            { label: 'Stumped', kind: 'stumped', credit: true, fielder: 5, stat: 'stumpings', wide: true },
            { label: 'Hit Wicket', kind: 'hit_wicket', credit: true },
            { label: 'Run Out', kind: 'run_out', credit: false, fielder: 5, stat: 'runouts', partner: true, runs: 2 },
            { label: 'Run Out', kind: 'run_out', credit: false, fielder: 6, stat: 'runouts', runs: 0 },
            { label: 'Obstructing the field', kind: 'obstructing_the_field', credit: false, runs: 1 },
            { label: 'Obstructing the field', kind: 'obstructing_the_field', credit: false, partner: true, runs: 3 },
        ];
        const line = row => [
            row.runs_scored, row.balls_played, row.is_out, row.runs_conceded,
            row.wickets_taken, row.balls_bowled, row.catches, row.runouts, row.stumpings,
        ];
        for (const c of cases) {
            report(c.label + (c.partner ? ' (non-striker)' : ' (striker)'));
            if (c.wide) await click('Wide');
            await click('Wicket');
            const confirm = btn('Confirm Wicket');
            assert(await confirm.isDisabled(), 'cannot confirm a blank dismissal');
            await click(c.label);
            assert.equal(await btn(c.label).getAttribute('aria-pressed'), 'true');
            if (c.runs !== undefined) {
                await click(c.partner ? 'Non-Striker' : 'Striker');
                await click(c.runs ? String(c.runs) : 'Dot (0)');
            }
            if (c.fielder) {
                assert(await confirm.isDisabled(), 'fielder required before submission');
                await choose('Choose Fielder...', player(c.fielder));
            }
            assert(await confirm.isEnabled());
            const writes = track.filter(([m, path]) => m === 'POST' && path === '/v1/scoring/ball').length;
            await act(confirm);
            const runs = c.wide ? 1 : c.runs ?? 0;
            const balls = c.wide ? 0 : 1;
            await assertScore(runs, 1, '0.' + balls);
            assert.equal(track.filter(([m, path]) => m === 'POST' && path === '/v1/scoring/ball').length, writes + 1);
            const data = await read(livePath);
            const out = id(c.partner ? 2 : 1);
            const vacant = Boolean(c.partner) === (runs % 2 !== 0) || c.wide ? 'Striker' : 'Non-striker';
            assert.equal(data[vacant === 'Striker' ? 'striker_id' : 'non_striker_id'], null, 'correct crease is vacant');
            assert.equal(data.legal_balls, balls);
            const delivery = (await ledger()).deliveries[0];
            assert.equal(delivery.dismissal, c.kind);
            assert.equal(delivery.out_player_id, out);
            assert.equal(delivery.fielder_id, c.fielder || c.automatic ? id(c.fielder ?? c.automatic) : null);
            assert.equal(delivery.runs, runs);
            assert.equal(delivery.wickets_after, 1);
            assert.equal(delivery.legal_balls_after, balls);
            const rows = await readCard();
            const row = n => rows.find(r => r.player_id === id(n));
            assert.deepEqual(line(row(1)), [c.wide ? 0 : runs, balls, !c.partner, 0, 0, 0, 0, 0, 0]);
            assert.equal(row(2).is_out, Boolean(c.partner));
            assert.deepEqual(line(row(4)), [0, 0, false, runs, Number(c.credit), balls, Number(Boolean(c.automatic)), 0, 0]);
            if (c.fielder) assert.equal(row(c.fielder)[c.stat], 1);
            const next = p.getByRole('combobox', { name: vacant, exact: true });
            await act(next);
            assert.equal(await p.getByRole('option', { name: player(c.partner ? 2 : 1), exact: true }).count(), 0);
            await act(p.getByRole('option', { name: player(3), exact: true }));
            await p.locator('.score-batters').getByText(player(3), {exact: true}).waitFor();
            assert(await btn('Dot ball').isEnabled(), 'replacement enables next ball');
            await run('Dot ball', runs, 1, '0.' + (balls + 1));
            const resumed = await read(livePath);
            assert.equal(resumed[vacant === 'Striker' ? 'striker_id' : 'non_striker_id'], id(3));
            await run('Undo ball', runs, 1, '0.' + balls);
            await run('Undo ball', 0, 0, '0.0');
            const reset = await read(livePath);
            assert.equal(reset.striker_id, id(1));
            assert.equal(reset.non_striker_id, id(2));
            assert.equal((await ledger()).deliveries.length, 0);
            for (const r of await readCard()) assert.deepEqual(line(r), [0, 0, false, 0, 0, 0, 0, 0, 0]);
            check(true, c.label + ' credited and undone correctly');
        }
        report("retired hurt safeguards");
        await run('Dot ball', 0, 0, '0.1');
        await controls();
        await click('Retire batter');
        await click('Retire ' + player(1));
        await p.getByRole('dialog').waitFor({state: 'hidden'});
        await assertScore(0, 0, '0.1');
        assert.equal((await read(livePath)).striker_id, null);
        assert.equal((await readCard()).find(r => r.player_id === id(1)).batting_status, 'Retired hurt');
        const undo = p.waitForResponse(r => r.url().includes('/scoring/undo/'));
        await click('Undo ball');
        assert.equal((await undo).status(), 409);
        await assertScore(0, 0, '0.1');
        await controls();
        await click('Return a retired batter');
        await click('Return ' + player(1));
        await p.getByRole('dialog').waitFor({state: 'hidden'});
        await choose('Striker', player(1));
        await run('Dot ball', 0, 0, '0.2');
        check(true, 'retired hurt preserves wickets and undo cannot cross retirement');
        return;
    }
    if (mode === 'race') {
        report('two independent sessions');
        await umpPage.goto(scoreUrl);
        await btn("4 runs", umpPage).waitFor();
        await click("Wicket");
        await click("Bowled");
        await click("4 runs", umpPage);
        await wait(() => document.querySelector('.score-board-main strong')?.textContent === '4/0');
        check(!await p.getByRole("dialog").isVisible() || await btn(/Confirm Wicket/i).isDisabled(), "pending wicket must not attach to another delivery");
        await click("No ball");
        await click("2 runs", umpPage);
        await assertScore(6, 0, '0.2');
        check(await btn('No ball').getAttribute('aria-pressed') === 'false', 'stale extras cleared');
        await Promise.all([click('Wide'), click('Wide', umpPage)]);
        await Promise.all([click("Penalty only"), click("Penalty only", umpPage)]);
        await assertScore(7, 0, '0.2');
        await wait(() => document.querySelector('.score-board-main strong')?.textContent === '7/0', null, umpPage);
        check(track.filter(x => x[1] === '/v1/scoring/ball' && x[2] === 409).length === 1, 'host and umpire wide collision rejected');
        return;
    }
    if (mode === 'chaos') {
        async function injectDeliveryAbort({ phase, runs, forward }) {
            const original = api + '/scoring/ball';
            const id = crypto.randomUUID();
            const url = original + '?iw_chaos_fault=' + id;
            const fault = { id, url, phase, aborted: false, upstreamStatus: null };
            chaos.faults.push(fault);
            await p.route(candidate => candidate.href === url, async route => {
                const request = route.request();
                assert.equal(request.method(), 'POST');
                assert.equal(request.postDataJSON().runs_from_bat, runs);
                faultForRequest.set(request, id);
                if (forward) fault.upstreamStatus = await forward(route);
                await route.abort('failed');
                fault.aborted = true;
            }, { times: 1 });
            // The one-shot query marker lets a browser console message identify
            // this abort without exempting later requests to the same endpoint.
            await p.evaluate(({ original, url }) => {
                const prototype = XMLHttpRequest.prototype;
                const open = prototype.open;
                prototype.open = function (method, target, ...args) {
                    if (method.toUpperCase() === 'POST' && String(target) === original) {
                        prototype.open = open;
                        return open.call(this, method, url, ...args);
                    }
                    return open.call(this, method, target, ...args);
                };
            }, { original, url });
        }

        report('uncertain delivery: response lost after commit');
        const serverURL = r => r.request().url().replace('127.0.0.1:18082', process.env.AUDIT_ADDR);
        const endpoint = '**/scoring/ball';
        let writes = 0;
        await injectDeliveryAbort({ phase: 'after-server-200', runs: 4, forward: async r => {
            writes++;
            const response = await r.fetch({ url: serverURL(r) });
            assert.equal(response.status(), 200);
            return response.status();
        }});
        await click("4 runs");
        await btn('Check delivery').waitFor();
        await p.reload();
        await click("Check delivery");
        await assertScore(4, 0, "0.1");
        check(writes === 1, 'lost response reconciles from receipt after reload');
        report('uncertain delivery: request dropped before forwarding');
        await injectDeliveryAbort({ phase: 'before-forwarding', runs: 0 });
        await click("Dot ball");
        await click("Check delivery");
        await p.getByText(/no receipt yet/).waitFor();
        await click('Resend same delivery');
        await assertScore(4, 0, '0.2');
        check(true, 'missing receipt explicit resend');
        await p.route(endpoint, r => r.fulfill({ status: 409, json: {} }), { times: 1 });
        await click("2 runs");
        await p.getByText(/Delivery unconfirmed. Refresh/).waitFor();
        await run("2 runs", 6, 0, '0.3');
        let release, held = new Promise(r => release = r);
        await p.route(endpoint, async (r) => { await held; await r.continue({ url: r.request().url().replace('127.0.0.1:18082', process.env.AUDIT_ADDR) }); }, { times: 1 });
        const prior = track.filter(x => x[1] === '/v1/scoring/ball').length;
        await click("2 runs");
        check(await btn('2 runs').isDisabled(), 'pending lock');
        release();
        await assertScore(8, 0, '0.4');
        check(track.filter(x => x[1] === '/v1/scoring/ball').length === prior + 1, 'one confirmed write');
        report('retirement cancel, wicket choices, no ball extras');
        await click('Wicket');
        await click('Close wicket form');
        for (const option of ['Bowled', 'Caught', 'Caught & bowled', 'LBW', 'Hit Wicket', 'Stumped', 'Obstructing the field', 'Run Out']) {
            if (option === 'Bowled')
                await click('Wicket');
            await click(option);
        }
        await click("Striker");
        await click("Dot (0)");
        await p.keyboard.press('Escape');
        await click("No ball");
        await click('With byes');
        await click('Off bat');
        await click('With leg byes');
        await run('2 runs', 11, 0, '0.4');
        await click("Other runs");
        await run('All-run 4', 15, 0, '0.5');
        await controls();
        await click('Retire batter');
        await click('Cancel');
        await controls();
        await click('End innings');
        await click('Cancel');
        await click('Back to match');
        await act(link('Resume scoring'));
        await assertScore(15, 0, '0.5');
        report('abandon');
        await controls();
        await click('Abandon match');
        await click('Cancel');
        await controls();
        await click('Abandon match');
        await act(p.getByRole('alertdialog').getByRole('button', { name: 'Abandon match' }));
        await p.getByText("Innings summary").waitFor();
        check(true, "abandoned");
        return;
    }
    report('scoring and wicket');
    await run('4 runs', 4, 0, '0.1');
    await run('Undo ball', 0, 0, '0.0');
    await click('Wide');
    await run('Penalty only', 1, 0, '0.0');
    await click('No ball');
    await run('1 runs', 3, 0, '0.0');
    await click('Wicket');
    check(await btn('Bowled').isDisabled(), 'free hit');
    await click('Run Out');
    await click('Non-Striker');
    await choose('Choose Fielder...', player(5));
    await click(/confirm wicket/i);
    await assertScore(3, 1, '0.1');
    check(true, 'first fielder selection + wicket');
    report('undo, byes and over');
    await run('Undo ball', 3, 0, '0.0');
    await run('Dot ball', 3, 0, '0.1');
    await click('Bye');
    await run('1 runs', 4, 0, '0.2');
    await click('Leg bye');
    await run('1 runs', 5, 0, '0.3');
    await run('2 runs', 7, 0, '0.4');
    await run('3 runs', 10, 0, '0.5');
    await run('6 runs', 16, 0, '1.0');
    await choose('Bowler', player(5));
    await run('1 runs', 17, 0, '1.1');
    await p.reload();
    await assertScore(17, 0, '1.1');
    report('retire and return');
    await controls();
    await click('Retire batter');
    await act(btn(/^Retire Roster/).first());
    await p.getByRole("dialog").waitFor({ state: 'hidden' });
    await controls();
    await click('Return a retired batter');
    await click(/^Return Roster/);
    await p.getByRole("dialog").waitFor({ state: 'hidden' });
    report('innings break and chase');
    await controls();
    await click("End innings");
    await act(p.getByRole("alertdialog").getByRole('button', { name: "End innings" }));
    await btn("Start second innings").waitFor();
    check((await p.locator(".score-board h2").innerText()) === 'Lions', 'break labels score for first team');
    await start(4, 5, 1, 'second');
    await run("6 runs", 6, 0, '0.1');
    await run('6 runs', 12, 0, '0.2');
    await run('6 runs', 18, 0, '0.3');
    await click("Finalize match");
    await p.getByRole("alertdialog").locator('select').selectOption({ label: player(4) });
    await act(p.getByRole('alertdialog').getByRole('button', { name: "Finalize match" }));
    await p.getByText("Player of the match", { exact: true }).waitFor();
    check(await p.getByText(/Hawks won/i).count() > 0, 'winning result');
    report('match centre');
    const tab = async (name) => act(p.locator('nav.product-segments').getByRole('button', { name, exact: true }));
    await tab("Scorecard");
    await click("Lions");
    await click('Hawks');
    await tab("Squads");
    await tab("Commentary");
    for (const s of ['Wickets', 'Extras', 'Boundaries', 'All'])
        await click(s);
    await tab('Analytics');
    await click('Compare innings');
    await click(/Lions .* Innings/);
    await act(btn(/^Inspect over/).first());
    await click(/Hawks .* Innings/);
    const chart = p.locator('.cricket-chart-focus').first();
    await act(chart.locator('svg'));
    await chart.press("Home");
    await chart.press("ArrowRight");
    await chart.press("End");
    await act(btn("Show chart data").first());
    await click("Hide chart data");
    check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'analytics width');
    await assertCopiedShareURL('/match/' + matchID, 'match copy');
    await act(btn("Dismiss notification").first());
    await tab("Overview");
    report("player profile and charts");
    await act(link(player(4)).first());
    for (const t of ['Last 5', 'Last 20', 'All career', 'Completed only', 'Last 10'])
        await click(t);
    async function metrics() {
        const options = p.locator('[aria-label$="metric"] button, .analytics-donut button, .analytics-radar button');
        await p.locator('.analytics-card').first().waitFor();
        const n = await options.count();
        for (let i = 0; i < n; i++) {
            await act(options.nth(i));
            check(await options.nth(i).getAttribute('aria-pressed') === 'true', 'metric ' + i);
        }
    }
    await metrics();
    for (const t of ['Batting', 'Bowling', 'Fielding', 'History']) {
        await tab(t);
        if (t === "Bowling" || t === "Batting")
            await metrics();
    }
    for (const t of ['Batting', 'Bowling', 'All'])
        await act(p.getByRole("group", { name: 'Filter loaded match history' }).getByRole("button", { name: t }));
    await tab("Overview");
    check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'profile width');
    check(!await p.getByText(/The score changed/).count(), "no stale scorer alert after our own finalization");
    report("directory and home");
    const nav = async (name) => act(link(name).filter({ visible: true }).first());
    await nav("Players");
    await label('Sort players').selectOption('name');
    await click("Next");
    await click("Previous");
    await label("Find a player by name").fill("Roster 01");
    await p.locator('.player-directory li:only-child').waitFor();
    await nav('Matches');
    for (const t of ['Live', 'Abandoned', 'Completed', 'All'])
        await click(t);
    await label('Search loaded matches').fill('missing');
    await p.getByText('No loaded matches found').waitFor();
    await nav('Home');
    for (const t of ['Live', 'Abandoned', 'Completed', 'All'])
        await click(t);
    await click('Refresh scores');
    await nav('Profile');
    await act(link('Edit profile'));
    await p.getByRole('dialog').waitFor();
    await p.keyboard.press("Escape");
    await p.getByRole('dialog').waitFor({ state: 'hidden' });
    for (const s of ["Midnight Stadium", "Volt Arena", "Sport Editorial", "Floating Capsule", "Classic Dock", "Floating Capsule", "Midnight Stadium"])
        await act(p.getByText(s, { exact: true }).filter({ visible: true }).first());
    await p.reload();
    await label('Midnight Stadium').waitFor({ state: 'attached' });
    check(await label('Midnight Stadium').isChecked() && await label('Floating Capsule').isChecked(), 'theme and dock persist');
    await click('Appearance');
    await p.keyboard.press('Escape');
    await nav('Profile');
    await nav('Settings');
    await click('Sign out');
    report("recovery and phone login");
    // Wait only for the real recipient budget to reopen following registration.
    await require("node:timers/promises").setTimeout(Math.max(0, 60000 - (Date.now() - registered)));
    await click('Forgot password?');
    await fill('email', host.email);
    await click("Send email code");
    await label("Verification code").waitFor();
    await fill('code', await nextMail());
    await click("Verify code");
    host.pwd = crypto.randomBytes(3).toString('hex');
    await p.getByRole("dialog").locator('input[name=password]').fill(host.pwd);
    await p.getByRole("dialog").locator('input[name=confirm]').fill(host.pwd);
    await click("Change password");
    await click("Back to sign in");
    await login(host, true);
    check(true, 'completed browser workflow');
}
test().catch(e => { fail++; console.error('Failed at', step, e.name, e.name === 'TimeoutError' ? e.message.split('\n').slice(0, 18).join(' ') : e.message.split('\n')[0], e.stack?.split('\n').filter(s => s.includes('browser.cjs')).slice(0, 3)); }).finally(async () => {
    await Promise.all(consoleReads);
    const result = mode === 'chaos' ? require('./chaos-diagnostics.cjs').classifyChaos(engine, chaos) : null;
    if (result) {
        // Do not include request headers or bodies in the browser evidence.
        const diagnostics = JSON.stringify({
            faults: chaos.faults, network: chaos.network, console: chaos.consoleMessages,
            pageErrors: chaos.pageErrors, result,
        }).replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, '[redacted token]');
        console.log('Chaos diagnostics: ' + diagnostics);
    }
    console.log(JSON.stringify({ fail, errors, logs: [...new Set(logs)].slice(0, 10), net: net.filter(x => !x[1].includes('ABORTED')).slice(0, 8), cancelled: net.filter(x => x[1].includes('ABORTED')).length, calls: track.length, bad: track.filter(x => x[2] >= 400).slice(-12), last: track.slice(-3) }));
    await browser?.close();
    const diagnosticFailure = result
        ? !result.verifiedAbortPair || result.failures.length > 0 || result.unexpectedConsole.length > 0
        : logs.includes("error");
    process.exit(fail || errors.length || diagnosticFailure ? 1 : 0);
});
