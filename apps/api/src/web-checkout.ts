import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Headers,
  NotFoundException,
  Param,
  Post,
  Query,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { Prisma, PrismaClient } from './generated/prisma/client.js';

const day = 86_400_000;
const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function text(value: unknown, max: number, required = true) {
  if (!required && (value == null || value === '')) return '';
  if (typeof value !== 'string' || !value.trim() || value.length > max)
    throw new BadRequestException('Revisá los datos del pedido.');
  return value.trim();
}

async function record(tx: Prisma.TransactionClient, id: string, stage: number) {
  await tx.$executeRaw`
    INSERT INTO "WebCheckout" ("id", "stage") VALUES (${id}::uuid, ${stage})
    ON CONFLICT ("id") DO UPDATE SET
      "stage" = GREATEST("WebCheckout"."stage", EXCLUDED."stage"),
      "resumedAt" = CASE WHEN "WebCheckout"."lastActivityAt" <= CURRENT_TIMESTAMP - INTERVAL '24 hours'
        THEN CURRENT_TIMESTAMP ELSE "WebCheckout"."resumedAt" END,
      "lastActivityAt" = CURRENT_TIMESTAMP
    WHERE "WebCheckout"."stage" < 5
  `;
}

export function createWebCheckoutController(
  db: PrismaClient | undefined,
  requireAdmin: (cookie?: string) => Promise<{ name: string }>,
) {
  function database() {
    if (!db) throw new ServiceUnavailableException();
    if (process.env.NODE_ENV === 'production') throw new NotFoundException();
    return db;
  }

  @Controller()
  class WebCheckoutController {
    @Get('web-checkout/rates')
    async rates() {
      const { insuranceMinimumCents, logisticsCents } =
        await database().webShippingRates.findUniqueOrThrow({
          where: { id: 1 },
        });
      return { insuranceMinimumCents, logisticsCents };
    }

    @Post('admin/web-shipping-rates')
    async saveRates(
      @Headers('cookie') cookie: string | undefined,
      @Body() body: Record<string, unknown>,
    ) {
      await requireAdmin(cookie);
      const insuranceMinimumCents = body?.insuranceMinimumCents;
      const logisticsCents = body?.logisticsCents;
      if (
        typeof insuranceMinimumCents !== 'number' ||
        !Number.isSafeInteger(insuranceMinimumCents) ||
        insuranceMinimumCents < 0 ||
        insuranceMinimumCents > 2147483647 ||
        typeof logisticsCents !== 'number' ||
        !Number.isSafeInteger(logisticsCents) ||
        logisticsCents < 0 ||
        logisticsCents > 2147483647
      )
        throw new BadRequestException('Ingresá importes válidos.');
      return database().$transaction(async (tx) => {
        await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(98342)`;
        const rates = await tx.webShippingRates.update({
          where: { id: 1 },
          data: { insuranceMinimumCents, logisticsCents },
        });
        return {
          insuranceMinimumCents: rates.insuranceMinimumCents,
          logisticsCents: rates.logisticsCents,
        };
      });
    }

    @Post('web-checkout/progress')
    async progress(@Body() body: { id?: string; stage?: number }) {
      if (
        !uuid.test(body?.id ?? '') ||
        ![0, 1, 2, 3, 4].includes(body?.stage ?? -1)
      )
        throw new BadRequestException();
      await record(database(), body.id!, body.stage!);
      return { ok: true };
    }

    @Post('web-checkout/orders')
    async order(@Body() body: Record<string, unknown>) {
      const id = text(body?.id, 36);
      if (!uuid.test(id)) throw new BadRequestException();
      const delivery = text(body.delivery, 20);
      const payment = text(body.payment, 20);
      if (
        !['pickup', 'transport', 'moto'].includes(delivery) ||
        !(
          payment === 'transfer' ||
          (delivery === 'pickup' && payment === 'seller')
        )
      )
        throw new BadRequestException('Revisá el método de entrega y de pago.');
      const province = text(body.province, 80);
      if (
        delivery === 'moto' &&
        !['Buenos Aires', 'Ciudad Autónoma de Buenos Aires'].includes(province)
      )
        throw new BadRequestException(
          'La entrega en moto requiere una localidad de CABA o GBA.',
        );
      const fields = body.details as Record<string, unknown> | undefined;
      const details = {
        province,
        firstName: text(fields?.firstName, 100),
        lastName: text(fields?.lastName, 100),
        email: text(fields?.email, 254),
        phone: text(fields?.phone, 40),
        address: delivery === 'pickup' ? '' : text(fields?.address, 200),
        apartment: text(fields?.apartment, 100, false),
        city: delivery === 'pickup' ? '' : text(fields?.city, 100),
        postalCode: delivery === 'pickup' ? '' : text(fields?.postalCode, 16),
        transport: delivery === 'transport' ? text(fields?.transport, 150) : '',
        declaredValue:
          delivery === 'transport' ? text(fields?.declaredValue, 12) : '',
        notes: text(fields?.notes, 600, false),
      };
      if (
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(details.email) ||
        (delivery === 'transport' &&
          !/^\d+(?:\.\d{1,2})?$/.test(details.declaredValue))
      )
        throw new BadRequestException(
          'Revisá el correo o el importe declarado.',
        );
      const raw = body.lines;
      if (!Array.isArray(raw) || raw.length < 1 || raw.length > 50)
        throw new BadRequestException('Revisá el carrito.');
      const lines = raw.map((line) => {
        const variantId = text(line?.id, 40);
        const quantity: unknown = line?.quantity;
        const cents: unknown = line?.cents;
        if (
          typeof quantity !== 'number' ||
          !Number.isSafeInteger(quantity) ||
          quantity < 1 ||
          quantity > 10000 ||
          typeof cents !== 'number' ||
          !Number.isSafeInteger(cents) ||
          cents < 1
        )
          throw new BadRequestException('Revisá las cantidades y los precios.');
        return { variantId, quantity, cents };
      });
      if (
        new Set(lines.map((line) => line.variantId)).size !== lines.length ||
        lines.reduce((sum, line) => sum + line.quantity, 0) < 8
      )
        throw new BadRequestException('La compra mínima es de 8 prendas.');
      return database().$transaction(async (tx) => {
        await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(98342)`;
        const previous = await tx.webOrder.findUnique({
          where: { checkoutId: id },
        });
        if (previous)
          return {
            number: previous.number,
            subtotalCents: previous.subtotalCents,
            logisticsCents: previous.logisticsCents,
            lines: previous.lines,
            delivery: previous.delivery,
            payment: previous.payment,
          };
        let logisticsCents = 0;
        let insuranceMinimumCents: number | null = null;
        if (delivery === 'transport') {
          const rates = await tx.webShippingRates.findUniqueOrThrow({
            where: { id: 1 },
          });
          if (
            body.logisticsCents !== rates.logisticsCents ||
            body.insuranceMinimumCents !== rates.insuranceMinimumCents
          )
            throw new ConflictException(
              'Se actualizaron el seguro o la logística. Revisá los importes antes de confirmar.',
            );
          if (
            Math.round(Number(details.declaredValue) * 100) <
            rates.insuranceMinimumCents
          )
            throw new BadRequestException(
              'El valor declarado es menor que el seguro mínimo vigente.',
            );
          insuranceMinimumCents = rates.insuranceMinimumCents;
          logisticsCents = rates.logisticsCents;
        }
        const variants = await tx.catalogVariant.findMany({
          where: {
            id: { in: lines.map((line) => line.variantId) },
            product: { web: true, archived: false },
          },
          include: { product: true },
        });
        const attributes = await tx.catalogAttribute.findMany({
          select: { id: true, name: true },
        });
        const names = new Map(attributes.map((item) => [item.id, item.name]));
        const snapshot = lines.map((line) => {
          const variant = variants.find((item) => item.id === line.variantId);
          if (
            !variant ||
            variant.counted - variant.reserve - variant.posReserved <
              line.quantity
          )
            throw new ConflictException(
              'Cambió la disponibilidad. Revisá el carrito antes de confirmar.',
            );
          const cents =
            variant.priceCents ??
            variant.product.promotionalCents ??
            variant.product.priceCents;
          if (cents !== line.cents)
            throw new ConflictException(
              'Cambió un precio. Actualizá el carrito antes de confirmar.',
            );
          return {
            ...line,
            cents,
            product: variant.product.name,
            productId: variant.productId,
            size: names.get(variant.sizeId),
            color: names.get(variant.colorId),
            pattern: variant.patternId
              ? names.get(variant.patternId)
              : undefined,
            variant: [variant.sizeId, variant.patternId, variant.colorId]
              .flatMap((key) =>
                key && names.has(key) ? [names.get(key)!] : [],
              )
              .join(' / '),
          };
        });
        const subtotalCents = snapshot.reduce(
          (sum, line) => sum + line.quantity * line.cents,
          0,
        );
        if (subtotalCents + logisticsCents > 2147483647)
          throw new BadRequestException(
            'El importe del pedido supera el límite admitido.',
          );
        for (const line of snapshot) {
          await tx.catalogVariant.update({
            where: { id: line.variantId },
            data: {
              posReserved: { increment: line.quantity },
              product: { update: { hasHistory: true } },
            },
          });
        }
        await record(tx, id, 5);
        const created = await tx.webOrder.create({
          data: {
            checkoutId: id,
            delivery,
            payment,
            details,
            lines: snapshot,
            subtotalCents,
            logisticsCents,
            insuranceMinimumCents,
            status:
              delivery === 'pickup'
                ? 'pending_payment'
                : 'pending_delivery_quote',
          },
        });
        return {
          number: created.number,
          subtotalCents,
          logisticsCents,
          lines: snapshot,
          delivery,
          payment,
        };
      });
    }

    @Get('admin/web-orders')
    async listOrders(
      @Headers('cookie') cookie: string | undefined,
      @Query() query: Record<string, unknown>,
    ) {
      await requireAdmin(cookie);
      const db = database();
      const where: Prisma.WebOrderWhereInput = {};
      if (typeof query.number === 'string' && query.number) {
        if (
          !/^\d{1,10}$/.test(query.number) ||
          Number(query.number) > 2147483647
        )
          return { orders: [], total: 0 };
        where.number = Number(query.number);
      }
      if (typeof query.status === 'string' && query.status)
        where.status = query.status;
      if (typeof query.delivery === 'string' && query.delivery)
        where.delivery = query.delivery;
      if (typeof query.payment === 'string' && query.payment)
        where.payment = query.payment;
      const date = (value: unknown) => {
        if (value == null || value === '') return undefined;
        if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value))
          throw new BadRequestException('Ingresá fechas válidas.');
        const midnight = new Date(value + 'T00:00:00.000Z');
        if (
          !Number.isFinite(midnight.getTime()) ||
          midnight.toISOString().slice(0, 10) !== value
        )
          throw new BadRequestException('Ingresá fechas válidas.');
        return new Date(value + 'T00:00:00-03:00');
      };
      const from = date(query.from);
      const to = date(query.to);
      if (from && to && from > to)
        throw new BadRequestException(
          'Desde debe ser anterior o igual a Hasta.',
        );
      if (from || to)
        where.createdAt = {
          gte: from,
          lt: to ? new Date(to.getTime() + day) : undefined,
        };
      if (query.print === 'pending') where.printedAt = null;
      if (query.print === 'printed') where.printedAt = { not: null };
      if (query.batch === 'filtered' || query.batch === 'selected') {
        if (query.batch === 'selected') {
          const raw = typeof query.ids === 'string' ? query.ids.split(',') : [];
          if (
            !raw.length ||
            raw.length > 300 ||
            raw.some(
              (value) =>
                !/^\d{1,10}$/.test(value) ||
                Number(value) < 1 ||
                Number(value) > 2147483647,
            )
          )
            throw new BadRequestException('Seleccioná entre 1 y 300 pedidos.');
          where.number = { in: raw.map(Number) };
        }
        const orders = await db.webOrder.findMany({
          where,
          orderBy: { number: 'desc' },
          take: 301,
        });
        if (orders.length > 300)
          throw new BadRequestException(
            'El lote supera los 300 pedidos. Acotá los filtros y volvé a intentar.',
          );
        return { orders, total: orders.length };
      }
      const requested = Number(query.page);
      const page = Number.isInteger(requested)
        ? Math.max(1, Math.min(1000000, requested))
        : 1;
      const [orders, total] = await db.$transaction([
        db.webOrder.findMany({
          where,
          orderBy: { number: 'desc' },
          skip: (page - 1) * 25,
          take: 25,
        }),
        db.webOrder.count({ where }),
      ]);
      return { orders, total };
    }

    @Get('admin/storefront-performance')
    async performance(@Headers('cookie') cookie?: string) {
      await requireAdmin(cookie);
      const databaseClient = database();
      const now = Date.now();
      const start = new Date(now - 30 * day);
      const [stages, inactive24, inactive7, resumed, orders] =
        await Promise.all([
          Promise.all(
            [0, 1, 2, 3, 4, 5].map((stage) =>
              databaseClient.webCheckout.count({
                where: { createdAt: { gte: start }, stage: { gte: stage } },
              }),
            ),
          ),
          databaseClient.webCheckout.count({
            where: {
              stage: { lt: 5 },
              lastActivityAt: { lte: new Date(now - day) },
            },
          }),
          databaseClient.webCheckout.count({
            where: {
              stage: { lt: 5 },
              lastActivityAt: { lte: new Date(now - 7 * day) },
            },
          }),
          databaseClient.webCheckout.count({
            where: { resumedAt: { gte: start } },
          }),
          databaseClient.webOrder.findMany({
            orderBy: { number: 'desc' },
            take: 25,
          }),
        ]);
      return { stages, inactive24, inactive7, resumed, orders };
    }

    @Post('admin/web-orders/:number/edit')
    async editOrder(
      @Param('number') value: string,
      @Headers('cookie') cookie: string | undefined,
      @Body() body: Record<string, unknown>,
    ) {
      const actor = await requireAdmin(cookie);
      const number = Number(value);
      if (!Number.isSafeInteger(number) || number < 1 || number > 2147483647)
        throw new BadRequestException();
      return database().$transaction(async (tx) => {
        await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(98342)`;
        const order = await tx.webOrder.findUnique({ where: { number } });
        if (!order) throw new NotFoundException();
        if (
          !['pending_payment', 'pending_delivery_quote'].includes(order.status)
        )
          throw new ConflictException(
            'Solo pueden editarse pedidos pendientes.',
          );
        if (body.editedAt !== (order.editedAt?.toISOString() ?? null))
          throw new ConflictException(
            'El pedido cambió. Cerrá el detalle y volvé a abrirlo.',
          );
        const details = order.details as Record<string, string>;
        const fields = body.details as Record<string, unknown> | undefined;
        const changes = {
          firstName: text(fields?.firstName, 100),
          lastName: text(fields?.lastName, 100),
          email: text(fields?.email, 254),
          phone: text(fields?.phone, 40),
          notes: text(fields?.notes, 600, false),
          ...(order.delivery !== 'pickup'
            ? {
                province: text(fields?.province, 80),
                address: text(fields?.address, 200),
                apartment: text(fields?.apartment, 100, false),
                city: text(fields?.city, 100),
                postalCode: text(fields?.postalCode, 16),
              }
            : {}),
          ...(order.delivery === 'transport'
            ? { transport: text(fields?.transport, 150) }
            : {}),
        };
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(changes.email))
          throw new BadRequestException('Revisá el correo electrónico.');
        if (
          order.delivery === 'moto' &&
          !['Buenos Aires', 'Ciudad Autónoma de Buenos Aires'].includes(
            changes.province ?? '',
          )
        )
          throw new BadRequestException('La moto se coordina en CABA o GBA.');
        const changed = Object.entries(changes).flatMap(([field, after]) => {
          const before = details[field] ?? '';
          return before === after ? [] : [{ field, before, after }];
        });
        if (!changed.length) return order;
        const now = new Date();
        return tx.webOrder.update({
          where: { number },
          data: {
            details: { ...details, ...changes },
            editedAt: now,
            editHistory: [
              ...(Array.isArray(order.editHistory) ? order.editHistory : []),
              { actor: actor.name, date: now.toISOString(), changes: changed },
            ],
            reprintRequired: order.printedAt != null || order.reprintRequired,
            printedAt: null,
          },
        });
      });
    }

    @Post('admin/web-orders/printed-batch')
    async printedBatch(
      @Headers('cookie') cookie: string | undefined,
      @Body() body: unknown,
    ) {
      await requireAdmin(cookie);
      if (!Array.isArray(body) || !body.length || body.length > 300)
        throw new BadRequestException();
      const rows = body.map((entry: unknown) => {
        const row = entry as {
          number?: number;
          editedAt?: string | null;
        } | null;
        if (
          typeof row?.number !== 'number' ||
          !Number.isSafeInteger(row.number) ||
          row.number < 1 ||
          row.number > 2147483647 ||
          (row.editedAt !== null &&
            (typeof row.editedAt !== 'string' ||
              !Number.isFinite(Date.parse(row.editedAt))))
        )
          throw new BadRequestException();
        return { number: row.number, editedAt: row.editedAt };
      });
      const result = await database().webOrder.updateMany({
        where: { OR: rows },
        data: { printedAt: new Date(), reprintRequired: false },
      });
      return { marked: result.count };
    }

    @Post('admin/web-orders/:number/printed')
    async markPrinted(
      @Param('number') value: string,
      @Headers('cookie') cookie?: string,
    ) {
      await requireAdmin(cookie);
      const number = Number(value);
      if (!Number.isSafeInteger(number) || number < 1 || number > 2147483647)
        throw new BadRequestException();
      const db = database();
      await db.webOrder.updateMany({
        where: { number, printedAt: null },
        data: { printedAt: new Date(), reprintRequired: false },
      });
      const order = await db.webOrder.findUnique({
        where: { number },
        select: { printedAt: true },
      });
      if (!order) throw new NotFoundException();
      return order;
    }

    @Post('admin/web-orders/:number/cancel')
    async cancel(
      @Param('number') number: string,
      @Headers('cookie') cookie?: string,
    ) {
      await requireAdmin(cookie);
      const id = Number(number);
      if (!Number.isSafeInteger(id) || id < 1 || id > 2147483647)
        throw new BadRequestException();
      await database().$transaction(async (tx) => {
        await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(98342)`;
        const order = await tx.webOrder.findUnique({ where: { number: id } });
        if (!order) throw new NotFoundException();
        if (order.status === 'cancelled') return;
        const lines = order.lines as { variantId: string; quantity: number }[];
        for (const line of lines) {
          await tx.catalogVariant.update({
            where: { id: line.variantId },
            data: { posReserved: { decrement: line.quantity } },
          });
        }
        await tx.webOrder.update({
          where: { number: id },
          data: { status: 'cancelled' },
        });
      });
      return { ok: true };
    }
  }
  return WebCheckoutController;
}
