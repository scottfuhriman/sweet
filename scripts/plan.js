#!/usr/bin/env node
'use strict';
// Deterministic plan operations over .sweet/plan.yaml. No dependencies.
// Usage: node plan.js <command> [args]
//   validate              schema, ids, deps, cycles, budget per task, requirement coverage
//   status                counts by status and per container progress
//   next [n]              the n ready tasks (deps done), priority then id order
//   show <id>             one item as compact JSON (its context pack)
//   start <id>            mark doing and record the active task
//   set <id> <status>     change status (todo|doing|review|done|blocked|dropped)
//   done <id> [--force "<reason>"]   mark done; refuses while required review gates lack a recorded verdict
//   finish <id>           run diff-risk if needed, check every required gate is recorded, then mark done
//   audit                 problems in done and review tasks (missing pack, diff, current gates, commit; backfill signs) and health
//   check <id>            run quality.test_command and lint_command in the task's worktree and record the results as gates
//   merged [id]           move review tasks whose PR has merged to done, and prune their worktrees
//   block <id> <reason>   mark blocked with a logged reason
//   commit-state [label]  one commit of .sweet/ tracked state in the main checkout, skipped when unchanged
//   stop <reason>         ask scripts/l4-run to stop before the next batch
//   tokens <id> <n> [label]  record subagent tokens for a task (usage --tasks adds them up)
//   checkpoint <id>       keep status, clear active task, note that a handoff exists
//   trace                 requirement -> tasks -> status table
//   graph                 mermaid dependency graph
//   pack <id> [--save]    the task plus only the document sections it references (builder and reviewer input);
//                         --save writes state/packs/<id>.md in the main checkout and prints only the path
//   section <file> <h>    one markdown section by heading
//   next --parallel <n>   up to n ready tasks whose context.files do not overlap (for L3 and L4)
//   gate <id> <gate> <pass|fail|warn> [categories]   record a gate result in state/gates.jsonl
//   gates [id]            gate result summary (for /sweet:learn)
//   calibrate             measured hours per 100k tokens from history
//   usage [n]             token totals per session
// Status edits rewrite only the status line, so comments and layout survive.
const fs = require('fs');
const path = require('path');
const { findRoot, load, loadPlan, writeJson } = require('./lib/state');
const { STATUSES, isTask, estimateTotal, readyItems } = require('./lib/plan-model');
const { section, resolve } = require('./lib/sections');

const argv = process.argv.slice(2);
const [cmd, a1, a2] = argv;
const root = findRoot();
if (!root) die('no .sweet/ folder found. Run /sweet:setup first.');
const { dir, config, state } = load(root);
const { spawnSync } = require('child_process');
const noPlan = ['map', 'help', 'section', 'gate', 'gates', 'stop', 'tokens', 'commit-state'].includes(cmd) || (cmd === 'usage' && a1 !== '--tasks');
const plan = noPlan ? { items: [] } : loadPlan(dir);
if (!plan) die('no .sweet/plan.yaml yet. Run /sweet:plan first.');
const est = config.estimates || {};
const hoursPer100k = Number(est.hours_per_100k_tokens) || 2;
const hours = (tokens) => Math.round((tokens / 100000) * hoursPer100k * 10) / 10;
const items = (plan && plan.items) || [];
const byId = new Map(items.map((t) => [String(t.id), t]));

function readJsonFile(file) { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; } }
function readLines(file) {
  try {
    return fs.readFileSync(file, 'utf8').split(/\r?\n/).filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
  } catch { return []; }
}
function die(m) { console.error('plan: ' + m); process.exit(1); }
function need(id) { const t = byId.get(String(id)); if (!t) die(`unknown id ${id}`); return t; }

// ---- state safety: parallel builders and orchestrators share the main checkout's state ----
let lockDepth = 0;
const lockDir = path.join(state, '.lock');
process.on('exit', () => { if (lockDepth > 0) try { fs.rmdirSync(lockDir); } catch { /* gone */ } });
function withLock(fn) {
  if (lockDepth++ === 0) {
    fs.mkdirSync(state, { recursive: true });
    const until = Date.now() + 15000;
    for (;;) {
      try { fs.mkdirSync(lockDir); break; } catch (e) {
        if (e.code !== 'EEXIST') throw e;
        try { if (Date.now() - fs.statSync(lockDir).mtimeMs > 30000) { fs.rmdirSync(lockDir); continue; } } catch { continue; }
        if (Date.now() > until) { lockDepth = 0; die('state is locked by another sweet command (.sweet/state/.lock). Retry; remove the folder only if no sweet command is running.'); }
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50);
      }
    }
  }
  try { return fn(); } finally { if (--lockDepth === 0) try { fs.rmdirSync(lockDir); } catch { /* gone */ } }
}
function appendLog(name, obj) {
  withLock(() => {
    const f = path.join(state, name);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.appendFileSync(f, JSON.stringify(Object.assign({ ts: new Date().toISOString() }, obj)) + '\n');
  });
}

