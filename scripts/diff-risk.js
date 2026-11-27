#!/usr/bin/env node
'use strict';
// Compute a change's diff once, save it for the reviewers, and decide which review gates it needs.
// Usage: node diff-risk.js [id] [git range | --staged | --cached]    (default range: base_branch...HEAD plus uncommitted work)
//   id defaults to the active task. Saves state/diffs/<id>.diff and <id>.json in the main checkout.
// Output (JSON): files, lines changed, the saved diff path, and gates: which reviews to run and why.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { findRoot, load, readJson } = require('./lib/state');

const USAGE = 'usage: diff-risk.js [id] [git range | --staged]   (id defaults to the active task)';
const root = findRoot() || process.cwd();
const { config, state } = fs.existsSync(path.join(root, '.sweet')) ? load(root) : { config: {}, state: path.join(root, '.sweet', 'state') };
let args = process.argv.slice(2).map((a) => (a === '--cached' ? '--staged' : a));
if (args.includes('-h') || args.includes('--help')) { console.log(USAGE); process.exit(0); }
const bad = args.find((a) => a.startsWith('-') && a !== '--staged');
if (bad) { console.error(`diff-risk: unknown option ${bad}
${USAGE}`); process.exit(1); }
const looksLikeRange = (a) => a === '--staged' || /\.\.|^[0-9a-f]{7,40}$|^HEAD|^origin\//.test(a);
let id = args[0] && !looksLikeRange(args[0]) ? args.shift() : null;
const range = args[0];
if (args.length > 1) { console.error(`diff-risk: too many arguments
${USAGE}`); process.exit(1); }
if (!id) {
  const a = readJson(path.join(state, 'active-task.json'), null);
  id = a && a.id ? String(a.id) : 'adhoc';
  if (id === 'adhoc') console.error('diff-risk: no task id and no active task; saving as adhoc');
}
if (!/^[A-Za-z0-9][\w.-]*$/.test(id)) { console.error(`diff-risk: "${id}" is not a task id
${USAGE}`); process.exit(1); }
const git = (...a) => {
  const r = spawnSync('git', a, { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return r.status === 0 ? r.stdout : '';
};

let diff;
if (range === '--staged') diff = git('diff', '--staged');
else if (range) diff = git('diff', range);
else {
  const base = (config.git && config.git.base_branch) || 'main';
  const mb = git('merge-base', base, 'HEAD').trim();
  diff = (mb ? git('diff', mb) : git('diff', 'HEAD'));
  // New files the builder has not added yet are part of the change too.
  for (const f of git('ls-files', '--others', '--exclude-standard').split('\n').filter((x) => x && !x.startsWith('.sweet/'))) {
    const r = spawnSync('git', ['diff', '--no-index', '--', process.platform === 'win32' ? 'NUL' : '/dev/null', f], { cwd: root, encoding: 'utf8' });
    diff += (r.stdout || '').replace(/^\+\+\+ b\/.*$/m, `+++ b/${f}`);
  }
}

const files = [...new Set((diff.match(/^\+\+\+ b\/(.+)$/gm) || []).map((l) => l.slice(6)))];
const added = (diff.match(/^\+(?!\+\+)/gm) || []).length;
const removed = (diff.match(/^-(?!--)/gm) || []).length;
const changedText = (diff.match(/^[+-](?![+-]{2}).*$/gm) || []).join('\n');

const MANIFEST = /(^|\/)(package(-lock)?\.json|pnpm-lock\.yaml|yarn\.lock|requirements[^/]*\.txt|pyproject\.toml|poetry\.lock|Pipfile(\.lock)?|go\.(mod|sum)|Cargo\.(toml|lock)|[^/]+\.csproj|packages\.config|Gemfile(\.lock)?|composer\.(json|lock)|pom\.xml|build\.gradle(\.kts)?)$/i;
const SEC_PATH = /(auth|login|session|token|secret|crypt|password|permission|acl|policy|security|middleware|upload|webhook|api|route|controller|handler|server|config|\.env|docker|\.github\/workflows|\.gitlab-ci)/i;
const SEC_TEXT = /\b(password|passwd|secret|token|api[_-]?key|private[_-]?key|jwt|oauth|cookie|session|csrf|cors|crypto|hash|encrypt|decrypt|sign|verify|exec|spawn|child_process|subprocess|system\(|eval\(|deserializ|pickle|yaml\.load|innerHTML|dangerouslySetInnerHTML|sql|query\(|raw\(|fetch\(|axios|http\.|request\(|redirect|upload|chmod|sudo|setuid|unsafe)\b/i;

const reasons = [];
const manifests = files.filter((f) => MANIFEST.test(f));
if (manifests.length) reasons.push(`dependency manifest changed: ${manifests.join(', ')}`);
const secFiles = files.filter((f) => SEC_PATH.test(f));
if (secFiles.length) reasons.push(`security-sensitive paths: ${secFiles.slice(0, 5).join(', ')}`);
const m = changedText.match(SEC_TEXT);
if (m) reasons.push(`security-sensitive code: "${m[0]}"`);

const small = Number((config.quality && config.quality.combined_review_max_lines) || 40);
const lines = added + removed;
const configured = (config.quality && config.quality.gates) || ['spec-review', 'code-review', 'security-review', 'license', 'deps'];
const gates = [];
if (lines <= small && configured.includes('spec-review') && configured.includes('code-review')) gates.push({ gate: 'spec-code-review', why: `${lines} changed lines, one combined reviewer` });
else {
  if (configured.includes('spec-review')) gates.push({ gate: 'spec-review', why: 'always' });
  if (configured.includes('code-review')) gates.push({ gate: 'code-review', why: 'always' });
}
if (configured.includes('security-review') && (reasons.length || config.quality?.security_review === 'always')) gates.push({ gate: 'security-review', why: reasons.join('; ') });
if (manifests.length && configured.includes('license')) gates.push({ gate: 'license', why: 'manifest changed' });
if (manifests.length && configured.includes('deps')) gates.push({ gate: 'deps', why: 'manifest changed' });

const diffFile = path.join(state, 'diffs', `${id}.diff`);
fs.mkdirSync(path.dirname(diffFile), { recursive: true });
// On trunk the change disappears from the diff once committed; keep the reviewed diff instead of an empty one.
const saved = path.join(state, 'diffs', `${id}.json`);
if (!diff.trim() && fs.existsSync(diffFile) && fs.statSync(diffFile).size > 0 && fs.existsSync(saved)) {
  process.stdout.write(fs.readFileSync(saved, 'utf8') + '\n');
  process.exit(0);
}
fs.writeFileSync(diffFile, diff);
const skipped = configured.filter((g) => ['spec-review', 'code-review', 'security-review', 'license', 'deps'].includes(g) && !gates.some((x) => x.gate === g || (x.gate === 'spec-code-review' && /^(spec|code)-review$/.test(g))));
const result = { id, head: git('rev-parse', 'HEAD').trim() || null, files, added, removed, diff: diffFile.split(path.sep).join('/'), gates, skipped };
fs.writeFileSync(path.join(state, 'diffs', `${id}.json`), JSON.stringify(result));
console.log(JSON.stringify(result, null, 1));
