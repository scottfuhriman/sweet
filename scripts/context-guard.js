#!/usr/bin/env node
'use strict';
// Token budget advisor, run as a Claude Code hook. It never blocks or denies anything.
//   post : add one short notice to Claude's context each time a new threshold is crossed
//   stop : write the session's totals to .sweet/metrics/sessions/<session>.json
// Two numbers are tracked from the main-session transcript (subagent entries are ignored):
//   window : context size on the latest turn (input + output + cache reads + cache writes).
//            Drives the quality notices, so they rearm after a compaction shrinks the context.
//   total  : running sum of uncached input + output tokens. Session spend; never resets.
// The transcript is read incrementally from the last offset. State is shared with hook.sh and hook.ps1.
const fs = require('fs');
const path = require('path');
const { findRoot, load, readJson, readStdin } = require('./lib/state');

const mode = process.argv[2] || 'post';
let input = {};
try { input = JSON.parse(readStdin() || '{}'); } catch { process.exit(0); }

const root = findRoot(input.cwd);
if (!root) process.exit(0);
const { dir, config } = load(root);
const b = config.budget;

// Commit or PR for the active task with no gate verdict recorded: remind once per call, at the moment of the slip.
let nudge = '';
if (mode === 'post') {
  const cmd = String((input.tool_input && input.tool_input.command) || '');
  const act = readJson(path.join(dir, 'state', 'active-task.json'), null);
  if (act && act.id && /git commit|gh pr create|glab mr create/.test(cmd)) {
    let g = '';
    try { g = fs.readFileSync(path.join(dir, 'state', 'gates.jsonl'), 'utf8'); } catch { /* none */ }
    if (!g.includes(`"id":"${act.id}"`)) nudge = `sweet: ${act.id} was committed with no review gate recorded. Run plan.js finish ${act.id} to see which reviews it needs, record each with plan.js gate, and do not mark it done until finish passes. `;
  }
}
const emit = (msg) => { process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext: nudge + msg } })); process.exit(0); };
if (b.enforce === false) { if (nudge) emit(''); process.exit(0); }

// state line: "offset total lastId lastVal window level"
const key = input.session_id || 'default';
const stateFile = path.join(dir, 'state', 'guard', `${key}.env`);
const s = { offset: 0, total: 0, lastId: null, lastVal: 0, window: 0, level: 0 };
try {
  const p = fs.readFileSync(stateFile, 'utf8').trim().split(' ');
  if (p.length >= 6) Object.assign(s, { offset: +p[0], total: +p[1], lastId: p[2] === '-' ? null : p[2], lastVal: +p[3], window: +p[4], level: +p[5] });
} catch { /* first call this session */ }

function scan(file) {
  if (!file || !fs.existsSync(file)) return;
  const size = fs.statSync(file).size;
  if (size < s.offset) Object.assign(s, { offset: 0, total: 0, lastId: null, lastVal: 0 });
  if (size === s.offset) return;
  const fd = fs.openSync(file, 'r');
  const buf = Buffer.alloc(size - s.offset);
  fs.readSync(fd, buf, 0, buf.length, s.offset);
  fs.closeSync(fd);
  const end = buf.lastIndexOf(0x0a);
  if (end < 0) return;
  s.offset += end + 1;
  for (const row of buf.subarray(0, end).toString('utf8').split('\n')) {
    if (!row.includes('"usage"')) continue;
    let e;
    try { e = JSON.parse(row); } catch { continue; }
    if (e.isSidechain) continue;
    const u = e.message && e.message.usage;
    if (!u) continue;
    const v = (u.input_tokens || 0) + (u.output_tokens || 0);
    const id = e.message.id || null;
    // one API response can be written as several transcript entries with the same id
    if (id && id === s.lastId) s.total += v - s.lastVal; else s.total += v;
    s.lastId = id;
    s.lastVal = v;
    s.window = v + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0);
  }
}

scan(input.transcript_path);
const ceiling = Number(b.ceiling_tokens) || 250000;
const ratio = s.window / ceiling;
const pct = Math.round(ratio * 100);
const active = readJson(path.join(dir, 'state', 'active-task.json'), null);
const taskId = active && active.id;

function save() {
  fs.mkdirSync(path.dirname(stateFile), { recursive: true });
  fs.writeFileSync(stateFile, `${s.offset} ${s.total} ${s.lastId || '-'} ${s.lastVal} ${s.window} ${s.level}\n`);
}

if (mode === 'stop') {
  save();
  if (s.total > 0) {
    const f = path.join(dir, 'metrics', 'sessions', `${key}.json`);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    let first = null;
    try { first = JSON.parse(fs.readFileSync(f, 'utf8')).started; } catch { /* new session */ }
    const now = new Date().toISOString();
    fs.writeFileSync(f, JSON.stringify({
      session: key, started: first || now, ts: now, task: taskId || null, uncached_tokens: s.total, context_tokens: s.window,
    }) + '\n');
  }
  process.exit(0);
}

// levels: 1 warn, 2 checkpoint suggested, 3+ past the ceiling (one more notice per extra 10%)
const level = ratio >= 1 ? 3 + Math.floor((ratio - 1) / 0.1)
  : ratio >= b.checkpoint_at ? 2 : ratio >= b.warn_at ? 1 : 0;
const notify = level > s.level;
s.level = level; // may drop after a compaction, so the notices rearm
save();
if (!notify) { if (nudge) emit(''); process.exit(0); }

const handoff = `.sweet/state/handoff/${taskId || 'session'}.md`;
const spent = `Session total so far: ${s.total} uncached tokens.`;
const tail = 'Tell the user this in one line, then follow their choice. Do not stop work on your own.';
let msg;
if (level === 1) {
  msg = `sweet budget: context ${s.window} of ${ceiling} tokens (${pct}%). ${spent} Prefer targeted reads (grep, line ranges, plan.js section) and keep tool output small.`;
} else if (level === 2) {
  msg = `sweet budget: context at ${pct}% of the ${ceiling} token ceiling. ${spent} A good point to checkpoint is coming up: finish the current unit, run tests, ` +
    `write ${handoff}, and offer to continue in a fresh session. ${tail}`;
} else {
  msg = `sweet budget: context at ${pct}% of the ${ceiling} token ceiling, past the limit. ${spent} Continuing in this session is allowed, but effectiveness ` +
    `may drop and error rates may rise as context grows. Recommend writing ${handoff} and resuming in a fresh session. ${tail}`;
}
emit(msg);
