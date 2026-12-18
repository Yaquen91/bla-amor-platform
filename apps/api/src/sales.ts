import { reportRange, salesReport } from './sales-reports.js';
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
type Actor = {
  id: string;
  email: string;
  name?: string;
  role: string;
  posStation: number | null;
};
const include = {
  lines: { include: { variant: { select: { productId: true } } } },
  payments: { omit: { proofImage: true } },
} as const;

const reviewActions = ['mark-for-review', 'mark-reviewed'];
const latestReview = {
  where: { action: { in: reviewActions } },
  orderBy: [{ createdAt: 'desc' as const }, { id: 'desc' as const }],
  select: { action: true },
};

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
      if (
        !['pos', 'administrator'].includes(user.role) ||
        !roles.includes(user.role)
      )
        throw new ForbiddenException();
      return { db, user };
    }

    @Get('print-settings')
    async printSettings(@Headers('cookie') cookie: string) {
      const { db: database } = await this.access(cookie, [
        'pos',
        'administrator',
      ]);
      const settings = await database.posPrintSettings.findUnique({
        where: { id: 1 },
      });
      return { includeMatrix: settings?.includeMatrix ?? true };
    }

    @Post('print-settings')
    async savePrintSettings(
      @Headers('cookie') cookie: string,
      @Headers('origin') origin: string,
      @Body('includeMatrix') includeMatrix: unknown,
    ) {
      if (!origins.includes(origin)) throw new ForbiddenException();
      const { db: database } = await this.access(cookie, ['administrator']);
      if (typeof includeMatrix !== 'boolean')
        invalid('Elegí si se incluye la matriz por defecto.');
      const settings = await database.posPrintSettings.upsert({
        where: { id: 1 },
        create: { id: 1, includeMatrix },
        update: { includeMatrix },
      });
      return { includeMatrix: settings.includeMatrix };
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

    @Get('reports')
    async reports(
      @Headers('cookie') cookie: string,
      @Query() query: Record<string, unknown>,
    ) {
      const { db: database } = await this.access(cookie, ['administrator']);
      const range = reportRange(query.from, query.to);
      if (!range) invalid('Elegí un período válido de hasta 366 días.');
      const channel =
        query.channel === 'pos' || query.channel === 'tiktok'
          ? query.channel
          : undefined;
      const station =
        typeof query.station === 'string' && /^[1-4]$/.test(query.station)
          ? Number(query.station)
          : undefined;
      const comparison =
        query.compareFrom || query.compareTo
          ? reportRange(query.compareFrom, query.compareTo)
          : undefined;
      if ((query.compareFrom || query.compareTo) && !comparison)
        invalid('Revisá las fechas del período de comparación.');
      const current = await salesReport(database, range, channel, station);
      const previous = comparison
        ? await salesReport(database, comparison, channel, station)
        : undefined;
      return {
        current,
        comparison: previous && {
          totals: previous.totals,
          from: previous.from,
          to: previous.to,
        },
      };
    }
    @Get('summary')
    async summary(
      @Headers('cookie') cookie: string,
      @Query() query: Record<string, unknown>,
    ) {
      const { db: database } = await this.access(cookie, ['administrator']);
      const text = (name: string) =>
        typeof query[name] === 'string' ? query[name].trim() : '';
      const date = (name: string, exclusive: boolean) => {
        const day = text(name);
        if (!day) return undefined;
        const value = new Date(day + 'T00:00:00-03:00');
        if (
          !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
          !Number.isFinite(+value) ||
          value.toISOString().slice(0, 10) !== day
        )
          invalid('Fecha inválida.');
        if (exclusive) value.setUTCDate(value.getUTCDate() + 1);
        return value;
      };
      const since = date('from', false);
      const until = date('to', true);
      if (since && until && since >= until)
        invalid('Revisá el rango de fechas.');
      const channel = text('channel');
      const status = text('status');
      const deliveryStatus = text('delivery');
      const ticket = text('ticket').replace(/^#\s*/, '');
      const station = text('station');
      const seller = text('seller').slice(0, 100);
      const where = {
        ...(channel && { channel }),
        ...(status && { status }),
        ...(deliveryStatus && { deliveryStatus }),
        ...(ticket && {
          id:
            /^\d+$/.test(ticket) && Number(ticket) <= 2147483647
              ? Number(ticket)
              : -1,
        }),
        ...(station && {
          station: /^[1-4]$/.test(station) ? Number(station) : -1,
        }),
        ...(seller && {
          seller: { contains: seller, mode: 'insensitive' as const },
        }),
        ...((since || until) && { createdAt: { gte: since, lt: until } }),
      };
      const requested = Number(text('page') || '1');
      return database.$transaction(
        async (tx) => {
          const total = await tx.posSale.count({ where });
          const page = Number.isSafeInteger(requested)
            ? Math.max(1, Math.min(requested, Math.ceil(total / 25)))
            : 1;
          const sales = await tx.posSale.findMany({
            where,
            orderBy: { id: 'desc' },
            skip: (page - 1) * 25,
            take: 25,
            select: {
              id: true,
              station: true,
              channel: true,
              seller: true,
              customerName: true,
              status: true,
              deliveryStatus: true,
              totalCents: true,
              createdAt: true,
              payments: { select: { cents: true } },
              revisions: { ...latestReview, take: 1 },
            },
          });
          const collected = await tx.posPayment.aggregate({
            where: { sale: { AND: [where, { status: { not: 'cancelled' } }] } },
            _sum: { cents: true },
          });
          return {
            total,
            page,
            sales: sales.map(({ revisions, ...sale }) => ({
              ...sale,
              needsReview: revisions[0]?.action === 'mark-for-review',
            })),
            collectedCents: collected._sum.cents ?? 0,
          };
        },
        { isolationLevel: 'RepeatableRead' },
      );
    }
    @Get('summary/:id')
    async saleDetail(
      @Headers('cookie') cookie: string,
      @Param('id') raw: string,
    ) {
      const { db: database } = await this.access(cookie, ['administrator']);
      const id = Number(raw);
      if (!Number.isInteger(id) || id < 1 || id > 2147483647)
        invalid('Ticket inválido.');
      return (
        (await database.posSale.findUnique({
          where: { id },
          include: {
            ...include,
            payments: { orderBy: { createdAt: 'asc' } },
            revisions: { orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] },
          },
        })) ?? invalid('Ticket inexistente.')
      );
    }
    @Get('control-queue')
    async controlQueue(
      @Headers('cookie') cookie: string,
      @Query('page') rawPage = '1',
      @Query('ticket') rawTicket = '',
      @Query('delivery') delivery = '',
    ) {
      const { db: database } = await this.access(cookie, ['control']);
      const requested = Number(rawPage);
      const ticket =
        typeof rawTicket === 'string'
          ? rawTicket.trim().replace(/^#\s*/, '')
          : '';
      const id = Number(ticket);
      const where = {
        status:
          delivery === 'payment'
            ? 'controlled'
            : delivery
              ? 'paid'
              : 'reserved',
        ...(delivery &&
          delivery !== 'payment' && {
            deliveryStatus: delivery === 'hold' ? 'hold' : 'ready_handover',
          }),
        ...(rawTicket && {
          id:
            /^\d+$/.test(ticket) && Number.isInteger(id) && id <= 2147483647
              ? id
              : -1,
        }),
      };
      return database.$transaction(
        async (tx) => {
          const total = await tx.posSale.count({ where });
          const lastPage = Math.max(1, Math.ceil(total / 25));
          const page = Number.isSafeInteger(requested)
            ? Math.min(lastPage, Math.max(1, requested))
            : 1;
          const sales = await tx.posSale.findMany({
            where,
            include: {
              ...include,
              revisions: delivery
                ? {
                    where: { action: { notIn: reviewActions } },
                    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
                  }
                : false,
            },
            orderBy: { id: 'desc' },
            skip: (page - 1) * 25,
            take: 25,
          });
          return { sales, total, page };
        },
        { isolationLevel: 'RepeatableRead' },
      );
    }
    @Get('sales')
    async list(@Headers('cookie') cookie: string) {
      const { db: database, user } = await this.access(cookie, [
        'pos',
        'control',
        'cashier',
      ]);
      if (user.role === 'pos') {
        const station = user.posStation ?? -1;
        const [pendingTransfers, recent] = await database.$transaction(
          [
            database.posSale.findMany({
              where: { station, status: 'awaiting_transfer' },
              include,
              orderBy: { id: 'desc' },
            }),
            database.posSale.findMany({
              where: { station, status: { not: 'awaiting_transfer' } },
              include,
              orderBy: { id: 'desc' },
              take: 100,
            }),
          ],
          { isolationLevel: 'RepeatableRead' },
        );
        return [...pendingTransfers, ...recent].sort(
          (left, right) => right.id - left.id,
        );
      }
      const where = {
        status: user.role === 'control' ? 'reserved' : 'controlled',
      };
      return database.posSale.findMany({
        where,
        include,
        orderBy: { id: 'desc' },
        take: 100,
      });
    }

    @Get('sales/:id/print')
    async printableSale(
      @Headers('cookie') cookie: string,
      @Param('id') raw: string,
    ) {
      const { db: database, user } = await this.access(cookie, ['pos']);
      const id = Number(raw);
      if (!Number.isInteger(id) || id < 1 || id > 2147483647)
        invalid('Ticket inválido.');
      const sale = await database.posSale.findFirst({
        where: { id, station: user.posStation ?? -1 },
        include: {
          ...include,
          revisions: {
            where: { action: 'resolve-difference' },
            orderBy: { createdAt: 'asc' },
          },
        },
      });
      if (
        !sale ||
        sale.channel !== 'pos' ||
        ['awaiting_transfer', 'cancelled', 'discrepancy'].includes(sale.status)
      ) {
        invalid(
          'El ticket no está disponible para imprimir en su estado actual.',
        );
      }
      return sale;
    }
    @Post('sales')
    async create(
      @Headers('cookie') cookie: string,
      @Headers('origin') origin: string,
      @Body()
      body: {
        requestId?: string;
        channel?: string;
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
      const channel = body.channel ?? 'pos';
      if (channel !== 'pos' && channel !== 'tiktok')
        invalid('Canal de venta inválido.');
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
            issuerEmail: user.email,
            channel,
            status: channel === 'tiktok' ? 'awaiting_transfer' : 'issued',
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
              ...(channel === 'pos'
                ? { counted: { decrement: line.quantity } }
                : { posReserved: { increment: line.quantity } }),
              product: { update: { hasHistory: true } },
            },
          });
          await tx.inventoryMovement.create({
            data: {
              variantId: line.variantId,
              saleId: sale.id,
              actorId: user.id,
              action: channel === 'pos' ? 'pos-issue' : 'pos-reserve',
              physicalDelta: channel === 'pos' ? -line.quantity : 0,
              reservedDelta: channel === 'pos' ? 0 : line.quantity,
            },
          });
        }
        return sale;
      });
    }

    @Post('deliveries')
    async updateDeliveries(
      @Headers('cookie') cookie: string,
      @Headers('origin') origin: string,
      @Body()
      body: {
        ids?: number[];
        status?: string;
        note?: string;
        effectiveAt?: string;
      },
    ) {
      if (!origins.includes(origin)) throw new ForbiddenException();
      const { db: database, user } = await this.access(cookie, [
        'control',
        'administrator',
      ]);
      const { ids, status } = body;
      const note = typeof body.note === 'string' ? body.note.trim() : '';
      if (
        !Array.isArray(ids) ||
        !ids.length ||
        ids.length > 25 ||
        ids.some((id) => !Number.isInteger(id) || id < 1 || id > 2147483647) ||
        new Set(ids).size !== ids.length ||
        note.length > 500 ||
        typeof status !== 'string'
      ) {
        invalid('Revisá los tickets y el estado de entrega.');
      }
      const effective = body.effectiveAt
        ? new Date(body.effectiveAt)
        : undefined;
      if (
        effective &&
        (user.role !== 'administrator' ||
          !Number.isFinite(+effective) ||
          +effective > Date.now())
      ) {
        invalid('Ingresá una fecha de salida válida.');
      }
      const handoverTransitions: Record<string, string[]> = {
        ready_handover: ['hold', 'delivered'],
        hold: ['delivered'],
      };
      const tiktokTransitions: Record<string, string[]> = {
        ...handoverTransitions,
        ready_handover: [
          'hold',
          'delivered',
          'preparing',
          'ready_pickup',
          'ready_dispatch',
        ],
        preparing: ['ready_pickup', 'ready_dispatch'],
        ready_pickup: ['picked_up'],
        ready_dispatch: ['dispatched'],
      };
      return database.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(98342)`;
        const sales = await tx.posSale.findMany({ where: { id: { in: ids } } });
        const changed: number[] = [];
        const skipped: number[] = [];
        for (const id of ids) {
          const sale = sales.find((entry) => entry.id === id);
          const before = sale?.deliveryStatus;
          const transitions =
            sale?.channel === 'tiktok'
              ? tiktokTransitions
              : handoverTransitions;
          if (
            !sale ||
            sale.status !== 'paid' ||
            !before ||
            !Object.hasOwn(transitions, before) ||
            !transitions[before]?.includes(status) ||
            (effective && +effective < +sale.createdAt)
          ) {
            skipped.push(id);
            continue;
          }
          await tx.posSale.update({
            where: { id },
            data: { deliveryStatus: status },
          });
          await tx.posSaleRevision.create({
            data: {
              saleId: id,
              actorId: user.id,
              actorName: user.name || user.email,
              action: 'delivery:' + before + ':' + status,
              reason: note,
              changes: [],
              effectiveAt: effective,
            },
          });
          changed.push(id);
        }
        return { changed, skipped };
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
        reason?: string;
        quantities?: { lineId: string; quantity: number }[];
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
        'administrator',
      ]);
      const id = Number(raw);
      if (!Number.isSafeInteger(id) || id < 1 || id > 2147483647)
        invalid('Ticket inválido.');
      return database.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(98342)`;
        const sale =
          (await tx.posSale.findUnique({ where: { id }, include })) ??
          invalid('Ticket inexistente.');
        if (reviewActions.includes(body.action)) {
          if (user.role !== 'administrator') throw new ForbiddenException();
          const needsReview = body.action === 'mark-for-review';
          const previous = await tx.posSaleRevision.findFirst({
            ...latestReview,
            where: { ...latestReview.where, saleId: id },
          });
          if ((previous?.action === 'mark-for-review') !== needsReview) {
            await tx.posSaleRevision.create({
              data: {
                saleId: id,
                actorId: user.id,
                actorName: user.name || user.email,
                action: body.action,
                reason: '',
                changes: [],
              },
            });
          }
          return { needsReview };
        }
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
        const stationOwner =
          user.role === 'pos' && sale.station === user.posStation;
        if (body.action === 'finalize-tiktok') {
          if (!stationOwner || sale.channel !== 'tiktok')
            throw new ForbiddenException();
          if (sale.status === 'paid' || sale.status === 'collected')
            return sale;
          if (
            !['awaiting_transfer', 'reserved', 'controlled'].includes(
              sale.status,
            ) ||
            body.verified !== true
          )
            invalid(
              'Confirmá la acreditación de la transferencia por el total.',
            );
          const balance =
            sale.totalCents -
            sale.payments.reduce((sum, payment) => sum + payment.cents, 0);
          if (balance < 0)
            invalid('El importe registrado supera el total vigente.');
          if (balance > 0) {
            await tx.posPayment.create({
              data: {
                id: 'tiktok-finalize-' + id,
                saleId: id,
                actorId: user.id,
                method: 'Transferencia',
                cents: balance,
                reference:
                  typeof body.reference === 'string'
                    ? body.reference.trim().slice(0, 120) || null
                    : null,
              },
            });
          }
          await adjust(true);
          await tx.posSaleRevision.create({
            data: {
              saleId: id,
              actorId: user.id,
              actorName: user.name || user.email,
              action: 'finalize-tiktok',
              reason: '',
              changes: [],
            },
          });
          return tx.posSale.update({
            where: { id },
            data: { status: 'paid', deliveryStatus: 'preparing' },
            include,
          });
        }
        if (
          body.action === 'report-difference' ||
          body.action === 'resolve-difference'
        ) {
          const reporting = body.action === 'report-difference';
          if (
            reporting
              ? user.role !== 'control' || sale.status !== 'reserved'
              : user.role !== 'administrator' || sale.status !== 'discrepancy'
          ) {
            throw new ForbiddenException(
              'La acción no está disponible para este ticket.',
            );
          }
          const reason =
            typeof body.reason === 'string' ? body.reason.trim() : '';
          if (!reason || reason.length > 500)
            invalid('Ingresá un motivo de hasta 500 caracteres.');
          const changes: {
            sku: string;
            product: string;
            from: number;
            to: number;
          }[] = [];
          let totalCents = sale.totalCents;
          if (!reporting) {
            const quantities = body.quantities;
            if (
              !Array.isArray(quantities) ||
              quantities.length !== sale.lines.length ||
              quantities.some(
                (row) =>
                  !row ||
                  typeof row.lineId !== 'string' ||
                  !Number.isInteger(row.quantity) ||
                  row.quantity < 0 ||
                  row.quantity > 10000,
              ) ||
              new Set(quantities.map(({ lineId }) => lineId)).size !==
                sale.lines.length
            )
              invalid('Revisá las cantidades.');
            const edited = sale.lines.map((line) => ({
              line,
              quantity:
                quantities.find(({ lineId }) => lineId === line.id)?.quantity ??
                invalid('Variante inválida.'),
            }));
            totalCents = edited.reduce(
              (sum, { line, quantity }) => sum + line.unitCents * quantity,
              0,
            );
            if (totalCents < 1 || totalCents > 2147483647)
              invalid(
                'El ticket debe conservar al menos una prenda y un total válido.',
              );
            if (sale.payments.length && totalCents !== sale.totalCents)
              invalid(
                'La venta ya tiene un pago. Para cambiar el total, primero debe resolverse la diferencia de dinero.',
              );
            for (const { line, quantity } of edited) {
              const delta = quantity - line.quantity;
              if (!delta) continue;
              const variant = await tx.catalogVariant.findUniqueOrThrow({
                where: { id: line.variantId },
              });
              if (
                delta >
                variant.counted - variant.reserve - variant.posReserved
              )
                invalid('Stock insuficiente para ' + line.product + '.');
              await tx.catalogVariant.update({
                where: { id: line.variantId },
                data: { posReserved: { increment: delta } },
              });
              if (quantity)
                await tx.posLine.update({
                  where: { id: line.id },
                  data: { quantity },
                });
              else await tx.posLine.delete({ where: { id: line.id } });
              await tx.inventoryMovement.create({
                data: {
                  variantId: line.variantId,
                  saleId: id,
                  actorId: user.id,
                  action: 'pos-correction',
                  physicalDelta: 0,
                  reservedDelta: delta,
                  note: reason,
                },
              });
              changes.push({
                sku: line.sku,
                product: line.product,
                from: line.quantity,
                to: quantity,
              });
            }
          }
          await tx.posSaleRevision.create({
            data: {
              saleId: id,
              actorId: user.id,
              actorName: user.name || user.email,
              action: body.action,
              reason,
              changes,
            },
          });
          return tx.posSale.update({
            where: { id },
            data: {
              status: reporting ? 'discrepancy' : 'reserved',
              totalCents,
            },
            include,
          });
        }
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
          const prepaid =
            sale.channel === 'tiktok' &&
            sale.payments.reduce((sum, payment) => sum + payment.cents, 0) ===
              sale.totalCents;
          if (prepaid) await adjust(true);
          return tx.posSale.update({
            where: { id },
            data: {
              status: prepaid ? 'paid' : 'controlled',
              controlledBy: user.id,
              ...(prepaid && { deliveryStatus: 'ready_handover' }),
            },
            include,
          });
        }
        if (body.action === 'pay' && user.role === 'cashier') {
          if (sale.channel === 'tiktok')
            invalid(
              'La transferencia se verifica desde el puesto que hizo la reserva.',
            );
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
          body.action === 'cancel' &&
          ((sale.channel === 'pos' &&
            (stationOwner || user.role === 'administrator')) ||
            (sale.channel === 'tiktok' && stationOwner))
        ) {
          if (status === 'cancelled') return sale;
          if (
            !(sale.channel === 'pos'
              ? ['issued', 'reserved', 'controlled', 'discrepancy'].includes(
                  status,
                )
              : ['reserved', 'awaiting_transfer'].includes(status))
          )
            invalid('El ticket ya no se puede cancelar.');
          if (sale.payments.length)
            invalid(
              'El ticket tiene pagos registrados. Requiere una reversión antes de cancelarlo.',
            );
          if (status === 'issued') {
            for (const { variantId, quantity } of sale.lines) {
              await tx.catalogVariant.update({
                where: { id: variantId },
                data: { counted: { increment: quantity } },
              });
              await tx.inventoryMovement.create({
                data: {
                  variantId,
                  saleId: id,
                  actorId: user.id,
                  action: 'pos-cancel-issued',
                  physicalDelta: quantity,
                  reservedDelta: 0,
                },
              });
            }
          } else {
            await adjust(false);
          }
          await tx.posSaleRevision.create({
            data: {
              saleId: id,
              actorId: user.id,
              actorName: user.name || user.email,
              action: 'cancel',
              reason: '',
              changes: [],
            },
          });
          status = 'cancelled';
        } else {
          throw new ForbiddenException(
            'Esta acción no está disponible para el ticket.',
          );
        }
        return tx.posSale.update({
          where: { id },
          data: {
            status,
            ...(status === 'paid' && { deliveryStatus: 'ready_handover' }),
          },
          include,
        });
      });
    }
  }
  return SalesController;
}
