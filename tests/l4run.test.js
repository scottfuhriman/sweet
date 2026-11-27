'use strict';
// l4-run.sh and l4-run.ps1 loop headless batches until a stop condition. A stub `claude` stands in for the CLI.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { PLUGIN, project, has, PLAN } = require('./helpers');

// The stub records each call and, when STUB_STOP is set, asks the loop to stop the way a real run would.
function stubDir() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'sweet-stub-'));
  const js = path.join(d, 'stub.js');
  fs.writeFileSync(js, [
    "const fs = require('fs'), path = require('path');",
    "fs.appendFileSync(path.join(process.cwd(), '.sweet', 'calls.txt'), process.argv.slice(2).join(' ') + '\\n');",
    "if (process.env.STUB_STOP) require('child_process').spawnSync(process.execPath, [process.env.PLAN_JS, 'stop', 'owner decision needed'], { stdio: 'inherit' });",
  ].join('\n'));
  fs.writeFileSync(path.join(d, 'claude'), `#!/bin/sh\nexec node "${js.split(path.sep).join('/')}" "$@"\n`, { mode: 0o755 });
  fs.writeFileSync(path.join(d, 'claude.cmd'), `@node "${js}" %*\r\n`);
  return d;
}

const runners = [
  { name: 'sh', ok: has('sh'), cmd: (max) => ['sh', [path.join(PLUGIN, 'scripts', 'l4-run.sh'), String(max)]] },
  { name: 'pwsh', ok: has('pwsh'), cmd: (max) => ['pwsh', ['-NoProfile', '-NonInteractive', '-File', path.join(PLUGIN, 'scripts', 'l4-run.ps1'), '-MaxBatches', String(max)]] },
];

for (const rn of runners) {
  const go = (cwd, max, extra = {}) => {
    const [c, a] = rn.cmd(max);
    const env = Object.assign({}, process.env, { PATH: stubDir() + path.delimiter + process.env.PATH, PLAN_JS: path.join(PLUGIN, 'scripts', 'plan.js') }, extra);
    const r = spawnSync(c, a, { cwd, env, encoding: 'utf8' });
    const calls = fs.existsSync(path.join(cwd, '.sweet', 'calls.txt')) ? fs.readFileSync(path.join(cwd, '.sweet', 'calls.txt'), 'utf8').trim().split('\n') : [];
    return { out: (r.stdout || '') + (r.stderr || ''), calls };
  };

  test(`${rn.name}: l4-run stops when the run asks, with scoped permissions`, { skip: !rn.ok && `${rn.name} not installed` }, () => {
    const cwd = project({ 'plan.yaml': PLAN });
    const r = go(cwd, 5, { STUB_STOP: '1' });
    assert.strictEqual(r.calls.length, 1, r.out);
    assert.match(r.calls[0], /^-p \/sweet:build batch --unattended --permission-mode acceptEdits --allowedTools Read,Edit,.*Bash\(git \*\).* --max-turns 300$/);
    assert.doesNotMatch(r.calls[0], /skip-permissions/);
    assert.match(r.out, /stopped after 1 batch\(es\): the run asked to stop: .*owner decision needed/);
  });

  test(`${rn.name}: l4-run honours the batch limit and stops when nothing is ready`, { skip: !rn.ok && `${rn.name} not installed` }, () => {
    let cwd = project({ 'plan.yaml': PLAN });
    let r = go(cwd, 2);
    assert.strictEqual(r.calls.length, 2, r.out);
    assert.match(r.out, /batch limit \(2\) reached/);
    cwd = project({ 'plan.yaml': PLAN.replace(/status: todo/g, 'status: done') });
    r = go(cwd, 3);
    assert.strictEqual(r.calls.length, 0);
    assert.match(r.out, /nothing ready/);
  });
}
