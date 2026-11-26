#!/usr/bin/env node
'use strict';
// Best-effort license and dependency budget check against .sweet/config.yaml.
// npm-style node_modules are scanned directly; other ecosystems feed it through --stdin
// using whatever tool the developer has (see references/gates.md).
// Usage:
//   node licenses.js            scan node_modules (npm, pnpm hoisted, yarn classic)
//   node licenses.js --stdin    read "name<TAB>license" lines from any ecosystem tool output
// Exit code 1 when a denied license is found, or an unknown one when licenses.unknown is "deny".
const fs = require('fs');
const path = require('path');
const { findRoot, load, readStdin } = require('./lib/state');

const root = findRoot() || process.cwd();
const { config } = fs.existsSync(path.join(root, '.sweet')) ? load(root) : { config: {} };
const pol = config.licenses || {};
const allow = new Set(pol.allow || ['MIT', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', 'ISC']);
const deny = (pol.deny || ['AGPL-3.0', 'GPL-3.0', 'SSPL-1.0']).map((s) => s.toUpperCase());
const unknownMode = pol.unknown || 'review';

function pkgs() {
  if (process.argv.includes('--stdin')) {
    return readStdin().split(/\r?\n/).filter(Boolean).map((l) => {
      const [name, license] = l.split('\t');
      return { name: name.trim(), license: (license || '').trim() };
    });
  }
  const out = [];
  const nm = path.join(root, 'node_modules');
  if (!fs.existsSync(nm)) return out;
  const visit = (d) => {
    for (const n of fs.readdirSync(d)) {
      if (n.startsWith('.')) continue;
      const p = path.join(d, n);
      if (n.startsWith('@')) { visit(p); continue; }
      try {
        const j = JSON.parse(fs.readFileSync(path.join(p, 'package.json'), 'utf8'));
        const lic = typeof j.license === 'string' ? j.license : (j.license && j.license.type) || '';
        out.push({ name: j.name || n, license: lic });
      } catch { /* not a package */ }
    }
  };
  visit(nm);
  return out;
}

// SPDX expression check: OR passes if any side passes, AND needs every side.
function verdict(expr) {
  if (!expr) return 'unknown';
  const e = expr.replace(/[()]/g, ' ').trim();
  if (/\sOR\s/i.test(e)) {
    const v = e.split(/\s+OR\s+/i).map(verdict);
    return v.includes('allow') ? 'allow' : v.includes('unknown') ? 'unknown' : 'deny';
  }
  if (/\sAND\s/i.test(e)) {
    const v = e.split(/\s+AND\s+/i).map(verdict);
    return v.includes('deny') ? 'deny' : v.includes('unknown') ? 'unknown' : 'allow';
  }
  if (deny.some((d) => e.toUpperCase().startsWith(d))) return 'deny';
  return allow.has(e) ? 'allow' : 'unknown';
}

const list = pkgs();
let bad = 0;
for (const p of list) {
  const v = verdict(p.license);
  if (v === 'deny') { bad++; console.log(`DENY     ${p.name} (${p.license})`); }
  else if (v === 'unknown') {
    if (unknownMode === 'deny') bad++;
    console.log(`REVIEW   ${p.name} (${p.license || 'no license field'})`);
  }
}
let direct = 0;
try {
  const pj = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  direct = Object.keys(pj.dependencies || {}).length;
} catch { /* not an npm project */ }
const max = config.dependencies && config.dependencies.max_direct;
if (max && direct > max) { bad++; console.log(`BUDGET   ${direct} direct dependencies exceeds max_direct ${max}`); }
console.log(`checked ${list.length} packages, ${direct} direct, ${bad} blocking`);
process.exit(bad ? 1 : 0);
