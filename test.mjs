import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createDesk, createLocalMemory } from './lib/desk.mjs';
import { tickets } from './lib/tickets.mjs';

const first = tickets.find((item) => item.demoOrder === 1);
const repeated = tickets.find((item) => item.demoOrder === 2);
const ambiguous = tickets.find((item) => item.kind === 'ambiguous');
const similarButDifferent = tickets.find((item) => item.product === first.product && item.kind === 'first' && item.id !== first.id);

test('A reviewer-approved fix is reused by a different desk and cites the originating ticket', async () => {
  const desk = createDesk();
  assert.equal((await desk.resolve(repeated.id, repeated.agent)).outcome, 'review');
  const origin = await desk.resolve(first.id, first.agent);
  assert.equal(origin.outcome, 'review');
  const approved = await Promise.all([desk.approve(origin.id), desk.approve(origin.id)]);
  assert.equal(approved[0].memoryId, approved[1].memoryId);
  assert.equal(approved[0].run.canApprove, false);
  const result = await desk.resolve(repeated.id, repeated.agent);
  assert.equal(result.outcome, 'reuse');
  assert.equal(result.source.ticketId, first.id);
  assert.equal(result.source.agent, first.agent);
  assert.equal(result.resolution, first.resolution);
  assert.equal(result.source.memoryId, approved[0].memoryId);
  assert.equal(result.metrics.tokens, null);
  await assert.rejects(() => desk.approve(result.id), { status: 409 });
});

test('An ambiguous or different route cannot reuse the approved CSV fix', async () => {
  const desk = createDesk();
  await desk.approve((await desk.resolve(first.id, first.agent)).id);
  const different = await desk.resolve(similarButDifferent.id, similarButDifferent.agent);
  assert.equal(different.outcome, 'review');
  assert.notEqual(different.proposedFix, first.resolution);
  const result = await desk.resolve(ambiguous.id, ambiguous.agent);
  assert.equal(result.source, undefined);
  assert.equal(result.canApprove, false);
  await assert.rejects(() => desk.approve(result.id), { status: 409 });
});

test('A memory failure remains visible and the reviewer can retry a save', async () => {
  const memory = createLocalMemory();
  let attempts = 0;
  const desk = createDesk({
    memory: {
      ...memory,
      async search() { throw new Error('unavailable'); },
      async save(payload) {
        if (attempts++ === 0) throw new Error('unavailable');
        return memory.save(payload);
      },
    },
  });
  const result = await desk.resolve(first.id, first.agent);
  assert.equal(result.outcome, 'review');
  assert.match(result.warnings.join(' '), /could not be searched/);
  await assert.rejects(() => desk.approve(result.id), { status: 503 });
  assert.equal((await desk.approve(result.id)).saved, true);
});

test('Paired benchmark exercises 36 fixtures and separates token availability', async () => {
  const desk = createDesk();
  const result = await desk.benchmark();
  assert.equal(result.cases, 36);
  assert.equal(result.compared, 24);
  assert.equal(result.first.correct, 24);
  assert.equal(result.repeat.correct, 24);
  assert.equal(result.guard.correct, result.guard.count);
  assert.equal(result.guard.count, 6);
  assert.equal(result.first.tokens, null);
  assert.equal(result.repeat.tokens, null);
  assert.equal((await desk.resolve(repeated.id, repeated.agent)).outcome, 'review');
});
