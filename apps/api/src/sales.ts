import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Headers,
  Param,
  Post,
  Query,
  ServiceUnavailableException,
} from '@nestjs/common';
import { calculateReserve } from './catalog.js';
import type { createDatabase } from './database.js';

type Database = ReturnType<typeof createDatabase>;
type Actor = { id: string; role: string; posStation: number | null };
const include = { lines: true, payments: true } as const;

function invalid(message: string): never {
  throw new BadRequestException(message);
}

export function createSalesController(
  db: Database | undefined,
  session: (cookie?: string) => Promise<{ user: Actor }>,
  origins: string[],
) {
  @Controller('operations')
  class SalesController {
    async access(
      cookie?: string,
      roles: string[] = ['pos', 'control', 'cashier', 'stock'],
    ) {
      if (!db || process.env.NODE_ENV === 'production')
        throw new ServiceUnavailableException();
      const { user } = await session(cookie);
      if (!roles.includes(user.role)) throw new ForbiddenException();
      return { db, user };
    }

    @Get('catalog')
    async catalog(@Headers('cookie') cookie: string) {
      const { db: database, user } = await this.access(cookie, [
        'pos',
        'stock',
      ]);
      const [products, attributes] = await Promise.all([
        database.catalogProduct.findMany({
          where:
            user.role === 'pos'
              ? { archived: false, pos: true }
              : { archived: false },
          include: { variants: true },
          orderBy: { name: 'asc' },
        }),
        database.catalogAttribute.findMany(),
      ]);
      return { station: user.posStation, products, attributes };
    }

    @Post('stock/:id')
    async stock(
      @Headers('cookie') cookie: string,
      @Headers('origin') origin: string,
      @Param('id') id: string,
      @Body() body: { counted?: number; note?: string },
    ) {
      if (!origins.includes(origin)) throw new ForbiddenException();
      const { db: database, user } = await this.access(cookie, ['stock']);
      const { counted } = body;
      const note = typeof body.note === 'string' ? body.note.trim() : '';
      if (
        typeof counted !== 'number' ||
        !Number.isInteger(counted) ||
        counted < 0 ||
        counted > 1000000 ||
        !note ||
        note.length > 150
      )
        invalid('Ingresá un conteo válido y el motivo.');
      return database.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(98342)`;
        const variant = await tx.catalogVariant.findUnique({
          where: { id },
          include: { product: true },
        });
        if (!variant || variant.product.archived)
          invalid('La variante ya no está disponible.');
        const policy = await tx.stockPolicy.findUnique({ where: { id: 1 } });
        const reserve = calculateReserve(
          counted,
          policy ?? { enabled: false, percentage: 0 },
        );
        if (reserve + variant.posReserved > counted)
          invalid('El nuevo conteo no alcanza para las reservas vigentes.');
        await tx.catalogVariant.update({
          where: { id },
          data: { counted, reserve, product: { update: { hasHistory: true } } },
        });
        await tx.inventoryMovement.create({
          data: {
            variantId: id,
            actorId: user.id,
            action: 'manual-count',
            physicalDelta: counted - variant.counted,
            reservedDelta: 0,
            note,
          },
        });
        return { counted };
      });
    }

    @Get('customers')
    async customers(@Headers('cookie') cookie: string, @Query('q') query = '') {
      const { db: database } = await this.access(cookie, ['pos']);
      const term = query.trim().slice(0, 100);
      if (term.length < 2) return [];
      return database.posCustomer.findMany({
        where: {
          AND: term.split(/\s+/).map((part) => ({
            OR: ['firstName', 'lastName', 'email', 'phone'].map((field) => ({
              [field]: { contains: part, mode: 'insensitive' },
            })),
          })),
        },
        take: 15,
        orderBy: { lastName: 'asc' },
      });
    }

    @Get('sales')
    async list(@Headers('cookie') cookie: string) {
      const { db: database, user } = await this.access(cookie, [
        'pos',
        'control',
        'cashier',
      ]);
      const where =
        user.role === 'pos'
          ? { station: user.posStation ?? -1 }
          : {
              status: {
                in:
                  user.role === 'control'
                    ? ['reserved']
                    : ['controlled', 'paid'],
              },
            };
      return database.posSale.findMany({
        where,
        include,
        orderBy: { id: 'desc' },
        take: 100,
      });
    }

    @Post('sales')
    async create(
      @Headers('cookie') cookie: string,
      @Headers('origin') origin: string,
      @Body()
      body: {
        requestId?: string;
        seller?: string;
        customerId?: string;
        customer?: {
          firstName?: string;
          lastName?: string;
          email?: string;
          phone?: string;
        };
        lines?: { variantId: string; quantity: number }[];
      },
    ) {
      if (!origins.includes(origin)) throw new ForbiddenException();
      const { db: database, user } = await this.access(cookie, ['pos']);
      const station =
        user.posStation ??
        invalid('Esta cuenta no tiene un punto de venta asignado.');
      const seller = typeof body.seller === 'string' ? body.seller.trim() : '';
      const requestId = body.requestId;
      const lines = body.lines;
      if (
        !seller ||
        seller.length > 100 ||
        typeof requestId !== 'string' ||
        requestId.length > 80 ||
        !requestId ||
        !Array.isArray(lines) ||
        !lines.length ||
        lines.length > 200
      )
        invalid('Completá el nombre de la vendedora y agregá productos.');
      if (
        lines.some(
          (line) =>
            !line ||
            typeof line.variantId !== 'string' ||
            !Number.isInteger(line.quantity) ||
            line.quantity < 1 ||
            line.quantity > 10000,
        ) ||
        new Set(lines.map((line) => line.variantId)).size !== lines.length
      )
        invalid('Revisá las variantes y cantidades.');
      return database.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(98342)`;
        const previous = await tx.posSale.findUnique({
          where: { requestId },
          include,
        });
        if (previous) {
          if (previous.actorId !== user.id) throw new ForbiddenException();
          return previous;
        }
        const attributes = await tx.catalogAttribute.findMany();
        const variants = await tx.catalogVariant.findMany({
          where: {
            id: { in: lines.map((line) => line.variantId) },
            product: { pos: true, archived: false },
          },
          include: { product: true },
        });
        const snapshot = lines.map(({ variantId, quantity }) => {
          const variant =
            variants.find(({ id }) => id === variantId) ??
            invalid('Un producto dejó de estar habilitado para POS.');
          if (
            variant.counted - variant.reserve - variant.posReserved <
            quantity
          )
            invalid(
              'Stock disponible insuficiente para ' +
                variant.product.name +
                '.',
            );
          const attribute = (id: string | null) =>
            attributes.find((entry) => entry.id === id);
          const pattern = attribute(variant.patternId);
          return {
            variantId,
            quantity,
            sku: variant.sku,
            product: variant.product.name,
            size: attribute(variant.sizeId)?.name ?? '',
            color: attribute(variant.colorId)?.name ?? '',
            pattern: pattern?.name,
            image: pattern?.image,
            unitCents:
              variant.priceCents ??
              variant.product.promotionalCents ??
              variant.product.priceCents,
          };
        });
        const totalCents = snapshot.reduce(
          (total, row) => total + row.quantity * row.unitCents,
          0,
        );
        if (totalCents < 1 || totalCents > 2147483647)
          invalid('El total de la venta no es válido.');
        let customer = body.customerId
          ? ((await tx.posCustomer.findUnique({
              where: { id: body.customerId },
            })) ?? invalid('El cliente seleccionado ya no está disponible.'))
          : null;
        if (!customer && body.customer) {
          const clean = (value?: string) =>
            typeof value === 'string' ? value.trim().slice(0, 150) : '';
          const firstName = clean(body.customer.firstName);
          const lastName = clean(body.customer.lastName);
          const email = clean(body.customer.email).toLowerCase() || null;
          const phone = clean(body.customer.phone).replace(/\D/g, '') || null;
          if (
            !firstName ||
            !lastName ||
            (!email && !phone) ||
            (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) ||
            (phone && phone.length < 7)
          )
            invalid('Ingresá nombre, apellido y un teléfono o correo válido.');
          if (
            await tx.posCustomer.findFirst({
              where: {
                OR: [
                  ...(email ? [{ email }] : []),
                  ...(phone ? [{ phone }] : []),
                ],
              },
            })
          )
            invalid(
              'Ya existe un cliente con ese correo o teléfono. Buscalo y seleccionalo.',
            );
          customer = await tx.posCustomer.create({
            data: { firstName, lastName, phone, email },
          });
        }
        const sale = await tx.posSale.create({
          data: {
            requestId,
            actorId: user.id,
            station,
            seller,
            customerId: customer?.id,
            customerName: customer
              ? customer.firstName + ' ' + customer.lastName
              : 'Cliente general',
            totalCents,
            lines: { create: snapshot },
          },
          include,
        });
        for (const line of snapshot) {
          await tx.catalogVariant.update({
            where: { id: line.variantId },
            data: {
              posReserved: { increment: line.quantity },
              product: { update: { hasHistory: true } },
            },
          });
          await tx.inventoryMovement.create({
            data: {
              variantId: line.variantId,
              saleId: sale.id,
              actorId: user.id,
              action: 'pos-reserve',
              physicalDelta: 0,
              reservedDelta: line.quantity,
            },
          });
        }
        return sale;
      });
    }

    @Post('sales/:id')
    async transition(
      @Headers('cookie') cookie: string,
      @Headers('origin') origin: string,
      @Param('id') raw: string,
      @Body()
      body: {
        action: string;
        checked?: string[];
        paymentId?: string;
        method?: string;
        cents?: number;
        verified?: boolean;
        reference?: string;
      },
    ) {
      if (!origins.includes(origin)) throw new ForbiddenException();
      const { db: database, user } = await this.access(cookie, [
        'pos',
        'control',
        'cashier',
      ]);
      const id = Number(raw);
      if (!Number.isSafeInteger(id) || id < 1 || id > 2147483647)
        invalid('Ticket inválido.');
      return database.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(98342)`;
        const sale =
          (await tx.posSale.findUnique({ where: { id }, include })) ??
          invalid('Ticket inexistente.');
        const adjust = async (physical: boolean) => {
          for (const { variantId, quantity } of sale.lines) {
            await tx.catalogVariant.update({
              where: { id: variantId },
              data: {
                posReserved: { decrement: quantity },
                counted: { decrement: physical ? quantity : 0 },
              },
            });
            await tx.inventoryMovement.create({
              data: {
                variantId,
                saleId: id,
                actorId: user.id,
                action: physical ? 'pos-payment' : 'pos-release',
                physicalDelta: physical ? -quantity : 0,
                reservedDelta: -quantity,
              },
            });
          }
        };
        let status = sale.status;
        if (
          body.action === 'control' &&
          user.role === 'control' &&
          status === 'reserved'
        ) {
          if (
            !Array.isArray(body.checked) ||
            !sale.lines.every((line) => body.checked?.includes(line.id))
          )
            invalid('Marcá todas las variantes controladas.');
          return tx.posSale.update({
            where: { id },
            data: { status: 'controlled', controlledBy: user.id },
            include,
          });
        }
        if (body.action === 'pay' && user.role === 'cashier') {
          if (
            typeof body.paymentId !== 'string' ||
            !body.paymentId ||
            body.paymentId.length > 80
          )
            invalid('Identificador de pago inválido.');
          if (sale.payments.some(({ id }) => id === body.paymentId))
            return sale;
          if (status !== 'controlled')
            invalid(
              'El ticket debe pasar por Control y tener saldo pendiente.',
            );
          const { method, cents } = body;
          const balance =
            sale.totalCents -
            sale.payments.reduce((total, payment) => total + payment.cents, 0);
          if (
            !method ||
            !['Efectivo', 'Transferencia', 'Depósito'].includes(method) ||
            typeof cents !== 'number' ||
            !Number.isInteger(cents) ||
            cents < 1 ||
            cents > balance
          )
            invalid('Revisá el importe y el medio de pago.');
          if (method !== 'Efectivo' && body.verified !== true)
            invalid('Confirmá la acreditación bancaria.');
          await tx.posPayment.create({
            data: {
              id: body.paymentId,
              saleId: id,
              method,
              cents,
              actorId: user.id,
              reference:
                typeof body.reference === 'string'
                  ? body.reference.trim().slice(0, 120)
                  : null,
            },
          });
          if (cents === balance) {
            await adjust(true);
            status = 'paid';
          }
        } else if (
          body.action === 'collect' &&
          user.role === 'cashier' &&
          status === 'paid'
        ) {
          return tx.posSale.update({
            where: { id },
            data: { status: 'collected', collectedBy: user.id },
            include,
          });
        } else if (
          body.action === 'cancel' &&
          ((user.role === 'pos' &&
            sale.station === user.posStation &&
            status === 'reserved') ||
            (user.role === 'cashier' && status === 'controlled'))
        ) {
          if (sale.payments.length)
            invalid(
              'El ticket tiene pagos registrados. Requiere una reversión antes de cancelarlo.',
            );
          await adjust(false);
          status = 'cancelled';
        } else {
          throw new ForbiddenException(
            'Esta acción no está disponible para el ticket.',
          );
        }
        return tx.posSale.update({ where: { id }, data: { status }, include });
      });
    }
  }
  return SalesController;
}
