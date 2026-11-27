'use strict';
// examples/notes-app is what new users read first, so it must stay valid as the scripts change.
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { PLUGIN, node } = require('./helpers');

const cwd = path.join(PLUGIN, 'examples', 'notes-app');

test('the worked example validates and shows the workflow map', () => {
  assert.match(node('plan.js', ['validate'], { cwd }).out, /^ok: 6 items, 0 warnings/m);
  const s = node('plan.js', ['status'], { cwd }).out;
  assert.match(s, /^workflow: setup ✓ > import ✓ > design ✓ > plan ✓ > \[build \(1\/5 done, 1 waiting on merge, 1 blocked\)\] > ship > learn/);
  assert.match(s, /ready: T-3/);
  assert.doesNotMatch(s, /missing gate verdicts/);
  assert.match(node('sources.js', ['check'], { cwd }).out, /none changed/);
  assert.match(node('plan.js', ['pack', 'T-3'], { cwd }).out, /## docs\/PRD\.md#features[\s\S]*FR-1/);
});

test('plan.js map works before a plan exists', () => {
  const { project } = require('./helpers');
  const p = project({ 'config.yaml': 'phase: discover\n' });
  assert.match(node('plan.js', ['map'], { cwd: p }).out, /^workflow: setup ✓ > \[discover\] > design > plan > build > ship > learn/);
});

test('help has quickstart, terms and troubleshooting for refusals', () => {
  assert.match(node('help.js', ['getting', 'started']).out, /^## quickstart[\s\S]*I have documents/);
  assert.match(node('help.js', ['jargon']).out, /^## terms[\s\S]*stale/);
  assert.match(node('help.js', ['troubleshooting']).out, /next exits 3[\s\S]*plan\.js merged/);
});
