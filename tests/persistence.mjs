import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, test } from 'node:test';
import { createDatabase } from '../apps/api/dist/database.js';
import { consumeProbeUnits } from '../apps/api/dist/foundation-probe.js';

const url = new URL(process.env.FOUNDATION_DATABASE_URL ?? '');
if (
  !['localhost', '127.0.0.1'].includes(url.hostname) ||
  url.pathname !== '/bla_foundation'
) {
  throw new Error('Use una base local dedicada bla_foundation.');
}

const a = createDatabase(url.href);
const b = createDatabase(url.href);
const counters = [];
const operations = [];
after(async () => {
  try {
    await a.foundationOperation.deleteMany({
      where: { id: { in: operations } },
    });
    await a.foundationCounter.deleteMany({ where: { id: { in: counters } } });
  } finally {
    await Promise.all([a.$disconnect(), b.$disconnect()]);
  }
});

async function counter(units) {
  const id = randomUUID();
  counters.push(id);
  await a.foundationCounter.create({ data: { id, units } });
  return id;
}

function operation() {
  const id = randomUUID();
  operations.push(id);
  return id;
}

async function remaining(id) {
  return (await a.foundationCounter.findUniqueOrThrow({ where: { id } })).units;
}

test('confirma saldo y operación en la misma transacción', async () => {
  const id = await counter(2);
  const key = operation();
  assert.deepEqual(await consumeProbeUnits(a, key, id, 1), {
    id: key,
    counterId: id,
    units: 1,
  });
  assert.equal(await remaining(id), 1);
  assert.equal(await a.foundationOperation.count({ where: { id: key } }), 1);
});

test('revierte el registro cuando el saldo no alcanza', async () => {
  const id = await counter(1);
  const key = operation();
  await assert.rejects(consumeProbeUnits(a, key, id, 2), /Insufficient/);
  assert.equal(await remaining(id), 1);
  assert.equal(await a.foundationOperation.count({ where: { id: key } }), 0);
});

test('dos conexiones compiten por la última unidad', async () => {
  const id = await counter(1);
  const keys = [operation(), operation()];
  const results = await Promise.allSettled(
    keys.map((key, i) => consumeProbeUnits(i ? b : a, key, id, 1)),
  );
  assert.equal(
    results.filter((result) => result.status === 'fulfilled').length,
    1,
  );
  assert.equal(await remaining(id), 0);
  assert.equal(
    await a.foundationOperation.count({ where: { id: { in: keys } } }),
    1,
  );
});

test('reintentos simultáneos devuelven el mismo resultado y rechazan un contenido distinto', async () => {
  const id = await counter(2);
  const key = operation();
  const [first, second] = await Promise.all([
    consumeProbeUnits(a, key, id, 1),
    consumeProbeUnits(b, key, id, 1),
  ]);
  assert.deepEqual(first, second);
  await assert.rejects(
    consumeProbeUnits(a, key, id, 2),
    /Idempotency conflict/,
  );
  assert.equal(await remaining(id), 1);
});
