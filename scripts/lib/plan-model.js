'use strict';
// Plan model rules shared by plan.js and the hooks.
const STATUSES = ['todo', 'doing', 'review', 'done', 'blocked', 'dropped'];
const CONTAINERS = ['epic', 'feature', 'milestone'];
const PRIORITY = { must: 0, should: 1, could: 2, wont: 3 };

const isTask = (t) => !CONTAINERS.includes(t.type);
const estimateTotal = (t) => {
  const e = t.estimate;
  if (typeof e === 'number') return e;
  if (!e || typeof e !== 'object') return 0;
  return Object.values(e).reduce((s, v) => s + (Number(v) || 0), 0);
};

function readyItems(plan) {
  const items = plan.items || [];
  const byId = new Map(items.map((t) => [t.id, t]));
  return items
    .filter((t) => isTask(t) && t.status === 'todo')
    .filter((t) => (t.deps || []).every((d) => byId.get(d) && ['done', 'dropped'].includes(byId.get(d).status)))
    .sort((a, b) => (PRIORITY[a.priority] ?? 1) - (PRIORITY[b.priority] ?? 1) || String(a.id).localeCompare(String(b.id), undefined, { numeric: true }));
}

module.exports = { STATUSES, CONTAINERS, PRIORITY, isTask, estimateTotal, readyItems };