// ---- git and evidence helpers ----
const crypto = require('crypto');
const sha = (s) => crypto.createHash('sha256').update(String(s).replace(/\r\n/g, '\n')).digest('hex').slice(0, 16);
const hashFile = (f) => { try { return sha(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const mainRoot = path.dirname(path.dirname(state));
function git(args, cwd) {
  const r = spawnSync('git', args, { cwd: cwd || mainRoot, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return r.status === 0 ? r.stdout : null;
}
const idRe = (id) => `(^|[^A-Za-z0-9])${String(id).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^A-Za-z0-9]|$)`;
// The worktree a builder used for this task (branch or folder name carries the id), else null.
function taskDir(id) {
  const re = new RegExp(idRe(id), 'i');
  for (const block of (git(['worktree', 'list', '--porcelain']) || '').split(/\r?\n\r?\n/)) {
    const wt = (block.match(/^worktree (.+)$/m) || [])[1];
    const br = (block.match(/^branch (.+)$/m) || [])[1] || '';
    if (wt && path.resolve(wt) !== path.resolve(mainRoot) && (re.test(br) || re.test(path.basename(wt)))) return path.resolve(wt);
  }
  return null;
}
// Remove a finished task's worktree; never forced, so locked or dirty trees are reported and kept.
function prune(id) {
  const wt = taskDir(id);
  if (!wt) return;
  const dirty = git(['status', '--porcelain'], wt);
  if (dirty === null || dirty.trim()) { console.log(`worktree kept (uncommitted changes): ${wt}`); return; }
  const r = spawnSync('git', ['worktree', 'remove', wt], { cwd: mainRoot, encoding: 'utf8' });
  console.log(r.status === 0 ? `worktree removed: ${wt}` : `worktree kept (${(r.stderr || '').trim().split('\n')[0] || 'locked'}): ${wt}`);
}
// Main-session uncached token total right now, from the budget hook's state (newest session).
function tokenSnapshot() {
  try {
    const gd = path.join(state, 'guard');
    const f = fs.readdirSync(gd).filter((x) => x.endsWith('.env')).map((x) => path.join(gd, x))
      .sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0];
    const total = Number(fs.readFileSync(f, 'utf8').trim().split(' ')[1]);
    return Number.isFinite(total) ? total : null;
  } catch { return null; }
}
const prMode = () => config.git && config.git.open_pr === true && !!(git(['remote']) || '').trim();

// Gates a task needs: reviews picked by diff-risk.js, plus tests and lint when commands are configured.
// A verdict counts only for the diff it was recorded against; after the code changes it is stale.
function gateCheck(id) {
  const risk = (() => { try { return JSON.parse(fs.readFileSync(path.join(state, 'diffs', `${id}.json`), 'utf8')); } catch { return null; } })();
  if (!risk) return { risk: null, missing: ['diff-risk (not run)'], last: {} };
  const cur = hashFile(path.join(state, 'diffs', `${id}.diff`));
  const last = {};
  for (const r of readLines(path.join(state, 'gates.jsonl'))) {
    if (r.id !== String(id)) continue;
    last[r.gate] = r.diff_hash && cur && r.diff_hash !== cur ? 'stale' : r.verdict;
  }
  const q = config.quality || {};
  const need = risk.gates.map((g) => g.gate);
  if (q.test_command) need.push('tests');
  if (q.lint_command) need.push('lint');
  const ok = (g) => ['pass', 'warn'].includes(last[g]);
  const missing = need.filter((g) => !(ok(g) || (g === 'spec-code-review' && ok('spec-review') && ok('code-review'))));
  return { risk, missing, last, need };
}
const gatesRequired = () => !(config.quality && config.quality.require_gates === false);

function refuseWithoutGates(t, force, verb) {
  if (!isTask(t) || !gatesRequired()) return;
  const { missing, last } = gateCheck(t.id);
  if (!missing.length) return;
  if (!force) {
    console.error(`plan: ${t.id} cannot move to ${verb} yet. Missing gate verdicts: ${missing.map((g) => (last[g] ? `${g} (${last[g]})` : g)).join(', ')}.`);
    console.error(`  run: plan.js finish ${t.id}   (tests and lint: plan.js check ${t.id}; reviews: plan.js gate ${t.id} <gate> <verdict>)`);
    console.error(`  override (the user decides, not you): plan.js done ${t.id} --force "<reason>"`);
    console.error('  why this refuses: /sweet:help troubleshooting');
    process.exit(2);
  }
  appendLog('history.jsonl', { id: t.id, forced: force, missing });
}

function markDone(id, force) {
  const t = need(id);
  refuseWithoutGates(t, force, 'done');
  setStatus(id, 'done');
  try { fs.unlinkSync(activeFile); } catch { /* none */ }
  console.log(`done ${id}`);
  prune(t.id);
}

function setStatus(id, status, extra) {
  if (!STATUSES.includes(status)) die(`status must be one of ${STATUSES.join(', ')}`);
  withLock(() => writeStatus(id, status, extra));
}
function writeStatus(id, status, extra) {
  const t = need(id);
  const planFile = t.__file;
  const src = fs.readFileSync(planFile, 'utf8');
  const eol = src.includes('\r\n') ? '\r\n' : '\n';
  const lines = src.split(/\r?\n/);
  const esc = String(id).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const start = lines.findIndex((l) => new RegExp(`^\\s*-\\s+id:\\s*["']?${esc}["']?\\s*(#.*)?$`).test(l));
  if (start < 0) die(`could not find "- id: ${id}" line (id must be the first key of the item)`);
  const dash = lines[start].search(/-/);
  const col = lines[start].indexOf('id:');
  let at = -1;
  for (let k = start + 1; k < lines.length; k++) {
    const l = lines[k];
    if (!l.trim() || /^\s*#/.test(l)) continue;
    const ind = l.search(/\S/);
    if (ind <= dash) break;
    if (ind === col && /^\s*status:/.test(l)) { at = k; break; }
  }
  const line = ' '.repeat(col) + 'status: ' + status;
  if (at >= 0) lines[at] = line; else lines.splice(start + 1, 0, line);
  fs.writeFileSync(planFile, lines.join(eol));
  const tok = tokenSnapshot();
  appendLog('history.jsonl', Object.assign({ id: t.id, from: t.status, to: status }, tok == null ? {} : { tokens_at: tok }, extra || {}));
  t.status = status;
}

function reqIds() {
  try {
    const prd = fs.readFileSync(path.join(dir, 'prd.md'), 'utf8');
    return new Set(prd.match(/\b(?:R|NFR)-\d+\b/g) || []);
  } catch { return new Set(); }
}

// R-n bullets in prd.md with no "Acceptance" line before the next requirement or heading
function reqsWithoutAcceptance() {
  let lines;
  try { lines = fs.readFileSync(path.join(dir, 'prd.md'), 'utf8').split(/\r?\n/); } catch { return []; }
  const out = [];
  let cur = null, ok = false;
  const close = () => { if (cur && !ok) out.push(cur); };
  for (const l of lines) {
    const m = l.match(/^\s*[-*]\s+\**(R-\d+)\**/);
    if (m || /^#/.test(l)) { close(); cur = m ? m[1] : null; ok = false; if (m && /\(dropped\)/i.test(l)) cur = null; continue; }
    if (cur && /acceptance|given .* when .* then/i.test(l)) ok = true;
  }
  close();
  return out;
}

function validate() {
  const errs = [], warns = [];
  const seen = new Set();
  const max = Math.floor(config.budget.ceiling_tokens * config.budget.task_max_ratio);
  const reqs = reqIds();
  const covered = new Set();
  for (const t of items) {
    const id = String(t.id || '');
    if (!id) { errs.push('item without id'); continue; }
    if (seen.has(id)) errs.push(`${id}: duplicate id`);
    seen.add(id);
    if (!t.title) errs.push(`${id}: missing title`);
    if (t.status && !STATUSES.includes(t.status)) errs.push(`${id}: bad status "${t.status}"`);
    if (t.parent && !byId.has(String(t.parent))) errs.push(`${id}: parent ${t.parent} not found`);
    for (const d of t.deps || []) if (!byId.has(String(d))) errs.push(`${id}: dep ${d} not found`);
    for (const r of t.reqs || []) { covered.add(r); if (reqs.size && !reqs.has(r)) errs.push(`${id}: requirement ${r} not in prd.md`); }
    if (isTask(t)) {
      const est = estimateTotal(t);
      if (!est) warns.push(`${id}: no token estimate`);
      else if (est > max) warns.push(`${id}: estimate ${est} is over the advised task size ${max}; consider splitting (larger tasks risk lower quality)`);
      const acc = t.acceptance || [];
      if (!acc.length) warns.push(`${id}: no acceptance criteria`);
      else if (acc.length > 6) warns.push(`${id}: ${acc.length} acceptance criteria; more than 6 usually means the task should be split`);
      if (!(t.reqs || []).length) warns.push(`${id}: not traced to a requirement`);
      for (const ref of (t.context && t.context.read) || []) {
        const r = resolve(root, ref);
        if (r.missing) warns.push(`${id}: context.read ${ref} does not exist`);
        else if (r.error) warns.push(`${id}: context.read ${ref}: ${r.error}`);
      }
    }
  }
  for (const r of reqsWithoutAcceptance()) warns.push(`${r}: no acceptance criteria in prd.md`);
  // cycle check (iterative DFS)
  const state = new Map();
  for (const t of items) {
    if (state.get(t.id)) continue;
    const stack = [[t.id, 0]];
    while (stack.length) {
      const top = stack[stack.length - 1];
      const [id, k] = top;
      state.set(id, 1);
      const deps = ((byId.get(String(id)) || {}).deps) || [];
      if (k < deps.length) {
        top[1]++;
        const d = deps[k];
        if (state.get(d) === 1) { errs.push(`dependency cycle through ${id} -> ${d}`); continue; }
        if (!state.get(d) && byId.has(String(d))) stack.push([d, 0]);
      } else { state.set(id, 2); stack.pop(); }
    }
  }
  for (const r of reqs) if (!covered.has(r)) warns.push(`${r}: no task covers this requirement`);
  // Developer documents imported as sources: changed ones and broken requirement links are warnings, never errors.
  const srcLib = require('./lib/sources');
  for (const s of srcLib.check(root, dir, items)) warns.push(`source ${s.problem}: ${s.path}${s.refs.length ? ` (used by ${s.refs.join(', ')})` : ''}; run /sweet:import --update`);
  try {
    for (const m of fs.readFileSync(path.join(dir, 'prd.md'), 'utf8').matchAll(/\*\*((?:R|NFR)-[\w-]+)\*\*[^\n]*?source:\s*([^\s)]+)/g)) {
      const r = resolve(root, m[2]);
      if (r.missing) warns.push(`${m[1]}: source ${m[2]} does not exist`);
      else if (r.error) warns.push(`${m[1]}: source ${m[2]}: ${r.error}`);
    }
  } catch { /* no prd */ }
  // A long dependency chain with a PR per task becomes a stack of unmerged PRs.
  if (config.git && config.git.open_pr === true) {
    const memo = new Map();
    const depth = (id, seen) => {
      if (memo.has(id)) return memo.get(id);
      if (seen.has(id)) return [];
      seen.add(id);
      const t = byId.get(String(id));
      let best = [];
      for (const d of (t && t.deps) || []) { const c = depth(String(d), seen); if (c.length > best.length) best = c; }
      seen.delete(id);
      const out = [String(id), ...best];
      memo.set(id, out);
      return out;
    };
    let longest = [];
    for (const t of items.filter(isTask)) { const c = depth(String(t.id), new Set()); if (c.length > longest.length) longest = c; }
    if (longest.length > 4) warns.push(`dependency chain of ${longest.length} tasks (${longest.slice().reverse().join(' > ')}) means ${longest.length} stacked PRs; prefer independently mergeable slices or merge as you go`);
  }
  for (const w of warns) console.log('warn  ' + w);
  for (const e of errs) console.log('error ' + e);
  console.log(errs.length ? `invalid: ${errs.length} errors, ${warns.length} warnings` : `ok: ${items.length} items, ${warns.length} warnings`);
  process.exit(errs.length ? 1 : 0);
}

// One line showing the whole workflow and where the project is, for the guide and status.
function workflowMap() {
  const p = loadPlan(dir);
  const tasks = p ? p.items.filter(isTask) : [];
  const n = (st) => tasks.filter((t) => t.status === st).length;
  const phase = String(config.phase || 'setup');
  const order = ['setup', 'discover', 'design', 'plan', 'build', 'ship', 'learn'];
  const at = Math.max(0, order.indexOf(phase));
  const has = {
    setup: fs.existsSync(path.join(dir, 'config.yaml')),
    discover: fs.existsSync(path.join(dir, 'prd.md')),
    design: fs.existsSync(path.join(dir, 'architecture.md')) || fs.existsSync(path.join(dir, 'sources.yaml')),
    plan: !!p,
  };
  const parts = order.map((ph, i) => {
    let label = ph;
    if (ph === 'discover' && fs.existsSync(path.join(dir, 'sources.yaml'))) label = 'import';
    if (ph === 'build' && tasks.length) {
      const extra = [n('review') && `${n('review')} waiting on merge`, n('blocked') && `${n('blocked')} blocked`].filter(Boolean).join(', ');
      label += ` (${n('done')}/${tasks.length} done${extra ? ', ' + extra : ''})`;
    }
    if (i === at) return `[${label}]`;
    return (i < at || has[ph]) ? `${label} ✓` : label;
  });
  return 'workflow: ' + parts.join(' > ') + '   ([ ] = you are here)';
}

function status() {
  console.log(workflowMap());
  const tasks = items.filter(isTask);
  const count = {};
  for (const t of tasks) count[t.status || 'todo'] = (count[t.status || 'todo'] || 0) + 1;
  const left = tasks.filter((t) => !['done', 'dropped'].includes(t.status)).reduce((s, t) => s + estimateTotal(t), 0);
  console.log(`tasks: ${tasks.length}  ` + STATUSES.filter((s) => count[s]).map((s) => `${s}=${count[s]}`).join('  '));
  if (tasks.length) {
    const pct = (k) => Math.round(((count[k] || 0) / tasks.length) * 100);
    console.log(config.git && config.git.open_pr === true
      ? `progress: ${pct('done')}% merged, ${pct('review')}% waiting on merge (only merged work counts as done)`
      : `progress: ${pct('done')}% done`);
  }
  console.log(`remaining estimate: ${left} tokens, about ${hours(left)} h at ${hoursPer100k} h per 100k tokens` +
    (est.calibrated ? ` (calibrated ${est.calibrated})` : ' (default rate, run plan.js calibrate after a few tasks)'));
  for (const c of items.filter((t) => !isTask(t))) {
    const kids = tasks.filter((t) => String(t.parent) === String(c.id));
    const done = kids.filter((t) => t.status === 'done').length;
    console.log(`${c.id} ${c.title}: ${done}/${kids.length}`);
  }
  const blocked = tasks.filter((t) => t.status === 'blocked');
  if (blocked.length) console.log('blocked: ' + blocked.map((t) => t.id).join(', '));
  const ready = readyItems(plan).map((t) => t.id);
  console.log('ready: ' + (ready.join(', ') || 'none'));
  const changed = require('./lib/sources').check(root, dir, items);
  if (changed.length) console.log(`sources: ${changed.length} developer document(s) changed since import (${changed.map((s) => s.path).join(', ')}). /sweet:import --update reviews them.`);
  // Local tracker next to a hosted remote: say so, since no issues are being created.
  const kind = (config.tracker && config.tracker.kind) || 'local';
  if (kind === 'local') {
    const r = spawnSync('git', ['remote', '-v'], { cwd: root, encoding: 'utf8' });
    const host = /github\.com/.test(r.stdout || '') ? 'GitHub' : /gitlab/.test(r.stdout || '') ? 'GitLab' : null;
    if (host) console.log(`tracker: local, so no ${host} issues are created for tasks. /sweet:sync publishes them; /sweet:setup tracker switches.`);
  }
  const d = items.filter((t) => isTask(t) && t.status === 'done').filter((t) => isTask(t) && gatesRequired() && gateCheck(t.id).missing.length);
  if (d.length) console.log(`audit: ${d.length} done task(s) missing gate verdicts (${d.slice(0, 5).map((t) => t.id).join(', ')}). plan.js audit for details.`);
}

const activeFile = path.join(state, 'active-task.json');
switch (cmd) {
  case 'validate': validate(); break;
  case 'status': status(); break;
  case 'map': console.log(workflowMap()); break;
  case 'next': {
    const parallel = a1 === '--parallel';
    const n = Number(parallel ? a2 : a1) || 1;
    // Unmerged work piles up into stacks nobody ships; stop handing out work past the cap.
    const cap = Number(config.git && config.git.max_unmerged) || 3;
    const waiting = items.filter((t) => isTask(t) && t.status === 'review');
    if (config.git && config.git.open_pr === true && waiting.length >= cap && !argv.includes('--ignore-cap')) {
      console.error(`plan: ${waiting.length} tasks wait on unmerged PRs (${waiting.map((t) => t.id).join(', ')}), git.max_unmerged is ${cap}. Merge them, run plan.js merged, then plan.js next. Why: /sweet:help troubleshooting`);
      process.exit(3);
    }
    let pick = readyItems(plan);
    if (parallel) {
      // greedy: keep a task only if none of its files is already claimed by a picked task
      const claimed = new Set(), out = [];
      for (const t of pick) {
        const files = ((t.context && t.context.files) || []).map((f) => String(f).toLowerCase());
        if (files.some((f) => claimed.has(f))) continue;
        files.forEach((f) => claimed.add(f));
        out.push(t);
        if (out.length >= n) break;
      }
      pick = out;
    }
    for (const t of pick.slice(0, n)) console.log(`${t.id}\t${estimateTotal(t)}\t${t.title}`);
    break;
  }
  case 'pack': {
    // Everything a fresh builder or reviewer needs, nothing more.
    const t = need(a1);
    const ctx = t.context || {};
    const out = [`# Context pack ${t.id}: ${t.title}`, '', '## Task', '```json', JSON.stringify(t, null, 1), '```'];
    for (const ref of ctx.read || []) {
      const r = resolve(root, ref);
      out.push('', `## ${ref}`);
      if (r.missing) out.push('(file not found)');
      else if (r.body) out.push(r.body);
      else out.push(r.error || r.note || '', ...(r.outline || []));
    }
    const std = resolve(root, '.sweet/coding_standards.md#project-rules');
    if (std.body && std.body.split('\n').length > 1) out.push('', '## Coding standards (project rules)', std.body.split('\n').slice(1).join('\n'));
    try {
      // glossary rows whose term appears in the task text
      const text = JSON.stringify([t.title, t.acceptance, ctx.notes]).toLowerCase();
      const rows = fs.readFileSync(path.join(dir, 'glossary.md'), 'utf8').split(/\r?\n/)
        .filter((l) => /^\|/.test(l) && !/^\|\s*(term|-)/i.test(l))
        .filter((l) => { const term = l.split('|')[1].trim().toLowerCase(); return term && text.includes(term); });
      if (rows.length) out.push('', '## Glossary terms used', '| Term | Meaning | Not to be confused with | Code name |', '|---|---|---|---|', ...rows);
    } catch { /* no glossary */ }
    if ((ctx.files || []).length) out.push('', '## Files to read or create', ...ctx.files.map((f) => `- ${f}${fs.existsSync(path.resolve(root, f)) ? '' : ' (new)'}`));
    if (argv.includes('--save')) {
      const f = path.join(state, 'packs', `${t.id}.md`);
      fs.mkdirSync(path.dirname(f), { recursive: true });
      fs.writeFileSync(f, out.join('\n') + '\n');
      console.log(f.split(path.sep).join('/'));
    } else console.log(out.join('\n'));
    break;
  }
  case 'section': {
    if (!a1 || !a2) die('usage: section <file> <heading>');
    const file = path.resolve(root, a1);
    let text;
    try { text = fs.readFileSync(file, 'utf8'); } catch { die(`cannot read ${a1}`); }
    const body = section(text, argv.slice(2).join(' '));
    if (body == null) die(`no heading matching "${argv.slice(2).join(' ')}" in ${a1}`);
    console.log(body);
    break;
  }
  case 'gate': {
    const [, id, gate, verdict, ...cats] = argv;
    if (!id || !gate || !['pass', 'fail', 'warn'].includes(verdict)) die('usage: gate <id> <gate> <pass|fail|warn> [category ...]');
    if (['tests', 'lint'].includes(gate)) die(`${gate} results are recorded by plan.js check ${id}, which runs the command itself (/sweet:help troubleshooting)`);
    const risk = readJsonFile(path.join(state, 'diffs', `${id}.json`));
    const diffHash = hashFile(path.join(state, 'diffs', `${id}.diff`));
    appendLog('gates.jsonl', Object.assign({ id, gate, verdict, categories: cats }, diffHash ? { diff_hash: diffHash } : {}, risk && risk.head ? { head: risk.head } : {}));
    console.log(`recorded ${gate} ${verdict} for ${id}`);
    break;
  }
  case 'gates': {
    const rows = readLines(path.join(state, 'gates.jsonl')).filter((r) => !a1 || r.id === a1);
    const by = {}, cats = {};
    for (const r of rows) {
      const k = r.gate;
      by[k] = by[k] || { pass: 0, fail: 0, warn: 0 };
      by[k][r.verdict] = (by[k][r.verdict] || 0) + 1;
      for (const c of r.categories || []) cats[c] = (cats[c] || 0) + 1;
    }
    console.log('| gate | pass | warn | fail |\n|---|---|---|---|');
    for (const [k, v] of Object.entries(by)) console.log(`| ${k} | ${v.pass} | ${v.warn} | ${v.fail} |`);
    const top = Object.entries(cats).sort((x, y) => y[1] - x[1]).slice(0, 8);
    console.log(`${rows.length} results` + (top.length ? `; top finding categories: ${top.map(([c, n]) => `${c} ${n}`).join(', ')}` : ''));
    break;
  }
  case 'show': console.log(JSON.stringify(need(a1))); break;
  case 'start':
    setStatus(a1, 'doing');
    writeJson(activeFile, { id: need(a1).id, started: new Date().toISOString() });
    console.log(`started ${a1}`);
    break;
  case 'set': {
    // done and review carry the same gate check as done/finish, so set is not a way around it
    const fi = argv.indexOf('--force');
    const reason = fi > 0 ? (argv[fi + 1] || '').trim() : null;
    if (fi > 0 && !reason) die('--force needs a reason');
    if (a2 === 'done') { markDone(a1, reason); break; }
    if (a2 === 'review') refuseWithoutGates(need(a1), reason, 'review');
    if (a2 === 'blocked') die(`use plan.js block ${a1} "<reason>" so the reason is logged (/sweet:help troubleshooting)`);
    setStatus(a1, a2);
    console.log(`${a1} -> ${a2}`);
    break;
  }
  case 'block': {
    const reason = argv.slice(2).join(' ').trim();
    if (!a1 || !reason) die('usage: block <id> "<reason>"');
    setStatus(a1, 'blocked', { reason });
    try { if ((readJsonFile(activeFile) || {}).id === need(a1).id) fs.unlinkSync(activeFile); } catch { /* none */ }
    console.log(`blocked ${a1}: ${reason}`);
    break;
  }
  case 'check': {
    // Tests and lint run by the tool, so their results are evidence, not a report.
    const t = need(a1);
    const wt = taskDir(t.id) || root;
    const q = config.quality || {};
    const cmds = [['tests', q.test_command], ['lint', q.lint_command]].filter((c) => c[1]);
    if (!cmds.length) { console.log('check: no quality.test_command or lint_command configured, so nothing was run. Set them so tests are tool-verified.'); break; }
    const dr = spawnSync(process.execPath, [path.join(__dirname, 'diff-risk.js'), String(t.id)], { cwd: wt, encoding: 'utf8' });
    if (dr.status !== 0) die(`diff-risk failed: ${(dr.stderr || '').trim()}`);
    const risk = readJsonFile(path.join(state, 'diffs', `${t.id}.json`)) || {};
    const diffHash = hashFile(path.join(state, 'diffs', `${t.id}.diff`));
    let failed = 0;
    for (const [gate, command] of cmds) {
      const log = path.join(state, 'checks', `${t.id}-${gate}.log`);
      const r = spawnSync(process.execPath, [path.join(__dirname, 'run-check.js'), '--log', log, '--', command], { cwd: wt, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
      const exit = r.status == null ? 1 : r.status;
      process.stdout.write(`## ${gate}: ${command}\n${r.stdout || ''}`);
      if (exit !== 0) failed++;
      appendLog('gates.jsonl', { id: String(t.id), gate, verdict: exit === 0 ? 'pass' : 'fail', by: 'check', exit, out_hash: hashFile(log), cmd_hash: sha(command), diff_hash: diffHash, head: risk.head || null });
    }
    console.log(failed ? `check: ${failed} of ${cmds.length} failed for ${t.id}` : `check: ${t.id} passed ${cmds.map((c) => c[0]).join(' and ')}`);
    process.exit(failed ? 2 : 0);
  }
  case 'merged': {
    // review = PR open; done = merged. Squash merges keep the id in the title, so main's log finds them.
    const targets = a1 ? [need(a1)] : items.filter((t) => isTask(t) && t.status === 'review');
    if (!targets.length) { console.log('merged: no tasks waiting on a merge'); break; }
    const base = (config.git && config.git.base_branch) || 'main';
    if ((git(['remote']) || '').trim()) spawnSync('git', ['fetch', '-q', 'origin', base], { cwd: mainRoot, timeout: 30000 });
    const refs = [`origin/${base}`, base].filter((r) => git(['rev-parse', '--verify', '-q', r]) !== null);
    const gh = !spawnSync('gh', ['--version']).error;
    for (const t of targets) {
      let hit = refs.some((r) => (git(['log', r, '-E', '-i', `--grep=${idRe(t.id)}`, '-n', '1', '--format=%H']) || '').trim());
      if (!hit && gh) {
        const r = spawnSync('gh', ['pr', 'list', '--state', 'merged', '--search', `${t.id} in:title`, '--json', 'title', '--limit', '5'], { cwd: mainRoot, encoding: 'utf8' });
        try { hit = JSON.parse(r.stdout || '[]').some((p) => new RegExp(idRe(t.id), 'i').test(p.title)); } catch { /* gh not authenticated */ }
      }
      if (!hit) { console.log(`${t.id}: not merged yet`); continue; }
      setStatus(t.id, 'done', { merged: true });
      console.log(`${t.id}: merged -> done`);
      prune(t.id);
    }
    break;
  }
  case 'commit-state': {
    // One commit for the batch's tracked state, made in the main checkout; nothing staged means no commit.
    const label = argv.slice(1).join(' ').trim() || new Date().toISOString().slice(0, 16);
    if (git(['add', '-A', '--', '.sweet']) === null) die('git add failed (is this a git repository?)');
    if (spawnSync('git', ['diff', '--cached', '--quiet', '--', '.sweet'], { cwd: mainRoot }).status === 0) { console.log('commit-state: nothing changed, no commit'); break; }
    const msg = `chore(sweet): state ${label}`;
    if (git(['commit', '-q', '-m', msg, '--', '.sweet']) === null) die('git commit failed');
    console.log(`commit-state: ${(git(['rev-parse', '--short', 'HEAD']) || '').trim()} ${msg}`);
    break;
  }
  case 'stop': {
    // L4 runs call this when the owner is needed; l4-run stops before the next batch.
    const reason = argv.slice(1).join(' ').trim();
    if (!reason) die('usage: stop "<reason>"');
    withLock(() => fs.writeFileSync(path.join(state, 'l4-stop'), `${new Date().toISOString()} ${reason}\n`));
    appendLog('history.jsonl', { id: 'L4', stop: reason });
    console.log(`stop requested: ${reason}`);
    break;
  }
  case 'tokens': {
    // Subagent tokens for a task (the Agent result reports them); main-session tokens come from the hook.
    const n = Number(a2);
    if (!a1 || !Number.isFinite(n) || n < 0) die('usage: tokens <id> <count> [label]');
    appendLog('tokens.jsonl', { id: String(a1), tokens: Math.round(n), label: argv.slice(3).join(' ') || 'agent' });
    console.log(`recorded ${Math.round(n)} tokens for ${a1}`);
    break;
  }
  case 'done': {
    const fi = argv.indexOf('--force');
    const reason = fi > 0 ? (argv[fi + 1] || '').trim() : null;
    if (fi > 0 && !reason) die('--force needs a reason, e.g. --force "docs only, no review needed"');
    markDone(a1, reason);
    break;
  }
  case 'finish': {
    // Refresh the diff in the task's own worktree, then refuse until every required gate has a current verdict.
    const t = need(a1);
    const wt = taskDir(t.id) || root;
    const r = spawnSync(process.execPath, [path.join(__dirname, 'diff-risk.js'), String(t.id)], { cwd: wt, encoding: 'utf8' });
    if (r.status !== 0) die(`diff-risk failed: ${(r.stderr || '').trim()}`);
    const c = gateCheck(t.id);
    if (c.missing.length && gatesRequired()) {
      const why = Object.fromEntries(c.risk.gates.map((g) => [g.gate, g.why]));
      console.log(`${t.id} needs these gates first (diff: .sweet/state/diffs/${t.id}.diff):`);
      for (const g of c.missing) {
        const how = ['tests', 'lint'].includes(g) ? `plan.js check ${t.id}` : `review, then plan.js gate ${t.id} ${g} <pass|fail|warn>`;
        console.log(`- ${g}${c.last[g] ? ` (last: ${c.last[g]})` : ''}: ${why[g] || 'configured command'} -> ${how}`);
      }
      console.log(`Then plan.js finish ${t.id} again. "stale" means the code changed after that verdict. More: /sweet:help troubleshooting`);
      process.exit(2);
    }
    if (prMode()) {
      setStatus(t.id, 'review', { awaiting: 'merge' });
      try { fs.unlinkSync(activeFile); } catch { /* none */ }
      console.log(`review ${t.id}: gates passed, PR waiting on merge. plan.js merged moves it to done once merged.`);
    } else markDone(t.id, null);
    break;
  }
  case 'audit': {
    // Detection, not prevention: the model can write files directly, so look for the traces that leaves.
    const gitLog = (id) => (git(['log', '--oneline', '-E', '-i', `--grep=${idRe(id)}`, '-n', '1'], root) || '').trim();
    const gates = readLines(path.join(state, 'gates.jsonl'));
    const hist = readLines(path.join(state, 'history.jsonl'));
    const q = config.quality || {};
    const rows = [];
    const add = (id, m) => rows.push(`| ${id} | ${m} |`);
    for (const t of items.filter((x) => isTask(x) && ['done', 'review'].includes(x.status))) {
      const miss = [];
      if (!fs.existsSync(path.join(state, 'packs', `${t.id}.md`))) miss.push('pack');
      if (!fs.existsSync(path.join(state, 'diffs', `${t.id}.diff`))) miss.push('diff');
      const g = gateCheck(t.id);
      if (gatesRequired() && g.missing.length) miss.push('gates: ' + g.missing.map((x) => (g.last[x] ? `${x} (${g.last[x]})` : x)).join(' '));
      if (!gitLog(t.id)) miss.push('commit citing id');
      const doneAt = (hist.filter((h) => h.id === t.id && h.to === t.status).pop() || {}).ts;
      const mine = gates.filter((r) => r.id === String(t.id));
      if (doneAt && mine.some((r) => r.ts > doneAt)) miss.push(`gate recorded after it was marked ${t.status} (backfilled?)`);
      for (const r of mine.filter((x) => ['tests', 'lint'].includes(x.gate))) {
        if (r.by !== 'check') { miss.push(`${r.gate} record not written by plan.js check`); break; }
        const cmd = r.gate === 'tests' ? q.test_command : q.lint_command;
        if (cmd && r.cmd_hash && r.cmd_hash !== sha(cmd)) { miss.push(`${r.gate} command changed since the check ran`); break; }
      }
      if (miss.length) add(t.id, miss.join('; '));
    }
    // several tasks' gates stamped in the same second points at a batch written after the fact
    const bySec = {};
    for (const r of gates) { const k = String(r.ts).slice(0, 19); (bySec[k] = bySec[k] || new Set()).add(r.id); }
    for (const [sec, ids] of Object.entries(bySec)) if (ids.size >= 3) add([...ids].join(' '), `gate records for ${ids.size} tasks in the same second (${sec}), likely backfilled`);
    for (const t of items.filter((x) => isTask(x) && x.status === 'doing')) {
      const last = gates.filter((r) => r.id === String(t.id)).pop();
      if (last && last.verdict === 'fail') add(t.id, `in doing with a failed ${last.gate}; fix it or plan.js block ${t.id} "<reason>"`);
    }
    const health = [];
    const review = items.filter((x) => isTask(x) && x.status === 'review').length;
    if (review) health.push(`${review} waiting on merge`);
    if (!q.test_command) health.push('no quality.test_command, so tests are not tool-verified');
    if (!rows.length) console.log('audit: every done task has its pack, diff, current gate verdicts and commit.');
    else {
      console.log(['| task | problem |', '|---|---|', ...rows].join('\n'));
      console.log(`${rows.length} problem(s). Packs: plan.js pack <id> --save. Tests: plan.js check <id>. Reviews: plan.js gate, then plan.js finish <id>.`);
    }
    if (health.length) console.log('health: ' + health.join('; '));
    break;
  }
  case 'checkpoint':
    need(a1);
    try { fs.unlinkSync(activeFile); } catch { /* none */ }
    console.log(`checkpointed ${a1}; resume from .sweet/state/handoff/${a1}.md`);
    break;
  case 'trace': {
    const rows = new Map();
    for (const t of items.filter(isTask)) for (const r of t.reqs || []) {
      if (!rows.has(r)) rows.set(r, []);
      rows.get(r).push(`${t.id}:${t.status || 'todo'}`);
    }
    for (const r of reqIds()) if (!rows.has(r)) rows.set(r, []);
    console.log('| req | tasks |\n|---|---|');
    for (const [r, ts] of [...rows].sort((x, y) => x[0].localeCompare(y[0], undefined, { numeric: true }))) {
      console.log(`| ${r} | ${ts.join(', ') || 'UNCOVERED'} |`);
    }
    break;
  }
  case 'graph': {
    console.log('graph TD');
    for (const t of items.filter(isTask)) {
      console.log(`  ${t.id}["${t.id} ${String(t.title).replace(/"/g, "'")} (${t.status || 'todo'})"]`);
      for (const d of t.deps || []) console.log(`  ${d} --> ${t.id}`);
    }
    break;
  }
  case 'calibrate': {
    // actual hours per 100k estimated tokens, from first "doing" to "done" in history (median)
    const rows = readLines(path.join(state, 'history.jsonl'));
    const start = new Map(), rates = [];
    for (const r of rows) {
      if (r.to === 'doing' && !start.has(r.id)) start.set(r.id, Date.parse(r.ts));
      if (r.to === 'done' && start.has(r.id)) {
        const t = byId.get(String(r.id));
        const e = t && estimateTotal(t);
        const h = (Date.parse(r.ts) - start.get(r.id)) / 3600000;
        if (e && h > 0) rates.push(h / (e / 100000));
      }
    }
    if (rates.length < 3) { console.log(`need 3+ finished tasks with history, have ${rates.length}; keeping ${hoursPer100k} h per 100k`); break; }
    rates.sort((x, y) => x - y);
    const med = Math.round(rates[Math.floor(rates.length / 2)] * 100) / 100;
    console.log(`measured ${med} h per 100k tokens over ${rates.length} tasks (current setting ${hoursPer100k}).`);
    console.log(`to apply: set estimates.hours_per_100k_tokens: ${med} and estimates.calibrated: ${new Date().toISOString().slice(0, 10)} in config.yaml`);
    break;
  }
  case 'usage': {
    if (a1 === '--tasks') {
      // Per task: main-session tokens while it was active (from status snapshots) plus recorded subagent tokens.
      const hist = readLines(path.join(state, 'history.jsonl'));
      const sub = {};
      for (const r of readLines(path.join(state, 'tokens.jsonl'))) sub[r.id] = (sub[r.id] || 0) + (r.tokens || 0);
      const rows = [];
      for (const t of items.filter(isTask)) {
        const h = hist.filter((x) => x.id === t.id && x.tokens_at != null);
        const startAt = h.find((x) => x.to === 'doing');
        const endAt = [...h].reverse().find((x) => ['done', 'review', 'blocked'].includes(x.to));
        const main = startAt && endAt && endAt.tokens_at >= startAt.tokens_at ? endAt.tokens_at - startAt.tokens_at : null;
        if (main == null && !sub[t.id]) continue;
        const actual = (main || 0) + (sub[t.id] || 0);
        const e = estimateTotal(t);
        rows.push(`| ${t.id} | ${t.status || 'todo'} | ${e} | ${main == null ? '' : main} | ${sub[t.id] || ''} | ${actual} | ${e ? (actual / e).toFixed(2) : ''} |`);
      }
      console.log('| task | status | estimate | main session | subagents | actual | actual/estimate |\n|---|---|---|---|---|---|---|');
      rows.forEach((r) => console.log(r));
      console.log(`${rows.length} tasks with token data. Main-session counts overlap when tasks run in parallel; subagent counts come from plan.js tokens.`);
      break;
    }
    // one file per session; compactions do not reset the count, so this is the session's full total
    const sd = path.join(dir, 'metrics', 'sessions');
    let rows = [];
    try { rows = fs.readdirSync(sd).filter((f) => f.endsWith('.json')).flatMap((f) => readLines(path.join(sd, f))); } catch { /* none yet */ }
    const list = rows.sort((x, y) => String(x.ts).localeCompare(String(y.ts))).slice(-(Number(a1) || 20));
    console.log('| session | last seen | task | uncached tokens | context tokens |\n|---|---|---|---|---|');
    for (const r of list) console.log(`| ${String(r.session).slice(0, 8)} | ${String(r.ts).slice(0, 16)} | ${r.task || ''} | ${r.uncached_tokens} | ${r.context_tokens} |`);
    const tot = list.reduce((s, r) => s + (r.uncached_tokens || 0), 0);
    console.log(`${list.length} sessions, ${tot} uncached tokens in total`);
    break;
  }
  default:
    console.log('commands: validate | status | next [n] | show <id> | pack <id> [--save] | start <id> | check <id> | gate ... | finish <id> | merged [id] | block <id> <reason> | set <id> <status> | done <id> | checkpoint <id> | audit | commit-state [label] | stop <reason> | tokens <id> <n> | trace | graph | calibrate | usage [n|--tasks]');
}
