import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  NotFoundException,
  ForbiddenException,
  Get,
  Headers,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { PrismaClient } from './generated/prisma/client.js';

const defaults = { enabled: false, percentage: 20 };
type Policy = typeof defaults;
type Input = Record<string, unknown>;

function object(value: unknown): Input {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new BadRequestException('Datos inválidos.');
  return value as Input;
}
function string(value: unknown, max: number, required = true) {
  const text = typeof value === 'string' ? value.trim() : '';
  if (text.length > max || (required && !text))
    throw new BadRequestException('Revisá los campos de texto.');
  return text;
}
function integer(value: unknown, min: number, max: number) {
  if (
    typeof value !== 'number' ||
    !Number.isSafeInteger(value) ||
    value < min ||
    value > max
  )
    throw new BadRequestException(
      'Revisá los importes, cantidades o porcentajes.',
    );
  return value;
}
function policy(value: unknown): Policy {
  const input = object(value);
  if (typeof input.enabled !== 'boolean') throw new BadRequestException();
  return {
    enabled: input.enabled,
    percentage: integer(input.percentage, 0, 100),
  };
}
export function calculateReserve(counted: number, value: Policy) {
  return value.enabled ? Math.floor((counted * value.percentage) / 100) : 0;
}
function colorHex(value: unknown) {
  if (typeof value !== 'string' || !/^#[0-9a-f]{6}$/i.test(value))
    throw new BadRequestException(
      'Ingresá un hexadecimal de seis dígitos, por ejemplo #6B422F.',
    );
  return value.toUpperCase();
}
const kindNames = ['size', 'color', 'pattern'];

export function createCatalogController(
  db: PrismaClient | undefined,
  administrator: (cookie?: string) => Promise<{ email: string }>,
  origins: string[],
) {
  const canManage = (email: string) =>
    email.toLowerCase() ===
    process.env.CATALOG_STOCK_OWNER_EMAIL?.trim().toLowerCase();
  async function access(cookie?: string, origin?: string) {
    if (!db || process.env.NODE_ENV === 'production')
      throw new ForbiddenException();
    if (origin !== undefined && !origins.includes(origin))
      throw new ForbiddenException();
    const actor = await administrator(cookie);
    return { db, actor };
  }
  @Controller('admin/catalog')
  class CatalogController {
    @Get()
    async list(@Headers('cookie') cookie?: string) {
      const { db, actor } = await access(cookie);
      const [attributes, products, stockPolicy] = await db.$transaction(
        [
          db.catalogAttribute.findMany({
            orderBy: [{ position: 'asc' }, { name: 'asc' }],
          }),
          db.catalogProduct.findMany({
            orderBy: { name: 'asc' },
            include: { variants: true },
          }),
          db.stockPolicy.findUnique({ where: { id: 1 } }),
        ],
        { isolationLevel: 'RepeatableRead' },
      );
      return {
        attributes,
        products,
        stockPolicy: stockPolicy ?? defaults,
        canManagePolicy: canManage(actor.email),
      };
    }

    @Post('attributes')
    async attribute(
      @Headers('cookie') cookie: string | undefined,
      @Headers('origin') origin: string | undefined,
      @Body() body: unknown,
    ) {
      const { db } = await access(cookie, origin ?? '');
      const input = object(body);
      const kind = string(input.kind, 12);
      if (!kindNames.includes(kind)) throw new BadRequestException();
      const name = string(input.name, 80).toLocaleUpperCase('es-AR');
      const image = kind === 'pattern' ? string(input.image, 1800000) : null;
      if (
        image &&
        !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(image)
      )
        throw new BadRequestException('Elegí una imagen PNG, JPG o WebP.');
      return db.catalogAttribute
        .create({
          data: {
            kind,
            name,
            image,
            hex: kind === 'color' ? colorHex(input.hex) : null,
            position: integer(input.position ?? 0, 0, 10000),
          },
        })
        .catch((error: { code?: string }) => {
          if (error.code === 'P2002')
            throw new ConflictException('Ese valor ya existe en Catálogo.');
          throw error;
        });
    }

    @Patch('sizes/:id')
    async sizeOrder(
      @Headers('cookie') cookie: string | undefined,
      @Headers('origin') origin: string | undefined,
      @Param('id') id: string,
      @Body('position') value: unknown,
    ) {
      const { db } = await access(cookie, origin ?? '');
      const position = integer(value, 0, 10000);
      const result = await db.catalogAttribute.updateMany({
        where: { id, kind: 'size' },
        data: { position },
      });
      if (!result.count)
        throw new NotFoundException('El talle ya no está disponible.');
      return { updated: true };
    }

    @Delete('sizes/:id')
    async deleteSize(
      @Headers('cookie') cookie: string | undefined,
      @Headers('origin') origin: string | undefined,
      @Param('id') id: string,
    ) {
      const { db } = await access(cookie, origin ?? '');
      return db.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(98342)`;
        if (
          await tx.catalogVariant.findFirst({
            where: { sizeId: id },
            select: { id: true },
          })
        ) {
          throw new ConflictException(
            'Este talle está asociado a un producto y no se puede eliminar.',
          );
        }
        const result = await tx.catalogAttribute.deleteMany({
          where: { id, kind: 'size' },
        });
        if (!result.count)
          throw new NotFoundException('El talle ya no está disponible.');
        return { deleted: true };
      });
    }

    @Patch('colors/:id')
    async color(
      @Headers('cookie') cookie: string | undefined,
      @Headers('origin') origin: string | undefined,
      @Param('id') id: string,
      @Body('hex') hex: unknown,
    ) {
      const { db } = await access(cookie, origin ?? '');
      const result = await db.catalogAttribute.updateMany({
        where: { id, kind: 'color' },
        data: { hex: colorHex(hex) },
      });
      if (!result.count)
        throw new BadRequestException('El color ya no está disponible.');
      return { updated: true };
    }

    @Post('products')
    async create(
      @Headers('cookie') cookie: string | undefined,
      @Headers('origin') origin: string | undefined,
      @Body() body: unknown,
    ) {
      const { db } = await access(cookie, origin ?? '');
      const input = object(body);
      const name = string(input.name, 160);
      const code =
        string(input.code, 64, false).toUpperCase() ||
        `ART-${randomUUID().toUpperCase()}`;
      const priceCents = integer(input.priceCents, 1, 2000000000);
      const promotionalCents =
        input.promotionalCents == null
          ? null
          : integer(input.promotionalCents, 1, priceCents - 1);
      if (
        !Array.isArray(input.variants) ||
        input.variants.length < 1 ||
        input.variants.length > 300
      )
        throw new BadRequestException('Cargá entre 1 y 300 variantes.');
      const variants = input.variants.map(object).map((row, index) => ({
        sizeId: string(row.sizeId, 40),
        colorId: string(row.colorId, 40),
        patternId: row.patternId ? string(row.patternId, 40) : null,
        counted: integer(row.counted, 0, 1000000),
        sku: `${code}-${index + 1}`,
        priceCents:
          row.priceCents == null
            ? null
            : integer(row.priceCents, 1, 2000000000),
      }));
      if (
        variants.some(
          (row) => Boolean(row.patternId) !== Boolean(variants[0]?.patternId),
        )
      )
        throw new BadRequestException(
          'Elegí un estampado para todas las variantes del artículo estampado.',
        );
      return db
        .$transaction(async (tx) => {
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(98342)`;
          const values = await tx.catalogAttribute.findMany({
            select: { id: true, kind: true },
          });
          const kinds = new Map(values.map(({ id, kind }) => [id, kind]));
          const current =
            (await tx.stockPolicy.findUnique({ where: { id: 1 } })) ?? defaults;
          const combinations = new Set<string>();
          const rows = variants.map((row) => {
            if (
              kinds.get(row.sizeId) !== 'size' ||
              kinds.get(row.colorId) !== 'color' ||
              (row.patternId && kinds.get(row.patternId) !== 'pattern')
            )
              throw new BadRequestException(
                'Seleccioná talles, colores y estampados existentes.',
              );
            const combination = [row.sizeId, row.colorId, row.patternId].join(
              ':',
            );
            if (combinations.has(combination))
              throw new BadRequestException('Hay variantes repetidas.');
            combinations.add(combination);
            return {
              ...row,
              combination,
              reserve: calculateReserve(row.counted, current),
            };
          });
          return tx.catalogProduct.create({
            data: {
              code,
              name,
              priceCents,
              promotionalCents,
              category: string(input.category, 160, false),
              description: string(input.description, 5000, false),
              web: input.web === true,
              pos: input.pos === true,
              popular: input.popular === true,
              restocked: input.restocked === true,
              variants: { create: rows },
            },
          });
        })
        .catch((error: { code?: string }) => {
          if (error.code === 'P2002')
            throw new ConflictException(
              'El código de artículo o SKU ya existe.',
            );
          throw error;
        });
    }

    @Patch('variants/:id/count')
    async count(
      @Headers('cookie') cookie: string | undefined,
      @Headers('origin') origin: string | undefined,
      @Param('id') id: string,
      @Body('counted') value: unknown,
    ) {
      const { db } = await access(cookie, origin ?? '');
      const counted = integer(value, 0, 1000000);
      return db.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(98342)`;
        const current =
          (await tx.stockPolicy.findUnique({ where: { id: 1 } })) ?? defaults;
        const result = await tx.catalogVariant.updateMany({
          where: { id },
          data: { counted, reserve: calculateReserve(counted, current) },
        });
        if (!result.count)
          throw new BadRequestException('La variante ya no está disponible.');
        return { counted };
      });
    }

    @Post('stock-policy/preview')
    async preview(
      @Headers('cookie') cookie: string | undefined,
      @Headers('origin') origin: string | undefined,
      @Body() body: unknown,
    ) {
      const { db, actor } = await access(cookie, origin ?? '');
      if (!canManage(actor.email))
        throw new ForbiddenException(
          'Solo la cuenta dueña puede modificar el respaldo.',
        );
      const proposed = policy(body);
      const rows = await db.catalogVariant.findMany({
        select: { counted: true },
      });
      const physical = rows.reduce((sum, row) => sum + row.counted, 0);
      const reserve = rows.reduce(
        (sum, row) => sum + calculateReserve(row.counted, proposed),
        0,
      );
      return { physical, reserve, available: physical - reserve };
    }

    @Patch('stock-policy')
    async apply(
      @Headers('cookie') cookie: string | undefined,
      @Headers('origin') origin: string | undefined,
      @Body() body: unknown,
    ) {
      const { db, actor } = await access(cookie, origin ?? '');
      if (!canManage(actor.email))
        throw new ForbiddenException(
          'Solo la cuenta dueña puede modificar el respaldo.',
        );
      const proposed = policy(body);
      return db.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(98342)`;
        const value = await tx.stockPolicy.upsert({
          where: { id: 1 },
          create: { id: 1, ...proposed },
          update: proposed,
        });
        const percent = proposed.enabled ? proposed.percentage : 0;
        await tx.$executeRaw`UPDATE "CatalogVariant" SET "reserve" = ("counted" * ${percent}::integer) / 100`;
        return value;
      });
    }
  }
  return CatalogController;
}
