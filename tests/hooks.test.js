'use strict';
// The hooks exist in three runtimes (Node, sh + awk, PowerShell). These tests feed each one the
// same transcript and check they count tokens and emit notices identically.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { PLUGIN, project, run, has, turn, PLAN } = require('./helpers');

const runtimes = [
  { name: 'node', ok: true, exec: (mode, input) => run(process.execPath, [path.join(PLUGIN, 'scripts', mode === 'brief' ? 'session-brief.js' : 'context-guard.js'), mode], { input }) },
  { name: 'sh', ok: has('sh'), exec: (mode, input) => run('sh', [path.join(PLUGIN, 'scripts', 'hook.sh'), mode], { input }) },
  { name: 'pwsh', ok: has('pwsh'), exec: (mode, input) => run('pwsh', ['-NoProfile', '-NonInteractive', '-File', path.join(PLUGIN, 'scripts', 'hook.ps1'), mode], { input }) },
  { name: 'powershell', ok: process.platform === 'win32' && has('powershell'), exec: (mode, input) => run('powershell', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', path.join(PLUGIN, 'scripts', 'hook.ps1'), mode], { input }) },
];

const ctx = (r) => { try { return JSON.parse(r.out).hookSpecificOutput.additionalContext; } catch { return ''; } };

for (const rt of runtimes) {
  test(`${rt.name}: budget counting, dedupe, sidechains, thresholds`, { skip: !rt.ok && `${rt.name} not installed` }, () => {
    const cwd = project({ 'config.yaml': 'budget:\n  ceiling_tokens: 100000\n  warn_at: 0.5\n  checkpoint_at: 0.8\n' });
    const tp = path.join(cwd, 't.jsonl');
    const hook = (mode) => rt.exec(mode, JSON.stringify({ cwd, transcript_path: tp, session_id: 'abc' }));

    // 40k uncached (cache reads ignored); the same message id twice counts once
    fs.writeFileSync(tp, turn('msg_1', 10000, 500, 90000) + '\n' + turn('msg_1', 10000, 1000, 90000) + '\n' +
      turn('msg_2', 29000, 0) + '\n' + turn('msg_x', 999999, 0, 0, { isSidechain: true }) + '\n');
    assert.strictEqual(ctx(hook('post')), '', 'under warn_at: silent');

    fs.appendFileSync(tp, turn('msg_3', 20000, 0) + '\n'); // 60k -> warn
    assert.match(ctx(hook('post')), /^sweet budget: 60000 of 100000 tokens \(60%\)/);
    assert.strictEqual(ctx(hook('post')), '', 'same level twice: silent');

    fs.appendFileSync(tp, turn('msg_4', 25000, 0) + '\n'); // 85k -> checkpoint
    assert.match(ctx(hook('post')), /85% of the 100000 token ceiling\. A good point to checkpoint/);

    fs.appendFileSync(tp, turn('msg_5', 30000, 0) + '\n{"partial'); // 115k -> past the limit; partial line ignored
    const over = ctx(hook('post'));
    assert.match(over, /115% .*past the limit\. Continuing in this session is allowed/);
    assert.doesNotMatch(over, /deny/);

    hook('stop');
    const rows = fs.readFileSync(path.join(cwd, '.sweet/metrics/usage.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);
    assert.strictEqual(rows[0].uncached_tokens, 115000);
    assert.strictEqual(rows[0].session, 'abc');
  });

  test(`${rt.name}: session brief`, { skip: !rt.ok && `${rt.name} not installed` }, () => {
    const cwd = project({ 'config.yaml': 'phase: build\nautomation:\n  level: L2\n', 'plan.yaml': PLAN });
    const out = ctx(rt.exec('brief', JSON.stringify({ cwd })));
    assert.match(out, /^sweet plugin root: /);
    assert.match(out, /phase=build automation=L2 0\/2 tasks done, ready: T-1\./);
    const none = ctx(rt.exec('brief', JSON.stringify({ cwd: path.dirname(cwd) + path.sep + 'does-not-exist-' + Date.now() })));
    assert.match(none, /not set up in this project/);
  });
}

test('dispatcher degrades with install advice when no runtime is found', { skip: !has('sh') && 'sh not installed' }, () => {
  // empty PATH: no uname, node, awk or PowerShell can be found, only the shell itself (by absolute path)
  const shPath = run('sh', ['-c', 'command -v sh']).out.trim();
  const script = path.join(PLUGIN, 'hooks', 'run.sh').replace(/\\/g, '/');
  const r = run('sh', ['-c', `PATH=/nonexistent "${shPath}" "${script}" brief </dev/null`]);
  assert.match(r.out, /hooks are off because .* was not found/);
  assert.strictEqual(r.code, 0);
});
