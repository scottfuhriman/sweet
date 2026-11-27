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
//   audit                 list done tasks missing a pack, saved diff, gate record or commit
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
const plan = ['usage', 'help', 'section', 'gate', 'gates'].includes(cmd) ? { items: [] } : loadPlan(dir);
if (!plan) die('no .sweet/plan.yaml yet. Run /sweet:plan first.');
const est = config.estimates || {};
const hoursPer100k = Number(est.hours_per_100k_tokens) || 2;
const hours = (tokens) => Math.round((tokens / 100000) * hoursPer100k * 10) / 10;
const items = (plan && plan.items) || [];
const byId = new Map(items.map((t) => [String(t.id), t]));

function readLines(file) {
  try {
    return fs.readFileSync(file, 'utf8').split(/\r?\n/).filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
  } catch { return []; }
}
function die(m) { console.error('plan: ' + m); process.exit(1); }
function need(id) { const t = byId.get(String(id)); if (!t) die(`unknown id ${id}`); return t; }

// Review gates a task needs (saved by diff-risk.js) and which still lack a pass or warn verdict.
function gateCheck(id) {
  const risk = (() => { try { return JSON.parse(fs.readFileSync(path.join(state, 'diffs', `${id}.json`), 'utf8')); } catch { return null; } })();
  if (!risk) return { risk: null, missing: ['diff-risk (not run)'] };
  const last = {};
  for (const r of readLines(path.join(state, 'gates.jsonl'))) if (r.id === String(id)) last[r.gate] = r.verdict;
  const ok = (g) => ['pass', 'warn'].includes(last[g]);
  const missing = risk.gates.map((g) => g.gate).filter((g) => !(ok(g) || (g === 'spec-code-review' && ok('spec-review') && ok('code-review'))));
  return { risk, missing, last };
}
const gatesRequired = () => !(config.quality && config.quality.require_gates === false);

function markDone(id, force) {
  const t = need(id);
  if (isTask(t) && gatesRequired()) {
    const { missing } = gateCheck(t.id);
    if (missing.length && !force) {
      console.error(`plan: ${t.id} is not done yet. Missing gate verdicts: ${missing.join(', ')}.`);
      console.error(`  run: node plan.js finish ${t.id}   (or record results with plan.js gate ${t.id} <gate> <pass|fail|warn>)`);
      console.error(`  to override: plan.js done ${t.id} --force "<reason>"`);
      process.exit(2);
    }
    if (missing.length) fs.appendFileSync(path.join(state, 'history.jsonl'), JSON.stringify({ ts: new Date().toISOString(), id: t.id, forced: force, missing }) + '\n');
  }
  setStatus(id, 'done');
  try { fs.unlinkSync(activeFile); } catch { /* none */ }
  console.log(`done ${id}`);
}

function setStatus(id, status) {
  if (!STATUSES.includes(status)) die(`status must be one of ${STATUSES.join(', ')}`);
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
  const hist = path.join(state, 'history.jsonl');
  fs.mkdirSync(path.dirname(hist), { recursive: true });
  fs.appendFileSync(hist, JSON.stringify({ ts: new Date().toISOString(), id: t.id, from: t.status, to: status }) + '\n');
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
  for (const w of warns) console.log('warn  ' + w);
  for (const e of errs) console.log('error ' + e);
  console.log(errs.length ? `invalid: ${errs.length} errors, ${warns.length} warnings` : `ok: ${items.length} items, ${warns.length} warnings`);
  process.exit(errs.length ? 1 : 0);
}

function status() {
  const tasks = items.filter(isTask);
  const count = {};
  for (const t of tasks) count[t.status || 'todo'] = (count[t.status || 'todo'] || 0) + 1;
  const left = tasks.filter((t) => !['done', 'dropped'].includes(t.status)).reduce((s, t) => s + estimateTotal(t), 0);
  console.log(`tasks: ${tasks.length}  ` + STATUSES.filter((s) => count[s]).map((s) => `${s}=${count[s]}`).join('  '));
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
  case 'next': {
    const parallel = a1 === '--parallel';
    const n = Number(parallel ? a2 : a1) || 1;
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
    const f = path.join(state, 'gates.jsonl');
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.appendFileSync(f, JSON.stringify({ ts: new Date().toISOString(), id, gate, verdict, categories: cats }) + '\n');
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
  case 'set': setStatus(a1, a2); console.log(`${a1} -> ${a2}`); break;
  case 'done': {
    const fi = argv.indexOf('--force');
    const reason = fi > 0 ? (argv[fi + 1] || '').trim() : null;
    if (fi > 0 && !reason) die('--force needs a reason, e.g. --force "docs only, no review needed"');
    markDone(a1, reason);
    break;
  }
  case 'finish': {
    const t = need(a1);
    let c = gateCheck(t.id);
    if (!c.risk) {
      const r = spawnSync(process.execPath, [path.join(__dirname, 'diff-risk.js'), String(t.id)], { cwd: root, encoding: 'utf8' });
      if (r.status !== 0) die(`diff-risk failed: ${r.stderr.trim()}`);
      c = gateCheck(t.id);
    }
    if (c.missing.length) {
      console.log(`${t.id} needs these gates before done (diff: .sweet/state/diffs/${t.id}.diff):`);
      for (const g of c.risk.gates) if (c.missing.includes(g.gate)) console.log(`- ${g.gate}${c.last[g.gate] ? ` (last verdict: ${c.last[g.gate]})` : ''}: ${g.why}`);
      console.log(`Run each review, then: plan.js gate ${t.id} <gate> <pass|fail|warn> [categories], then plan.js finish ${t.id} again.`);
      process.exit(2);
    }
    markDone(t.id, null);
    break;
  }
  case 'audit': {
    const gitLog = (id) => { const r = spawnSync('git', ['log', '--oneline', '-F', `--grep=${id}`, '-n', '1'], { cwd: root, encoding: 'utf8' }); return r.status === 0 && r.stdout.trim(); };
    const rows = [];
    for (const t of items.filter((x) => isTask(x) && x.status === 'done')) {
      const miss = [];
      if (!fs.existsSync(path.join(state, 'packs', `${t.id}.md`))) miss.push('pack');
      if (!fs.existsSync(path.join(state, 'diffs', `${t.id}.diff`))) miss.push('diff');
      const g = gateCheck(t.id).missing;
      if (g.length) miss.push('gates: ' + g.join(' '));
      if (!gitLog(t.id)) miss.push('commit citing id');
      if (miss.length) rows.push(`| ${t.id} | ${miss.join('; ')} |`);
    }
    if (!rows.length) { console.log('audit: every done task has its pack, diff, gate verdicts and commit.'); break; }
    console.log(['| task | missing |', '|---|---|', ...rows].join('\n'));
    console.log(`${rows.length} done task(s) incomplete. Packs: plan.js pack <id> --save. Diffs and gates: plan.js finish <id> after the reviews.`);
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
    console.log('commands: validate | status | next [n] | show <id> | start <id> | set <id> <status> | done <id> | checkpoint <id> | trace | graph | calibrate | usage [n]');
}
