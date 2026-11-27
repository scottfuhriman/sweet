'use strict';
// Bookkeeping the model cannot talk its way around: gate checks on every path to done, tool-run checks,
// gate evidence, merge tracking, blocking, state commits, stop requests and per-task tokens.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { PLUGIN, project, node, run, PLAN } = require('./helpers');

function repo(files = {}, config = '') {
  const cwd = project(Object.assign({ 'plan.yaml': PLAN, 'config.yaml': config }, files));
  const git = (...a) => run('git', ['-c', 'user.email=t@example.com', '-c', 'user.name=t', ...a], { cwd });
  git('init', '-q', '-b', 'main');
  fs.writeFileSync(path.join(cwd, 'a.txt'), '1\n');
  git('add', '.'); git('commit', '-q', '-m', 'init');
  return { cwd, git, plan: (...a) => node('plan.js', a, { cwd }) };
}
const lines = (cwd, f) => fs.readFileSync(path.join(cwd, '.sweet/state', f), 'utf8').trim().split('\n').map((l) => JSON.parse(l));

test('set done and set review run the same gate check as done', () => {
  const { cwd, plan } = repo();
  plan('start', 'T-1');
  fs.writeFileSync(path.join(cwd, 'a.txt'), '2\n');
  assert.strictEqual(plan('set', 'T-1', 'done').code, 2);
  assert.strictEqual(plan('set', 'T-1', 'review').code, 2);
  assert.strictEqual(plan('set', 'T-1', 'blocked').code, 1, 'blocked needs plan.js block with a reason');
  assert.match(fs.readFileSync(path.join(cwd, '.sweet/plan.yaml'), 'utf8'), /status: doing/);
});

test('check runs the commands itself; tests cannot be recorded by hand; code changes make verdicts stale', () => {
  const cfg = 'quality:\n  test_command: node check.js\n';
  const { cwd, plan, git } = repo({}, cfg);
  fs.writeFileSync(path.join(cwd, 'check.js'), "process.exit(require('fs').readFileSync('a.txt', 'utf8').trim() === '2' ? 0 : 1)");
  git('add', '.'); git('commit', '-qm', 'check');
  plan('start', 'T-1');
  fs.writeFileSync(path.join(cwd, 'a.txt'), '3\n');
  assert.strictEqual(plan('check', 'T-1').code, 2, 'failing test command');
  assert.strictEqual(plan('gate', 'T-1', 'tests', 'pass').code, 1, 'manual tests gate refused');
  fs.writeFileSync(path.join(cwd, 'a.txt'), '2\n');
  const ok = plan('check', 'T-1');
  assert.strictEqual(ok.code, 0, ok.out + ok.err);
  const rec = lines(cwd, 'gates.jsonl').pop();
  assert.strictEqual(rec.by, 'check');
  assert.ok(rec.out_hash && rec.cmd_hash && rec.diff_hash && rec.head);
  plan('gate', 'T-1', 'spec-code-review', 'pass');
  fs.writeFileSync(path.join(cwd, 'b.txt'), 'late change\n');
  const r = plan('finish', 'T-1');
  assert.strictEqual(r.code, 2);
  assert.match(r.out, /stale/);
});

test('finish in PR mode sets review; next stops at the unmerged cap; merged finds squash commits by id', () => {
  const { cwd, git, plan } = repo({}, 'git:\n  open_pr: true\n  max_unmerged: 1\n  base_branch: main\n');
  const bare = cwd + '-origin.git';
  run('git', ['init', '-q', '--bare', bare]);
  git('remote', 'add', 'origin', bare);
  git('push', '-q', 'origin', 'main');
  plan('start', 'T-1');
  fs.writeFileSync(path.join(cwd, 'a.txt'), '2\n');
  plan('finish', 'T-1');
  plan('gate', 'T-1', 'spec-code-review', 'pass');
  const f = plan('finish', 'T-1');
  assert.match(f.out, /review T-1/);
  assert.match(plan('status').out, /0% merged, 50% waiting on merge/);
  assert.strictEqual(plan('next', '1').code, 3, 'cap reached');
  assert.match(plan('merged').out, /T-1: not merged yet/);
  git('commit', '-qam', 'feat(T-1): squash of the PR');
  git('push', '-q', 'origin', 'main');
  assert.match(plan('merged').out, /T-1: merged -> done/);
  assert.match(plan('next', '1').out, /^T-2\t/);
});

test('merged does not confuse T-1 with T-12', () => {
  const { git, plan, cwd } = repo({}, 'git:\n  open_pr: true\n');
  git('remote', 'add', 'origin', cwd + '-none.git');
  plan('start', 'T-1');
  fs.writeFileSync(path.join(cwd, 'a.txt'), '2\n');
  plan('finish', 'T-1');
  plan('gate', 'T-1', 'spec-code-review', 'pass');
  plan('finish', 'T-1');
  git('commit', '-qam', 'feat(T-12): other task');
  assert.match(plan('merged').out, /T-1: not merged yet/);
});

