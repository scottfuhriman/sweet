#!/usr/bin/env node
'use strict';
// Run a test, lint or build command and print a compact summary instead of the full log.
// Usage: node run-check.js [--lines N] [--log FILE] -- <command ...>
// Prints: exit code, duration, failure lines with a little context (capped), and the last lines.
// The full log is saved (default .sweet/state/last-check.log) so it can be read in part if needed.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { findRoot } = require('./lib/state');

const args = process.argv.slice(2);
const sep = args.indexOf('--');
const opts = sep >= 0 ? args.slice(0, sep) : [];
const cmd = sep >= 0 ? args.slice(sep + 1).join(' ') : args.join(' ');
if (!cmd) { console.error('usage: run-check.js [--lines N] [--log FILE] -- <command>'); process.exit(2); }
const opt = (k, d) => { const i = opts.indexOf(k); return i >= 0 ? opts[i + 1] : d; };
const tailN = Number(opt('--lines', 20));
const root = findRoot() || process.cwd();
const logFile = path.resolve(root, opt('--log', fs.existsSync(path.join(root, '.sweet')) ? path.join(require('./lib/state').stateDir(root), 'last-check.log') : 'last-check.log'));

const t0 = Date.now();
const r = spawnSync(cmd, { shell: true, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const secs = ((Date.now() - t0) / 1000).toFixed(1);
const raw = (r.stdout || '') + (r.stderr ? '\n' + r.stderr : '');
// strip ANSI colors so they cost no tokens
const lines = raw.replace(/\x1b\[[0-9;]*[A-Za-z]/g, '').replace(/\r/g, '').split('\n');
fs.mkdirSync(path.dirname(logFile), { recursive: true });
fs.writeFileSync(logFile, lines.join('\n'));

const code = r.status == null ? 1 : r.status;
const FAIL = /\b(fail(ed|ure|ing)?|error|exception|traceback|panic|assert(ion)?|expected|✖|✗|not ok)\b/i;
const NOISE = /\b(0 (failed|errors?)|no errors|error_count: 0|failures: 0)\b/i;
const hits = [];
const seen = new Set();
for (let i = 0; i < lines.length && hits.length < 60; i++) {
  if (!FAIL.test(lines[i]) || NOISE.test(lines[i])) continue;
  for (let k = Math.max(0, i - 1); k <= Math.min(lines.length - 1, i + 2); k++) {
    if (seen.has(k) || !lines[k].trim()) continue;
    seen.add(k);
    hits.push(lines[k].length > 300 ? lines[k].slice(0, 300) + '...' : lines[k]);
  }
}
const tail = lines.filter((l) => l.trim()).slice(-tailN);
console.log(`$ ${cmd}\nexit ${code} in ${secs}s, ${lines.length} lines (full log: ${path.relative(root, logFile)})`);
if (code !== 0 && hits.length) console.log('--- failures ---\n' + hits.join('\n'));
console.log('--- last lines ---\n' + tail.join('\n'));
process.exit(code);
