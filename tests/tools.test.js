'use strict';
// Token-saving tools: sections, context packs, parallel picking, gate log, compact runner, diff risk, dependency counts.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { section } = require('../scripts/lib/sections');
const { project, node, run, PLAN } = require('./helpers');

const ARCH = '# Architecture\n\n## Components\nweb, api\n\n## Interfaces and contracts\nPOST /login {user, pass}\n### Errors\n401 on bad pass\n\n## Data model\nusers\n';
const prd = '- **R-1** (must) login\n  - Acceptance: Given a user when they log in then they see home\n- **R-2** (should) export\n';

test('section() finds a heading by slug prefix and stops at the next peer heading', () => {
  const s = section(ARCH, 'interfaces');
  assert.match(s, /^## Interfaces and contracts/);
  assert.match(s, /401 on bad pass/);
  assert.doesNotMatch(s, /Data model/);
  assert.strictEqual(section(ARCH, 'nope'), null);
});

test('plan.js section and pack', () => {
  const plan = PLAN.replace('acceptance:\n      - works', 'acceptance:\n      - login works\n    context:\n      read: [.sweet/architecture.md#interfaces, .sweet/missing.md]\n      files: [src/login.js]');
  const cwd = project({
    'plan.yaml': plan, 'prd.md': prd, 'architecture.md': ARCH,
    'glossary.md': '| Term | Meaning | Not to be confused with | Code name |\n|---|---|---|---|\n| login | start a session | sign up | login |\n| invoice | a bill | | |\n',
    'coding_standards.md': '# Standards\n## Defaults\n- x\n## Project rules\n- use fetch, not axios\n',
  });
  assert.match(node('plan.js', ['section', '.sweet/architecture.md', 'data', 'model'], { cwd }).out, /^## Data model\nusers/);
  const pack = node('plan.js', ['pack', 'T-1'], { cwd }).out;
  assert.match(pack, /POST \/login/);
  assert.doesNotMatch(pack, /## Data model/);
  assert.match(pack, /\(file not found\)/);
  assert.match(pack, /use fetch, not axios/);
  assert.match(pack, /\| login \|/);
  assert.doesNotMatch(pack, /invoice/);
  assert.match(pack, /src\/login\.js \(new\)/);
  const v = node('plan.js', ['validate'], { cwd }).out;
  assert.match(v, /context.read .sweet\/missing.md does not exist/);
  assert.match(v, /R-2: no acceptance criteria in prd.md/);
  assert.doesNotMatch(v, /R-1: no acceptance/);
});

test('next --parallel skips tasks that share files', () => {
  const p = `version: 1
items:
  - id: A
    title: a
    status: todo
    context: {files: [src/x.js]}
  - id: B
    title: b
    status: todo
    context: {files: [src/x.js, src/y.js]}
  - id: C
    title: c
    status: todo
    context: {files: [src/z.js]}
`;
  const cwd = project({ 'plan.yaml': p });
  const out = node('plan.js', ['next', '--parallel', '3'], { cwd }).out.trim().split('\n').map((l) => l.split('\t')[0]);
  assert.deepStrictEqual(out, ['A', 'C']);
});

test('gate log and summary', () => {
  const cwd = project({ 'plan.yaml': PLAN });
  node('plan.js', ['gate', 'T-1', 'code-review', 'fail', 'correctness', 'naming'], { cwd });
  node('plan.js', ['gate', 'T-1', 'code-review', 'pass'], { cwd });
  node('plan.js', ['gate', 'T-2', 'security-review', 'warn', 'injection'], { cwd });
  const out = node('plan.js', ['gates'], { cwd }).out;
  assert.match(out, /\| code-review \| 1 \| 0 \| 1 \|/);
  assert.match(out, /3 results; top finding categories: /);
  assert.strictEqual(node('plan.js', ['gate', 'T-1', 'x', 'maybe'], { cwd }).code, 1);
});

test('run-check summarizes failures and saves the full log', () => {
  const cwd = project({});
  const script = 'console.log("\\x1b[32mok 1\\x1b[0m"); for (let i = 0; i < 200; i++) console.log("noise " + i); console.log("FAIL test_login: expected 200 got 401"); process.exit(3)';
  const r = node('run-check.js', ['--lines', '3', '--', `"${process.execPath}" -e "${script.replace(/"/g, '\\"')}"`], { cwd });
  assert.strictEqual(r.code, 3);
  assert.match(r.out, /exit 3 in/);
  assert.match(r.out, /--- failures ---\n[\s\S]*FAIL test_login: expected 200 got 401/);
  assert.ok(r.out.split('\n').length < 20, 'summary stays short');
  assert.doesNotMatch(r.out, /\x1b\[/);
  assert.match(fs.readFileSync(path.join(cwd, '.sweet/state/last-check.log'), 'utf8'), /noise 150/);
});

test('diff-risk: small safe change gets one combined reviewer, risky change gets security', () => {
  const cwd = project({ 'config.yaml': 'git:\n  base_branch: main\n' });
  const git = (...a) => run('git', ['-c', 'user.email=t@example.com', '-c', 'user.name=t', ...a], { cwd });
  git('init', '-q', '-b', 'main');
  fs.writeFileSync(path.join(cwd, 'readme.md'), 'hello\n');
  git('add', '.'); git('commit', '-q', '-m', 'init');
  fs.writeFileSync(path.join(cwd, 'readme.md'), 'hello world\n');
  let r = JSON.parse(node('diff-risk.js', ['T-1'], { cwd }).out);
  assert.deepStrictEqual(r.gates.map((g) => g.gate), ['spec-code-review']);
  assert.ok(r.skipped.includes('security-review'));
  assert.ok(fs.existsSync(path.resolve(cwd, r.diff)));

  fs.mkdirSync(path.join(cwd, 'src'));
  fs.writeFileSync(path.join(cwd, 'src', 'auth.js'), Array.from({ length: 50 }, (_, i) => `const password${i} = process.env.P;`).join('\n'));
  fs.writeFileSync(path.join(cwd, 'package.json'), '{"dependencies":{"left-pad":"1"}}');
  git('add', '.');
  r = JSON.parse(node('diff-risk.js', ['T-2', '--staged'], { cwd }).out);
  const gates = r.gates.map((g) => g.gate);
  assert.deepStrictEqual(gates, ['spec-review', 'code-review', 'security-review', 'license', 'deps']);
});

test('licenses.js counts direct dependencies across ecosystems', () => {
  const cwd = project({ 'config.yaml': 'dependencies:\n  max_direct: 4\n' });
  const w = (f, s) => fs.writeFileSync(path.join(cwd, f), s);
  w('requirements.txt', 'flask==3\n# comment\nrequests\n');
  w('go.mod', 'module x\n\nrequire (\n\tgithub.com/a/b v1.0.0\n\tgithub.com/c/d v1.0.0 // indirect\n)\n');
  w('Cargo.toml', '[package]\nname = "x"\n\n[dependencies]\nserde = "1"\ntokio = { version = "1" }\n\n[dev-dependencies]\nfoo = "1"\n');
  const r = node('licenses.js', [], { cwd });
  assert.match(r.out, /direct dependencies: pip 2, go 1, cargo 2/);
  assert.match(r.out, /BUDGET\s+5 direct dependencies exceeds max_direct 4/);
  assert.strictEqual(r.code, 1);
});

test('diff-risk rejects a flag where the id belongs and takes the id from the active task', () => {
  const cwd = project({ 'plan.yaml': PLAN });
  const git = (...a) => run('git', ['-c', 'user.email=t@example.com', '-c', 'user.name=t', ...a], { cwd });
  git('init', '-q', '-b', 'main');
  fs.writeFileSync(path.join(cwd, 'a.txt'), '1\n');
  git('add', '.'); git('commit', '-q', '-m', 'init');
  assert.strictEqual(node('diff-risk.js', ['--bogus'], { cwd }).code, 1);
  node('plan.js', ['start', 'T-1'], { cwd });
  fs.writeFileSync(path.join(cwd, 'a.txt'), '2\n');
  git('add', '.');
  const r = JSON.parse(node('diff-risk.js', ['--cached'], { cwd }).out);
  assert.strictEqual(r.id, 'T-1');
  assert.ok(fs.existsSync(path.join(cwd, '.sweet/state/diffs/T-1.diff')));
});

test('finish runs diff-risk, lists missing gates, then marks done; audit reports gaps', () => {
  const cwd = project({ 'plan.yaml': PLAN });
  const git = (...a) => run('git', ['-c', 'user.email=t@example.com', '-c', 'user.name=t', ...a], { cwd });
  git('init', '-q', '-b', 'main');
  fs.writeFileSync(path.join(cwd, 'a.txt'), '1\n');
  git('add', '.'); git('commit', '-q', '-m', 'init');
  node('plan.js', ['start', 'T-1'], { cwd });
  fs.writeFileSync(path.join(cwd, 'a.txt'), '2\n');
  let r = node('plan.js', ['finish', 'T-1'], { cwd });
  assert.strictEqual(r.code, 2);
  assert.match(r.out, /spec-code-review/);
  node('plan.js', ['gate', 'T-1', 'spec-code-review', 'pass'], { cwd });
  r = node('plan.js', ['finish', 'T-1'], { cwd });
  assert.strictEqual(r.code, 0, r.err);
  const a = node('plan.js', ['audit'], { cwd }).out;
  assert.match(a, /T-1 \| pack; commit citing id/);
  node('plan.js', ['pack', 'T-1', '--save'], { cwd });
  git('commit', '-q', '-am', 'feat(T-1): x');
  assert.match(node('plan.js', ['audit'], { cwd }).out, /every done task/);
});

test('state written from a git worktree lands in the main checkout', () => {
  const cwd = project({ 'plan.yaml': PLAN });
  const git = (...a) => run('git', ['-c', 'user.email=t@example.com', '-c', 'user.name=t', ...a], { cwd });
  git('init', '-q', '-b', 'main');
  git('add', '.'); git('commit', '-q', '-m', 'init');
  const wt = cwd + '-wt';
  git('worktree', 'add', '-q', wt, '-b', 'task');
  node('plan.js', ['pack', 'T-1', '--save'], { cwd: wt });
  node('plan.js', ['gate', 'T-1', 'code-review', 'pass'], { cwd: wt });
  assert.ok(fs.existsSync(path.join(cwd, '.sweet/state/packs/T-1.md')));
  assert.ok(fs.existsSync(path.join(cwd, '.sweet/state/gates.jsonl')));
  assert.ok(!fs.existsSync(path.join(wt, '.sweet/state/gates.jsonl')));
});
