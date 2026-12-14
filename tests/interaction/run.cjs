const {spawnSync} = require('node:child_process');
const {writeFileSync, unlinkSync} = require('node:fs');
const {join, resolve} = require('node:path');
const {tmpdir} = require('node:os');
const {randomUUID} = require('node:crypto');

const [, , backend, mode = 'desktop'] = process.argv;
const modes = ['desktop', 'touch', 'keys', 'race', 'faults', 'away', 'chaos', 'long', 'pages', 'edge', 'wickets', 'expiry'];
if (!backend || !modes.includes(mode) || !process.env.IW_AUTH_TEST_DSN || !process.env.PW_CORE) {
  throw Error('Set IW_AUTH_TEST_DSN and PW_CORE, then run node run.cjs <backend path> <case>');
}
const playwrightRoot = resolve(process.env.PW_CORE);
const {version} = require(join(playwrightRoot, 'package.json'));
if (version !== '1.66.0') throw Error('The interaction gate requires playwright-core@1.66.0');
const cwd = resolve(backend);
const overlay = join(tmpdir(), 'iw-browser-' + randomUUID() + '.json');
const file = join(cwd, 'server', 'interaction_browser_test.go');
writeFileSync(overlay, JSON.stringify({
  Replace: {[file]: join(__dirname, 'browser_test.go.overlay')},
}), {flag: 'wx'});
try {
  const test = spawnSync('go', ['test', '-overlay=' + overlay, '-v', './server',
    '-run', '^TestLocalBrowser$', '-count=1', '-timeout=4m'], {
    cwd, stdio: 'inherit', env: {...process.env, PW_CORE: playwrightRoot, IW_AUDIT: __dirname, CASE: mode},
  });
  if (test.error) throw test.error;
  process.exitCode = test.status ?? 1;
} finally {
  unlinkSync(overlay);
}
