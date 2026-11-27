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

    // window = latest turn incl. cache; total = uncached input+output; the same message id twice counts once
    const nl = '\n';
    fs.writeFileSync(tp, turn('msg_1', 1000, 500, 30000) + nl + turn('msg_1', 1000, 1000, 30000) + nl +
      turn('msg_x', 999999, 0, 0, { isSidechain: true }) + nl);
    assert.strictEqual(ctx(hook('post')), '', 'under warn_at: silent');

    fs.appendFileSync(tp, turn('msg_2', 2000, 0, 58000) + nl); // window 60k -> warn
    assert.match(ctx(hook('post')), /^sweet budget: context 60000 of 100000 tokens \(60%\)\. Session total so far: 4000 uncached tokens\./);
    assert.strictEqual(ctx(hook('post')), '', 'same level twice: silent');

    fs.appendFileSync(tp, turn('msg_3', 1000, 0, 84000) + nl); // 85k -> checkpoint
    assert.match(ctx(hook('post')), /context at 85% of the 100000 token ceiling\. Session total so far: 5000 .*A good point to checkpoint/);

    fs.appendFileSync(tp, turn('msg_4', 1000, 0, 114000) + nl + '{"partial'); // 115k -> past the limit; partial line ignored
    const over = ctx(hook('post'));
    assert.match(over, /115% .*past the limit\. Session total so far: 6000 .*Continuing in this session is allowed/);
    assert.doesNotMatch(over, /deny/);

    // compaction: context shrinks, notices rearm, the session total keeps growing
    fs.writeFileSync(tp, fs.readFileSync(tp, 'utf8').replace('{"partial', '') + turn('msg_5', 20000, 0, 0) + nl);
    assert.strictEqual(ctx(hook('post')), '', 'after compaction: silent');
    fs.appendFileSync(tp, turn('msg_6', 1000, 0, 59000) + nl);
    assert.match(ctx(hook('post')), /context 60000 of 100000 .*Session total so far: 27000/);

    hook('stop');
    const row = JSON.parse(fs.readFileSync(path.join(cwd, '.sweet/metrics/sessions/abc.json'), 'utf8'));
    assert.strictEqual(row.uncached_tokens, 27000);
    assert.strictEqual(row.context_tokens, 60000);
    assert.strictEqual(row.session, 'abc');
  });

  test(`${rt.name}: commit without a recorded gate gets a reminder`, { skip: !rt.ok && `${rt.name} not installed` }, () => {
    const cwd = project({ 'state/active-task.json': '{"id":"T-7"}' });
    const post = (command) => ctx(rt.exec('post', JSON.stringify({ cwd, session_id: 'n', tool_name: 'Bash', tool_input: { command } })));
    assert.strictEqual(post('git status'), '');
    assert.match(post('git commit -m "feat(T-7): x"'), /^sweet: T-7 was committed with no review gate recorded\. Run plan\.js finish T-7/);
    fs.writeFileSync(path.join(cwd, '.sweet/state/gates.jsonl'), '{"ts":"x","id":"T-7","gate":"code-review","verdict":"pass","categories":[]}\n');
    assert.strictEqual(post('git commit -m "feat(T-7): x"'), '');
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
  const r = run('sh', ['-c', `SWEET_HOOK_ALWAYS=1 PATH=/nonexistent "${shPath}" "${script}" brief </dev/null`]);
  assert.match(r.out, /hooks are off because .* was not found/);
  assert.strictEqual(r.code, 0);
});

test('dispatcher is silent and fast in a project without .sweet', { skip: !has('sh') && 'sh not installed' }, () => {
  const os = require('os');
  const plain = fs.mkdtempSync(path.join(os.tmpdir(), 'plain-'));
  const script = path.join(PLUGIN, 'hooks', 'run.sh').split(path.sep).join('/');
  for (const mode of ['brief', 'post', 'stop']) {
    const r = run('sh', [script, mode], { cwd: plain, input: '{}' });
    assert.strictEqual(r.out, '');
    assert.strictEqual(r.code, 0);
  }
});
