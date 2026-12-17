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
  requireAdmin: (cookie?: string) => Promise<void>,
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
        return { number: created.number, subtotalCents, logisticsCents };
      });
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
