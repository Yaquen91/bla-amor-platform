import type { createDatabase } from './database.js';

type Database = ReturnType<typeof createDatabase>;
export const reportTimeZone = 'America/Argentina/Buenos_Aires';
const dayFormat = new Intl.DateTimeFormat('sv-SE', {
  timeZone: reportTimeZone,
});

export function reportRange(from: unknown, to: unknown) {
  const parse = (value: unknown) => {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return;
    const date = new Date(value + 'T00:00:00-03:00');
    return Number.isFinite(+date) && dayFormat.format(date) === value
      ? date
      : undefined;
  };
  const start = parse(from);
  const end = parse(to);
  if (!start || !end || end < start || +end - +start > 365 * 86400000) return;
  end.setUTCDate(end.getUTCDate() + 1);
  return { from: String(from), to: String(to), start, end };
}

export async function salesReport(
  database: Database,
  range: NonNullable<ReturnType<typeof reportRange>>,
  channel?: string,
  station?: number,
) {
  const dates = { gte: range.start, lt: range.end };
  const saleScope = {
    channel,
    station,
    status: { notIn: ['cancelled', 'awaiting_transfer'] },
  };
  const [sales, payments] = await database.$transaction(
    [
      database.posSale.findMany({
        where: { ...saleScope, createdAt: dates },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        select: {
          id: true,
          channel: true,
          station: true,
          createdAt: true,
          totalCents: true,
          status: true,
          payments: { select: { cents: true } },
          lines: {
            select: {
              product: true,
              quantity: true,
              unitCents: true,
              variant: { select: { productId: true } },
            },
          },
        },
      }),
      database.posPayment.findMany({
        where: { createdAt: dates, sale: saleScope },
        orderBy: { createdAt: 'asc' },
        select: {
          saleId: true,
          cents: true,
          createdAt: true,
          method: true,
          sale: { select: { channel: true, station: true } },
        },
      }),
    ],
    { isolationLevel: 'RepeatableRead' },
  );

  const totals = {
    sales: sales.length,
    units: 0,
    soldCents: 0,
    paidCents: 0,
    balanceCents: 0,
    averageCents: 0,
  };
  const trends = new Map<
    string,
    { day: string; soldCents: number; paidCents: number }
  >();
  const channels = new Map<
    string,
    {
      channel: string;
      sales: number;
      units: number;
      soldCents: number;
      paidCents: number;
    }
  >();
  const products = new Map<
    string,
    { name: string; units: number; cents: number }
  >();
  for (const key of ['pos', 'tiktok'])
    channels.set(key, {
      channel: key,
      sales: 0,
      units: 0,
      soldCents: 0,
      paidCents: 0,
    });
  for (
    const cursor = new Date(range.start);
    cursor < range.end;
    cursor.setUTCDate(cursor.getUTCDate() + 1)
  ) {
    const day = dayFormat.format(cursor);
    trends.set(day, { day, soldCents: 0, paidCents: 0 });
  }
  const saleRows = sales.map(({ lines, payments: salePayments, ...sale }) => {
    const balanceCents =
      sale.status === 'issued'
        ? null
        : Math.max(
            0,
            sale.totalCents -
              salePayments.reduce((sum, item) => sum + item.cents, 0),
          );
    const day = dayFormat.format(sale.createdAt);
    const units = lines.reduce((sum, line) => sum + line.quantity, 0);
    totals.soldCents += sale.totalCents;
    totals.balanceCents += balanceCents ?? 0;
    totals.units += units;
    trends.get(day)!.soldCents += sale.totalCents;
    const group = channels.get(sale.channel);
    if (group) {
      group.sales++;
      group.units += units;
      group.soldCents += sale.totalCents;
    }
    for (const line of lines) {
      const id = line.variant.productId;
      const product = products.get(id) ?? {
        name: line.product,
        units: 0,
        cents: 0,
      };
      product.name = line.product;
      product.units += line.quantity;
      product.cents += line.quantity * line.unitCents;
      products.set(id, product);
    }
    return { ...sale, units, balanceCents };
  });
  for (const payment of payments) {
    totals.paidCents += payment.cents;
    trends.get(dayFormat.format(payment.createdAt))!.paidCents += payment.cents;
    const group = channels.get(payment.sale.channel);
    if (group) group.paidCents += payment.cents;
  }
  totals.averageCents = sales.length
    ? Math.round(totals.soldCents / sales.length)
    : 0;
  return {
    from: range.from,
    to: range.to,
    totals,
    trend: [...trends.values()],
    channels: [...channels.values()],
    products: [...products.values()],
    sales: saleRows,
    payments,
  };
}
