import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createDesk, createOllama } from '../lib/desk.mjs';
import { createMekoMemory } from '../lib/meko.mjs';
import { tickets } from '../lib/tickets.mjs';

const memory = createMekoMemory();
const service = await memory.ready();
const mode = service.mode === 'local' ? 'meko-local' : 'meko';
const prefix = `verify-${randomUUID().slice(0, 8)}`;
const doc = await memory.ingestKnowledge(fileURLToPath(new URL('../knowledge/support-playbook.md', import.meta.url)));
const modelName = process.env.OLLAMA_MODEL;
const desk = createDesk({
  memory, mode, namespace: prefix,
  model: modelName ? createOllama({ model: modelName, url: process.env.OLLAMA_URL }) : null,
});
const first = tickets.find((ticket) => ticket.demoOrder === 1);
const second = tickets.find((ticket) => ticket.demoOrder === 2);
const different = tickets.find((ticket) => ticket.product === first.product && ticket.kind === 'first' && ticket.id !== first.id);
const ambiguous = tickets.find((ticket) => ticket.kind === 'ambiguous');

const origin = await desk.resolve(first.id, first.agent);
assert.equal(origin.outcome, 'review');
assert.ok(origin.traceId);
const saved = await desk.approve(origin.id);
let reused;
for (let attempt = 0; attempt < 5; attempt++) {
  reused = await desk.resolve(second.id, second.agent);
  if (reused.outcome === 'reuse') break;
  await new Promise((resolve) => setTimeout(resolve, 250 * (attempt + 1)));
}
assert.equal(reused.outcome, 'reuse', JSON.stringify(reused));
assert.equal(reused.source.ticketId, first.id);
assert.equal(reused.source.agent, first.agent);
assert.equal(reused.source.memoryId, saved.memoryId);
assert.ok(reused.traceId);
assert.notEqual(reused.traceId, origin.traceId);
const guard = await desk.resolve(different.id, different.agent);
assert.equal(guard.outcome, 'review');
const unclear = await desk.resolve(ambiguous.id, ambiguous.agent);
assert.equal(unclear.outcome, 'review');
assert.equal(unclear.canApprove, false);

const result = {
  observedAt: new Date().toISOString(), contextMode: mode, model: modelName || 'fixture routes',
  indexing: doc.state ?? (doc.already_uploaded ? 'previously indexed' : 'unknown'),
  origin: { ticketId: origin.ticketId, agent: origin.agent, traceId: origin.traceId, metrics: origin.metrics },
  reuse: { ticketId: reused.ticketId, agent: reused.agent, traceId: reused.traceId, source: reused.source, metrics: reused.metrics },
  guard: { different: guard.ticketId, ambiguous: unclear.ticketId, outcomes: [guard.outcome, unclear.outcome] },
};
if (!process.env.SKIP_BENCHMARK) result.benchmark = await desk.benchmark({ limit: modelName ? 6 : Infinity });
console.log(JSON.stringify(result, null, 2));
