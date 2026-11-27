'use strict';
// The developer's own documents (PRD, architecture, design, UI/UX, specs) stay the source of truth.
// .sweet/sources.yaml lists each one with a content hash so sweet can tell when a document changed
// and which requirements and tasks point into it.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { readYaml } = require('./state');

const TEXT = /\.(md|markdown|txt|ya?ml|json|html?|csv|feature|rst|adoc)$/i;
const READABLE = /\.(md|markdown|txt|ya?ml|json|html?|csv|feature|rst|adoc|pdf|png|jpe?g|gif|webp|svg)$/i;
const EXPORT = /\.(docx?|odt|rtf|pptx?|xlsx?|pages|key)$/i;

function hashFile(file) {
  const buf = fs.readFileSync(file);
  const data = TEXT.test(file) ? buf.toString('utf8').replace(/\r\n/g, '\n') : buf;
  return crypto.createHash('sha256').update(data).digest('hex').slice(0, 16);
}

// A first guess from the file name and its headings; the import skill confirms it with the user.
function guessType(file, text) {
  const s = (path.basename(file) + ' ' + (text || '').slice(0, 4000)).toLowerCase();
  const rules = [
    ['api', /openapi|swagger|graphql schema|\bapi\b.*(spec|reference)|endpoints?/],
    ['prd', /\bprd\b|product requirements|requirements|user stor|acceptance criteria|\bmvp\b/],
    ['architecture', /architecture|system design|components?|deployment|infrastructure|\badr\b/],
    ['ui-ux', /\bui\b|\bux\b|wireframe|mockup|screens?|user flow|design system|figma|style guide/],
    ['data', /data model|schema|entities|erd|database/],
    ['security', /threat model|security|privacy|compliance/],
    ['test', /test plan|test strategy|qa\b/],
  ];
  for (const [type, re] of rules) if (re.test(s)) return type;
  return /\.(png|jpe?g|gif|webp|svg)$/i.test(file) ? 'ui-ux' : 'other';
}

function load(dir) {
  const y = readYaml(path.join(dir, 'sources.yaml'), null);
  return (y && Array.isArray(y.sources)) ? y.sources : [];
}

function save(dir, list) {
  const q = (v) => JSON.stringify(String(v));
  const out = ['# Developer documents sweet builds from. They stay the source of truth; hashes show when one changed.', 'version: 1', 'sources:'];
  for (const s of list) {
    out.push(`  - path: ${q(s.path)}`, `    type: ${s.type}`, `    hash: ${s.hash}`, `    added: ${q(s.added)}`);
    if (s.covers && s.covers.length) out.push(`    covers: [${s.covers.join(', ')}]`);
  }
  fs.writeFileSync(path.join(dir, 'sources.yaml'), out.join('\n') + '\n');
}

// Where each source is referenced: prd.md "source:" links and task context.read entries.
function references(dir, items, rel) {
  const hits = [];
  const norm = (p) => p.split('#')[0].replace(/\\/g, '/').replace(/^\.\//, '');
  try {
    for (const line of fs.readFileSync(path.join(dir, 'prd.md'), 'utf8').split(/\r?\n/)) {
      const id = (line.match(/\*\*((?:R|NFR)-[\w-]+)\*\*/) || [])[1];
      for (const m of line.matchAll(/source:\s*([^\s)]+)/g)) if (norm(m[1]) === rel && id) hits.push(id);
    }
  } catch { /* no prd yet */ }
  for (const t of items || []) for (const r of (t.context && t.context.read) || []) if (norm(String(r)) === rel) { hits.push(String(t.id)); break; }
  return [...new Set(hits)];
}

// Sources that changed or disappeared since they were imported, with what points into them.
function check(root, dir, items) {
  const out = [];
  for (const s of load(dir)) {
    const file = path.resolve(root, s.path);
    if (!fs.existsSync(file)) { out.push({ path: s.path, problem: 'missing', refs: references(dir, items, s.path) }); continue; }
    if (hashFile(file) !== s.hash) out.push({ path: s.path, problem: 'changed', refs: references(dir, items, s.path) });
  }
  return out;
}

module.exports = { TEXT, READABLE, EXPORT, hashFile, guessType, load, save, references, check };
