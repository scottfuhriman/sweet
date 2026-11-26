#!/usr/bin/env node
'use strict';
// Compute a change's diff once, save it for the reviewers, and decide which review gates it needs.
// Usage: node diff-risk.js <id> [git range | --staged]    (default range: base_branch...HEAD plus uncommitted work)
// Output (JSON): files, lines changed, the saved diff path, and gates: which reviews to run and why.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { findRoot, load } = require('./lib/state');

const [id = 'adhoc', range] = process.argv.slice(2);
const root = findRoot() || process.cwd();
const { dir, config } = fs.existsSync(path.join(root, '.sweet')) ? load(root) : { dir: path.join(root, '.sweet'), config: {} };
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

const diffFile = path.join(dir, 'state', 'diffs', `${id}.diff`);
fs.mkdirSync(path.dirname(diffFile), { recursive: true });
fs.writeFileSync(diffFile, diff);
const skipped = configured.filter((g) => ['spec-review', 'code-review', 'security-review', 'license', 'deps'].includes(g) && !gates.some((x) => x.gate === g || (x.gate === 'spec-code-review' && /^(spec|code)-review$/.test(g))));
console.log(JSON.stringify({ id, files, added, removed, diff: path.relative(root, diffFile).replace(/\\/g, '/'), gates, skipped }, null, 1));
