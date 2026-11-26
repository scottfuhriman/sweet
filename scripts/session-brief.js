#!/usr/bin/env node
'use strict';
// SessionStart hook: inject a two-line project brief (a few dozen tokens) so every
// session knows the plugin path, phase, automation level and the next ready work.
const path = require('path');
const { findRoot, load, loadPlan, readJson, readStdin } = require('./lib/state');
const { readyItems } = require('./lib/plan-model');

let input = {};
try { input = JSON.parse(readStdin() || '{}'); } catch { /* keep defaults */ }
const pluginRoot = path.resolve(__dirname, '..');
const root = findRoot(input.cwd);

const lines = [`sweet plugin root: ${pluginRoot}`];
if (!root) {
  lines.push('sweet: not set up in this project. /sweet:guide explains the workflow, /sweet:setup starts it.');
} else {
  try {
    const { dir, config } = load(root);
    const plan = loadPlan(dir);
    const active = readJson(path.join(dir, 'state', 'active-task.json'), null);
    const auto = (config.automation && config.automation.level) || 'L1';
    const phase = (config.phase) || 'setup';
    let work = 'no plan yet';
    if (plan && Array.isArray(plan.items)) {
      const tasks = plan.items.filter((t) => t.type !== 'epic' && t.type !== 'feature');
      const done = tasks.filter((t) => t.status === 'done').length;
      const ready = readyItems(plan).slice(0, 3).map((t) => t.id).join(', ') || 'none';
      work = `${done}/${tasks.length} tasks done, ready: ${ready}`;
    }
    const act = active ? ` active: ${active.id} (handoff: .sweet/state/handoff/${active.id}.md)` : '';
    lines.push(`sweet: phase=${phase} automation=${auto} ${work}.${act} /sweet:guide for next steps.`);
  } catch (e) {
    lines.push(`sweet: state error: ${e.message}. Run /sweet:status to diagnose.`);
  }
}
process.stdout.write(JSON.stringify({
  hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: lines.join('\n') },
}));
