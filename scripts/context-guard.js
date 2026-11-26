#!/usr/bin/env node
'use strict';
// Token budget advisor, run as a Claude Code hook. It never blocks or denies anything.
//   post : add one short notice to Claude's context each time a new threshold is crossed
//   stop : append the session's token count to .sweet/metrics/usage.jsonl for estimate calibration
// Measure (budget.measure):
//   uncached (default): running total of input_tokens + output_tokens over the main session,
//                       cached tokens (cache reads and cache writes) excluded
//   context           : size of the context window on the latest turn, cached tokens included
// Subagent (sidechain) entries are ignored. The transcript is read incrementally from the
// last offset, so each call only parses the lines added since the previous call.
// Exits silently when the project has no .sweet/ folder.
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
if (b.enforce === false) process.exit(0);

// state shared with hook.sh and hook.ps1: one line "offset total lastId lastVal window level"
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
const ceiling = Number(b.ceiling_tokens) || 150000;
const tokens = b.measure === 'context' ? s.window : s.total;
const ratio = tokens / ceiling;
const pct = Math.round(ratio * 100);
const active = readJson(path.join(dir, 'state', 'active-task.json'), null);
const taskId = active && active.id;

function save() {
  fs.mkdirSync(path.dirname(stateFile), { recursive: true });
  fs.writeFileSync(stateFile, `${s.offset} ${s.total} ${s.lastId || '-'} ${s.lastVal} ${s.window} ${s.level}\n`);
}

if (mode === 'stop') {
  save();
  if (tokens > 0) {
    const f = path.join(dir, 'metrics', 'usage.jsonl');
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.appendFileSync(f, JSON.stringify({
      ts: new Date().toISOString(), session: input.session_id, task: taskId || null,
      uncached_tokens: s.total, context_tokens: s.window,
    }) + '\n');
  }
  process.exit(0);
}

// levels: 1 warn, 2 checkpoint suggested, 3+ past the ceiling (one more notice per extra 10%)
const level = ratio >= 1 ? 3 + Math.floor((ratio - 1) / 0.1)
  : ratio >= b.checkpoint_at ? 2 : ratio >= b.warn_at ? 1 : 0;
const notify = level > s.level;
s.level = Math.max(s.level, level);
save();
if (!notify) process.exit(0);

const handoff = `.sweet/state/handoff/${taskId || 'session'}.md`;
const tail = 'Tell the user this in one line, then follow their choice. Do not stop work on your own.';
let msg;
if (level === 1) {
  msg = `sweet budget: ${tokens} of ${ceiling} tokens (${pct}%). Prefer targeted reads (grep, line ranges) and keep tool output small.`;
} else if (level === 2) {
  msg = `sweet budget: ${pct}% of the ${ceiling} token ceiling. A good point to checkpoint is coming up: finish the current unit, run tests, ` +
    `write ${handoff}, and offer to continue in a fresh session. ${tail}`;
} else {
  msg = `sweet budget: ${pct}% of the ${ceiling} token ceiling, past the limit. Continuing in this session is allowed, but effectiveness ` +
    `may drop and error rates may rise as context grows. Recommend writing ${handoff} and resuming in a fresh session. ${tail}`;
}
process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext: msg } }));
