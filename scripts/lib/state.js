'use strict';
// Shared helpers for locating and reading .sweet/ state.
const fs = require('fs');
const path = require('path');
const { parse } = require('./yaml');

const DEFAULT_BUDGET = {
  ceiling_tokens: 150000,
  warn_at: 0.7,
  checkpoint_at: 0.85,
  task_max_ratio: 0.8,
  measure: 'uncached',
  enforce: true,
};

// Walk up from start until a folder containing .sweet/ is found.
function findRoot(start) {
  let dir = path.resolve(start || process.cwd());
  for (;;) {
    if (fs.existsSync(path.join(dir, '.sweet'))) return dir;
    const up = path.dirname(dir);
    if (up === dir) return null;
    dir = up;
  }
}

function readYaml(file, fallback) {
  try { return parse(fs.readFileSync(file, 'utf8')); } catch (e) {
    if (e.code === 'ENOENT') return fallback;
    throw new Error(`${file}: ${e.message}`);
  }
}

function load(root) {
  const dir = path.join(root, '.sweet');
  const config = readYaml(path.join(dir, 'config.yaml'), {}) || {};
  config.budget = Object.assign({}, DEFAULT_BUDGET, config.budget || {});
  return { dir, config };
}

function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
}

function writeJson(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
}

function readStdin() {
  try { return fs.readFileSync(0, 'utf8'); } catch { return ''; }
}

// Plan = .sweet/plan.yaml plus .sweet/plan/*.yaml (team mode: one file per epic, fewer merge conflicts).
// Each item remembers its file so status edits go to the right place.
function loadPlan(dir) {
  const files = [path.join(dir, 'plan.yaml')];
  try {
    for (const f of fs.readdirSync(path.join(dir, 'plan')).sort()) if (f.endsWith('.yaml')) files.push(path.join(dir, 'plan', f));
  } catch { /* no plan/ folder */ }
  let found = false;
  const items = [];
  for (const f of files) {
    const p = readYaml(f, null);
    if (!p) continue;
    found = true;
    for (const t of p.items || []) { Object.defineProperty(t, '__file', { value: f }); items.push(t); }
  }
  return found ? { items } : null;
}

module.exports = { findRoot, load, loadPlan, readYaml, readJson, writeJson, readStdin, DEFAULT_BUDGET };
