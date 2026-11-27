'use strict';
// The developer's own documents as sources: scan, record, outline, change detection and requirement links.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { project, node, PLAN } = require('./helpers');

const PRD = '# Product requirements\n\n## Login\nUsers sign in with email.\n\n## Password reset\nA reset link arrives by email within a minute.\n';

function docs(extra = {}) {
  const cwd = project(Object.assign({ 'plan.yaml': PLAN }, extra));
  fs.mkdirSync(path.join(cwd, 'docs'));
  fs.writeFileSync(path.join(cwd, 'docs', 'PRD.md'), PRD);
  fs.writeFileSync(path.join(cwd, 'docs', 'Architecture.md'), '# System architecture\n\n## Components\nOne service.\n');
  fs.writeFileSync(path.join(cwd, 'docs', 'Spec.docx'), 'binary');
  return { cwd, src: (...a) => node('sources.js', a, { cwd }), plan: (...a) => node('plan.js', a, { cwd }) };
}

test('scan guesses types and flags files that need an export', () => {
  const { src } = docs();
  const out = src('scan', 'docs').out;
  assert.match(out, /docs\/PRD\.md \| prd \|/);
  assert.match(out, /docs\/Architecture\.md \| architecture \|/);
  assert.match(out, /docs\/Spec\.docx \| \? \| .* export to Markdown or PDF first/);
});

test('outline gives anchors that plan.js section can read', () => {
  const { src, plan } = docs();
  const out = src('outline', 'docs/PRD.md').out;
  assert.match(out, /Password reset {2}-> docs\/PRD\.md#password-reset/);
  assert.match(plan('section', 'docs/PRD.md', 'password-reset').out, /within a minute/);
});

test('add records a source; a later edit shows as changed with the requirements and tasks that use it; accept clears it', () => {
  const plan2 = PLAN.replace('acceptance:', 'context:\n      read: [docs/PRD.md#password-reset]\n    acceptance:');
  const { cwd, src, plan } = docs({ 'plan.yaml': plan2, 'prd.md': '- **R-1** (must) Reset by email. (source: docs/PRD.md#password-reset)\n' });
  assert.match(src('add', 'docs/PRD.md', 'prd', '--covers', 'scope,features').out, /recorded docs\/PRD\.md \(prd\)/);
  assert.strictEqual(src('add', 'docs/Spec.docx').code, 1, 'export first');
  assert.match(fs.readFileSync(path.join(cwd, '.sweet/sources.yaml'), 'utf8'), /covers: \[scope, features\]/);
  assert.match(src('check').out, /none changed/);

  fs.appendFileSync(path.join(cwd, 'docs', 'PRD.md'), '\n## Profile\nNew section.\n');
  const chk = src('check').out;
  assert.match(chk, /changed: docs\/PRD\.md {2}\(used by R-1, T-1\)/);
  assert.match(chk, /not blocked/);
  assert.match(plan('status').out, /sources: 1 developer document\(s\) changed since import/);
  const v = plan('validate');
  assert.match(v.out, /warn {2}source changed: docs\/PRD\.md/);

  src('accept', 'docs/PRD.md');
  assert.match(src('check').out, /none changed/);
});

test('validate warns when a requirement links a missing source section', () => {
  const { plan } = docs({ 'prd.md': '- **R-1** (must) Reset. (source: docs/PRD.md#no-such-heading)\n- **R-2** (must) X. (source: docs/Gone.md#a)\n' });
  const out = plan('validate').out;
  assert.match(out, /R-1: source docs\/PRD\.md#no-such-heading: no heading matching/);
  assert.match(out, /R-2: source docs\/Gone\.md#a does not exist/);
});

test('CRLF and LF copies of a document hash the same', () => {
  const { cwd, src } = docs();
  src('add', 'docs/PRD.md');
  fs.writeFileSync(path.join(cwd, 'docs', 'PRD.md'), PRD.replace(/\n/g, '\r\n'));
  assert.match(src('check').out, /none changed/);
});
