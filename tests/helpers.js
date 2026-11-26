'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const PLUGIN = path.resolve(__dirname, '..');

// Make a throwaway project with a .sweet folder. files: { 'relative/path': 'content' }
function project(files = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sweet-test-'));
  fs.mkdirSync(path.join(dir, '.sweet'));
  for (const [rel, body] of Object.entries(files)) {
    const p = path.join(dir, '.sweet', rel);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, body);
  }
  return dir;
}

function run(cmd, args, { cwd, input } = {}) {
  const r = spawnSync(cmd, args, { cwd, input, encoding: 'utf8' });
  return { code: r.status, out: r.stdout || '', err: r.stderr || '', missing: r.error && r.error.code === 'ENOENT' };
}

const node = (script, args, opts) => run(process.execPath, [path.join(PLUGIN, 'scripts', script), ...args], opts);

function has(cmd) {
  const r = spawnSync(cmd, process.platform === 'win32' && cmd !== 'sh' ? ['-NoProfile', '-Command', 'exit 0'] : ['-c', 'exit 0']);
  return !r.error;
}

// One assistant turn as Claude Code writes it to the transcript.
const turn = (id, input, output, cacheRead = 0, extra = {}) => JSON.stringify({
  type: 'assistant', ...extra,
  message: { id, type: 'message', role: 'assistant', usage: { input_tokens: input, cache_read_input_tokens: cacheRead, cache_creation_input_tokens: 0, output_tokens: output } },
});

const PLAN = `version: 1
items:
  - id: E-1
    type: epic
    title: Epic one
    status: todo
  - id: T-1
    type: task
    parent: E-1
    title: First
    priority: must
    status: todo
    reqs: [R-1]
    deps: []
    estimate: {orient: 10000, implement: 20000}
    acceptance:
      - works
  - id: T-2
    type: task
    parent: E-1
    title: "Second: with colon"
    priority: should
    status: todo # inline comment
    reqs: [R-1]
    deps: [T-1]
    estimate: {orient: 10000}
    acceptance: [works]
`;

module.exports = { PLUGIN, project, run, node, has, turn, PLAN };
