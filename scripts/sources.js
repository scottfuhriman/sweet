#!/usr/bin/env node
'use strict';
// Manage the developer's own documents that sweet builds from (see /sweet:import).
// Usage: node sources.js <command> [args]
//   scan <path ...>             list documents found: type guess, size, headings count, and which need an export first
//   outline <file>              headings with their anchors, for mapping sections to requirements
//   add <file> [type] [--covers a,b]   record (or refresh) a source with its current hash
//   check                       sources that changed or went missing since import, and the requirements and tasks that point into them
//   accept <file>               mark a changed source as reviewed (store its new hash) after /sweet:import --update
//   list                        recorded sources
const fs = require('fs');
const path = require('path');
const { findRoot, load: loadState, loadPlan } = require('./lib/state');
const src = require('./lib/sources');
const { headings, slug } = require('./lib/sections');

const [cmd, ...args] = process.argv.slice(2);
const root = findRoot();
if (!root) { console.error('sources: no .sweet/ folder found. Run /sweet:setup first.'); process.exit(1); }
const { dir } = loadState(root);
const rel = (f) => path.relative(root, path.resolve(f)).split(path.sep).join('/');
const die = (m) => { console.error('sources: ' + m); process.exit(1); };
const SKIP = /(^|\/)(\.git|\.sweet|node_modules|bin|obj|dist|build|target|\.venv|vendor)(\/|$)/;

function walk(p, out) {
  let st;
  try { st = fs.statSync(p); } catch { return; }
  if (st.isDirectory()) { for (const f of fs.readdirSync(p)) if (!SKIP.test(rel(path.join(p, f)))) walk(path.join(p, f), out); }
  else if (src.READABLE.test(p) || src.EXPORT.test(p)) out.push(p);
}

switch (cmd) {
  case 'scan': {
    const files = [];
    for (const a of args.length ? args : ['.']) walk(path.resolve(a), files);
    const known = new Set(src.load(dir).map((s) => s.path));
    console.log('| file | type guess | size | headings | note |\n|---|---|---|---|---|');
    for (const f of files) {
      const r = rel(f);
      const kb = Math.max(1, Math.round(fs.statSync(f).size / 1024));
      if (src.EXPORT.test(f)) { console.log(`| ${r} | ? | ${kb} KB | | export to Markdown or PDF first |`); continue; }
      const text = src.TEXT.test(f) ? fs.readFileSync(f, 'utf8') : '';
      const h = text ? headings(text).length : '';
      console.log(`| ${r} | ${src.guessType(f, text)} | ${kb} KB | ${h} | ${known.has(r) ? 'already recorded' : ''} |`);
    }
    console.log(`${files.length} documents. Record each with: sources.js add <file> <type> --covers <areas>`);
    break;
  }
  case 'outline': {
    const f = args[0];
    if (!f) die('usage: outline <file>');
    let text;
    try { text = fs.readFileSync(f, 'utf8'); } catch { die(`cannot read ${f}`); }
    for (const l of headings(text)) {
      const m = l.match(/^(#+)\s+(.*?)\s*#*\s*$/);
      console.log(`${'  '.repeat(m[1].length - 1)}${m[2]}  -> ${rel(f)}#${slug(m[2])}`);
    }
    break;
  }
  case 'add':
  case 'accept': {
    const f = args[0];
    if (!f || !fs.existsSync(f)) die(`usage: ${cmd} <file>${cmd === 'add' ? ' [type] [--covers a,b]' : ''}`);
    if (src.EXPORT.test(f)) die(`${f}: export it to Markdown or PDF first, then add the export`);
    const list = src.load(dir);
    const r = rel(f);
    let s = list.find((x) => x.path === r);
    if (cmd === 'accept' && !s) die(`${r} is not a recorded source`);
    if (!s) { s = { path: r }; list.push(s); }
    const ci = args.indexOf('--covers');
    if (cmd === 'add') {
      const type = args[1] && !args[1].startsWith('--') ? args[1] : null;
      const text = src.TEXT.test(f) ? fs.readFileSync(f, 'utf8') : '';
      s.type = type || s.type || src.guessType(f, text);
      if (ci > 0) s.covers = String(args[ci + 1] || '').split(',').map((x) => x.trim()).filter(Boolean);
    }
    s.hash = src.hashFile(f);
    s.added = new Date().toISOString();
    src.save(dir, list);
    console.log(`${cmd === 'add' ? 'recorded' : 'accepted'} ${r} (${s.type})`);
    break;
  }
  case 'check': {
    const plan = loadPlan(dir);
    const issues = src.check(root, dir, plan ? plan.items : []);
    if (!issues.length) { console.log(`sources: ${src.load(dir).length} recorded, none changed since import`); break; }
    for (const i of issues) console.log(`${i.problem}: ${i.path}${i.refs.length ? `  (used by ${i.refs.join(', ')})` : ''}`);
    console.log('Run /sweet:import --update to review the changes. This is a warning; planning and building are not blocked.');
    break;
  }
  case 'list': {
    for (const s of src.load(dir)) console.log(`${s.path}\t${s.type}\t${(s.covers || []).join(',')}`);
    break;
  }
  default:
    console.log('commands: scan [path ...] | outline <file> | add <file> [type] [--covers a,b] | check | accept <file> | list');
}