test('block logs its reason; audit flags a doing task whose last gate failed', () => {
  const { cwd, plan } = repo();
  plan('start', 'T-1');
  plan('gate', 'T-1', 'code-review', 'fail', 'correctness');
  assert.match(plan('audit').out, /T-1 \| in doing with a failed code-review/);
  plan('block', 'T-1', 'fix attempts exhausted: code-review');
  const h = lines(cwd, 'history.jsonl').pop();
  assert.strictEqual(h.to, 'blocked');
  assert.match(h.reason, /fix attempts exhausted/);
});

test('audit flags gates recorded after done and bursts across tasks', () => {
  const { cwd, plan } = repo();
  plan('done', 'T-1', '--force', 'fixture');
  const ts = '2026-11-27T09:43:10.000Z';
  fs.appendFileSync(path.join(cwd, '.sweet/state/gates.jsonl'), ['T-1', 'T-2', 'T-3'].map((id) => JSON.stringify({ ts, id, gate: 'code-review', verdict: 'pass' })).join('\n') + '\n');
  const out = plan('audit').out;
  assert.match(out, /gate records for 3 tasks in the same second/);
  plan('gate', 'T-1', 'code-review', 'pass');
  assert.match(plan('audit').out, /gate recorded after it was marked done/);
});

test('commit-state commits once and skips when nothing changed; stop writes the stop file', () => {
  const { cwd, git, plan } = repo();
  plan('stop', 'owner decision needed: R-15');
  assert.match(fs.readFileSync(path.join(cwd, '.sweet/state/l4-stop'), 'utf8'), /R-15/);
  fs.writeFileSync(path.join(cwd, '.sweet/glossary.md'), '# terms\n');
  assert.match(plan('commit-state', 'batch 1').out, /chore\(sweet\): state batch 1/);
  assert.match(plan('commit-state', 'batch 1').out, /nothing changed/);
  assert.match(git('log', '--oneline').out, /state batch 1/);
});

test('usage --tasks adds main-session snapshots and recorded subagent tokens', () => {
  const { cwd, plan } = repo();
  const guard = path.join(cwd, '.sweet/state/guard');
  fs.mkdirSync(guard, { recursive: true });
  fs.writeFileSync(path.join(guard, 's.env'), '0 1000 - 0 0 0\n');
  plan('start', 'T-1');
  fs.writeFileSync(path.join(guard, 's.env'), '0 4000 - 0 0 0\n');
  plan('tokens', 'T-1', '25000', 'task-builder');
  plan('done', 'T-1', '--force', 'fixture');
  const out = plan('usage', '--tasks').out;
  assert.match(out, /\| T-1 \| done \| 30000 \| 3000 \| 25000 \| 28000 \| 0\.93 \|/);
});

test('validate warns about long dependency chains in PR mode', () => {
  const chain = 'version: 1\nitems:\n' + [1, 2, 3, 4, 5].map((i) => `  - id: T-${i}\n    title: t${i}\n    status: todo\n    deps: [${i > 1 ? `T-${i - 1}` : ''}]\n    estimate: 1000\n    acceptance: [x]\n`).join('');
  const cwd = project({ 'plan.yaml': chain, 'config.yaml': 'git:\n  open_pr: true\n' });
  assert.match(node('plan.js', ['validate'], { cwd }).out, /dependency chain of 5 tasks \(T-1 > T-2 > T-3 > T-4 > T-5\)/);
});

test('parallel gate writes do not lose records', async () => {
  const { cwd } = repo();
  const one = (i) => new Promise((res) => spawn(process.execPath, [path.join(PLUGIN, 'scripts/plan.js'), 'gate', `T-${i}`, 'code-review', 'pass'], { cwd }).on('exit', res));
  await Promise.all(Array.from({ length: 8 }, (_, i) => one(i)));
  assert.strictEqual(lines(cwd, 'gates.jsonl').length, 8);
  assert.ok(!fs.existsSync(path.join(cwd, '.sweet/state/.lock')));
});

test('finish prunes a clean task worktree but keeps a dirty one', () => {
  const { cwd, git, plan } = repo();
  const wt = cwd + '-T-1';
  git('worktree', 'add', '-q', wt, '-b', 'feat/T-1-x');
  plan('start', 'T-1');
  fs.writeFileSync(path.join(wt, 'a.txt'), '2\n');
  run('git', ['-c', 'user.email=t@example.com', '-c', 'user.name=t', 'commit', '-qam', 'feat(T-1): x'], { cwd: wt });
  plan('finish', 'T-1');
  plan('gate', 'T-1', 'spec-code-review', 'pass');
  fs.writeFileSync(path.join(wt, '.sweet', 'scratch.txt'), 'x'); // dirty, but outside the reviewed diff
  assert.match(plan('finish', 'T-1').out, /worktree kept/);
  assert.ok(fs.existsSync(wt));
});
