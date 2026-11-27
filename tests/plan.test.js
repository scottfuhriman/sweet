'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { project, node, PLAN } = require('./helpers');

const prd = '- **R-1** (must) x\n- **R-2** (should) y\n';

test('validate passes with warnings for uncovered requirements', () => {
  const cwd = project({ 'plan.yaml': PLAN, 'prd.md': prd });
  const r = node('plan.js', ['validate'], { cwd });
  assert.strictEqual(r.code, 0, r.out + r.err);
  assert.match(r.out, /R-2: no task covers/);
});

test('validate catches unknown deps, duplicates and cycles', () => {
  const cyc = project({ 'plan.yaml': PLAN.replace('deps: []', 'deps: [T-2]'), 'prd.md': prd });
  const r1 = node('plan.js', ['validate'], { cwd: cyc });
  assert.strictEqual(r1.code, 1);
  assert.match(r1.out, /cycle/);
  const dup = project({ 'plan.yaml': PLAN.replace('deps: [T-1]', 'deps: [T-9]') + '  - id: T-1\n    title: dup\n', 'prd.md': prd });
  const r2 = node('plan.js', ['validate'], { cwd: dup });
  assert.match(r2.out, /duplicate id/);
  assert.match(r2.out, /dep T-9 not found/);
});

test('oversized task is a warning, not an error', () => {
  const big = PLAN.replace('{orient: 10000}', '{orient: 500000}');
  const cwd = project({ 'plan.yaml': big, 'prd.md': prd });
  const r = node('plan.js', ['validate'], { cwd });
  assert.strictEqual(r.code, 0);
  assert.match(r.out, /over the advised task size/);
});

test('next respects deps, status edits keep comments and record history', () => {
  const cwd = project({ 'plan.yaml': PLAN, 'prd.md': prd });
  assert.match(node('plan.js', ['next', '5'], { cwd }).out, /^T-1\t/);
  node('plan.js', ['start', 'T-1'], { cwd });
  assert.ok(fs.existsSync(path.join(cwd, '.sweet/state/active-task.json')));
  assert.strictEqual(node('plan.js', ['done', 'T-1'], { cwd }).code, 2, 'done refuses without gate verdicts');
  assert.strictEqual(node('plan.js', ['done', 'T-1', '--force'], { cwd }).code, 1, '--force needs a reason');
  assert.strictEqual(node('plan.js', ['done', 'T-1', '--force', 'test fixture'], { cwd }).code, 0);
  assert.match(node('plan.js', ['next', '5'], { cwd }).out, /^T-2\t/);
  const text = fs.readFileSync(path.join(cwd, '.sweet/plan.yaml'), 'utf8');
  assert.match(text, /# inline comment/);
  const hist = fs.readFileSync(path.join(cwd, '.sweet/state/history.jsonl'), 'utf8').trim().split('\n');
  assert.strictEqual(hist.length, 3);
  assert.match(hist[1], /"forced":"test fixture"/);
});

test('team mode reads plan/*.yaml and edits the right file', () => {
  const epic2 = 'version: 1\nitems:\n  - id: T-AB-1\n    title: Theirs\n    status: todo\n    estimate: 1000\n';
  const cwd = project({ 'plan.yaml': PLAN, 'plan/E-AB-1.yaml': epic2, 'prd.md': prd });
  node('plan.js', ['block', 'T-AB-1', 'waiting on owner'], { cwd });
  assert.match(fs.readFileSync(path.join(cwd, '.sweet/plan/E-AB-1.yaml'), 'utf8'), /status: blocked/);
  assert.match(node('plan.js', ['status'], { cwd }).out, /blocked: T-AB-1/);
});

test('status reports hours, calibrate needs history, usage keeps last row per session', () => {
  const cwd = project({
    'plan.yaml': PLAN, 'prd.md': prd,
    'metrics/sessions/s1.json': JSON.stringify({ ts: '2026-01-01T01:00:00Z', session: 's1', uncached_tokens: 900, context_tokens: 9 }),
    'metrics/sessions/s2.json': JSON.stringify({ ts: '2026-01-02T00:00:00Z', session: 's2', uncached_tokens: 50, context_tokens: 1 }),
  });
  assert.match(node('plan.js', ['status'], { cwd }).out, /about [\d.]+ h at 2 h per 100k/);
  assert.match(node('plan.js', ['calibrate'], { cwd }).out, /need 3\+ finished tasks/);
  const u = node('plan.js', ['usage'], { cwd }).out;
  assert.match(u, /\| 900 \|/);
  assert.match(u, /2 sessions, 950 uncached tokens/);
});
