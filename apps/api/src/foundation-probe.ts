import type { PrismaClient } from './generated/prisma/client.js';

export async function consumeProbeUnits(
  db: PrismaClient,
  key: string,
  counterId: string,
  units: number,
) {
  if (!Number.isSafeInteger(units) || units <= 0)
    throw new Error('Invalid units');

  return db.$transaction(async (tx) => {
    // PostgreSQL serializes competing inserts on the same unique key.
    const inserted = await tx.foundationOperation.createMany({
      data: { id: key, counterId, units },
      skipDuplicates: true,
    });

    if (inserted.count === 0) {
      const previous = await tx.foundationOperation.findUniqueOrThrow({
        where: { id: key },
      });
      if (previous.counterId !== counterId || previous.units !== units)
        throw new Error('Idempotency conflict');
      return previous;
    }

    const updated = await tx.foundationCounter.updateMany({
      where: { id: counterId, units: { gte: units } },
      data: { units: { decrement: units } },
    });
    if (updated.count !== 1) throw new Error('Insufficient units');
    return { id: key, counterId, units };
  });
}
