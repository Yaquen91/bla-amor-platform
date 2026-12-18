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
  Query,
} from '@nestjs/common';
import { importProducts } from './catalog-import.js';
import { randomUUID } from 'node:crypto';
import type { Prisma, PrismaClient } from './generated/prisma/client.js';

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
function patternThumbnail(value: unknown) {
  const image = string(value, 93400);
  if (
    image &&
    !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(image)
  )
    throw new BadRequestException('Elegí una imagen PNG, JPG o WebP.');
  if (
    image &&
    Buffer.from(image.slice(image.indexOf(',') + 1), 'base64').length > 70000
  )
    throw new BadRequestException('La miniatura debe pesar como máximo 70 KB.');
  return image;
}
const kindNames = ['size', 'color', 'pattern'];

type GalleryPhoto = {
  src: string;
  colorId: string | null;
  patternId: string | null;
  cover: boolean;
  collage?: ReturnType<typeof collageRecipe>;
};

function collageZoom(value: unknown) {
  if (value === undefined) return 1;
  if (
    typeof value !== 'number' ||
    !Number.isFinite(value) ||
    value < 0.25 ||
    value > 2
  )
    throw new BadRequestException(
      'El zoom del collage está fuera del rango permitido.',
    );
  return value;
}

function collageRecipe(value: unknown) {
  const input = object(value);
  const layout = string(input.layout, 24);
  const panelCounts = {
    '2': 2,
    '2-1': 3,
    'stack-right': 3,
    '2-2': 4,
    '2-3': 5,
    '3-2': 5,
    'featured-five': 5,
    '3-3': 6,
    '3-4': 7,
    '4-3': 7,
    '4-4': 8,
    '3-3-2': 8,
  };
  if (
    !Object.hasOwn(panelCounts, layout) ||
    !Array.isArray(input.panels) ||
    input.panels.length !== panelCounts[layout as keyof typeof panelCounts]
  )
    throw new BadRequestException(
      'La distribución del collage no coincide con sus fotos.',
    );
  const coordinate = (value: unknown) => {
    if (
      typeof value !== 'number' ||
      !Number.isFinite(value) ||
      value < 0 ||
      value > 1
    )
      throw new BadRequestException('Posición inválida en el collage.');
    return value;
  };
  const label = (value: unknown, max: number) => {
    const item = object(value);
    return {
      text: string(item.text, max, false),
      textSize: integer(item.textSize ?? 100, 60, 160),
      lines: integer(item.lines ?? 1, 1, 2),
      x: coordinate(item.x),
      y: coordinate(item.y),
    };
  };
  return {
    layout,
    title: label(input.title, 42),
    panels: input.panels.map(object).map((item) => {
      const src = string(item.src, 40000);
      if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(src))
        throw new BadRequestException('Foto inválida en el collage.');
      return {
        src,
        x: coordinate(item.x),
        y: coordinate(item.y),
        label: label(item.label, 28),
        zoom: collageZoom(item.zoom),
        fit: item.fit === true,
      };
    }),
  };
}
function productGallery(
  value: unknown,
  variants: { colorId: string; patternId: string | null }[],
) {
  if (value == null) return [];
  if (!Array.isArray(value) || value.length > 16)
    throw new BadRequestException('Cargá hasta 16 imágenes.');
  const covers = new Set<string>();
  return value.map(object).map((row): GalleryPhoto => {
    const src = string(row.src, 200000);
    if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(src))
      throw new BadRequestException('Formato de imagen inválido.');
    const colorId = row.colorId ? string(row.colorId, 40) : null;
    const patternId = row.patternId ? string(row.patternId, 40) : null;
    if (
      (colorId || patternId) &&
      !variants.some(
        (variant) =>
          (!colorId || variant.colorId === colorId) &&
          (!patternId || variant.patternId === patternId),
      )
    )
      throw new BadRequestException(
        'Cada foto debe corresponder a una variante del producto.',
      );
    const cover = row.cover === true;
    const group = [colorId, patternId].join(':');
    if (cover && covers.has(group))
      throw new BadRequestException('Elegí una portada por grupo de imágenes.');
    if (cover) covers.add(group);
    return {
      src,
      colorId,
      patternId,
      cover,
      ...(row.collage ? { collage: collageRecipe(row.collage) } : {}),
    };
  });
}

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
      const [attributes, categories, stockPolicy] = await db.$transaction(
        [
          db.catalogAttribute.findMany({
            orderBy: [{ position: 'asc' }, { name: 'asc' }],
          }),
          db.catalogCategory.findMany({
            orderBy: [{ name: 'asc' }, { id: 'asc' }],
          }),
          db.stockPolicy.findUnique({ where: { id: 1 } }),
        ],
        { isolationLevel: 'RepeatableRead' },
      );
      return {
        attributes,
        categories,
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
      const image = kind === 'pattern' ? patternThumbnail(input.image) : null;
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

    @Patch('patterns/:id')
    async updatePattern(
      @Headers('cookie') cookie: string | undefined,
      @Headers('origin') origin: string | undefined,
      @Param('id') id: string,
      @Body() body: unknown,
    ) {
      const { db } = await access(cookie, origin ?? '');
      const input = object(body);
      const name = string(input.name, 80).toLocaleUpperCase('es-AR');
      const image =
        input.image === undefined ? undefined : patternThumbnail(input.image);
      return db.catalogAttribute
        .update({
          where: { id, kind: 'pattern' },
          data: { name, image },
        })
        .catch((error: { code?: string }) => {
          if (error.code === 'P2002')
            throw new ConflictException(
              'Ya existe un estampado con ese nombre.',
            );
          if (error.code === 'P2025')
            throw new NotFoundException('El estampado ya no está disponible.');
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

    @Get('products')
    async products(
      @Headers('cookie') cookie: string | undefined,
      @Query('page') requested: string | undefined,
      @Query('q') q: string | undefined,
      @Query('category') category: string | undefined,
      @Query('channel') channel: string | undefined,
    ) {
      const { db } = await access(cookie);
      const search = string(q, 160, false);
      const where: Prisma.CatalogProductWhereInput = {
        archived: channel === 'archived',
        ...(channel === 'web'
          ? { web: true }
          : channel === 'pos'
            ? { pos: true }
            : channel === 'hidden'
              ? { web: false, pos: false }
              : {}),
        ...(category
          ? {
              classification: {
                OR: [{ id: category }, { parentId: category }],
              },
            }
          : {}),
        ...(search
          ? {
              OR: [
                { name: { contains: search, mode: 'insensitive' } },
                { code: { contains: search, mode: 'insensitive' } },
                {
                  variants: {
                    some: { sku: { contains: search, mode: 'insensitive' } },
                  },
                },
              ],
            }
          : {}),
      };
      return db.$transaction(
        async (tx) => {
          const total = await tx.catalogProduct.count({ where });
          const page = Math.min(
            Math.max(1, Math.trunc(Number(requested)) || 1),
            Math.max(1, Math.ceil(total / 25)),
          );
          const products = await tx.catalogProduct.findMany({
            where,
            orderBy: [{ name: 'asc' }, { id: 'asc' }],
            skip: (page - 1) * 25,
            take: 25,
            include: {
              classification: { include: { parent: true } },
              variants: {
                select: { counted: true, reserve: true, posReserved: true },
              },
            },
          });
          return {
            total,
            page,
            products: products.map(({ gallery, variants, ...product }) => ({
              ...product,
              thumbnail: (gallery as GalleryPhoto[]).find(
                (photo) => photo.cover && !photo.colorId && !photo.patternId,
              )?.src,
              variants: variants.length,
              available: variants.reduce(
                (sum, row) => sum + row.counted - row.reserve - row.posReserved,
                0,
              ),
            })),
          };
        },
        { isolationLevel: 'RepeatableRead' },
      );
    }

    @Get('products/:id')
    async product(
      @Headers('cookie') cookie: string | undefined,
      @Param('id') id: string,
    ) {
      const { db } = await access(cookie);
      const product = await db.catalogProduct.findUnique({
        where: { id },
        include: { variants: { orderBy: { sku: 'asc' } } },
      });
      if (!product) throw new NotFoundException('El producto ya no existe.');
      return product;
    }

    @Post('categories')
    async category(
      @Headers('cookie') cookie: string | undefined,
      @Headers('origin') origin: string | undefined,
      @Body() body: unknown,
    ) {
      return this.saveCategory(cookie, origin, body);
    }

    @Patch('categories/:id')
    async editCategory(
      @Headers('cookie') cookie: string | undefined,
      @Headers('origin') origin: string | undefined,
      @Body() body: unknown,
      @Param('id') id: string,
    ) {
      return this.saveCategory(cookie, origin, body, id);
    }

    @Delete('categories/:id')
    async deleteCategory(
      @Headers('cookie') cookie: string | undefined,
      @Headers('origin') origin: string | undefined,
      @Param('id') id: string,
    ) {
      const { db } = await access(cookie, origin ?? '');
      return db.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(98342)`;
        const children = await tx.catalogCategory.findMany({
          where: { parentId: id },
          select: { id: true },
        });
        const products = await tx.catalogProduct.findMany({
          where: {
            classificationId: {
              in: [id, ...children.map((child) => child.id)],
            },
          },
          select: { id: true, name: true, code: true },
          orderBy: [{ name: 'asc' }, { code: 'asc' }],
        });
        if (products.length) {
          const message = children.length
            ? 'Hay productos asignados a esta categoría o a sus subcategorías. Reasignalos y mové o eliminá las subcategorías antes de volver a intentar.'
            : 'Hay productos asignados a esta categoría. Reasignalos antes de volver a intentar.';
          throw new ConflictException({ message, products });
        }
        if (children.length)
          throw new ConflictException(
            'Mové o eliminá las subcategorías antes de eliminar esta categoría.',
          );
        const result = await tx.catalogCategory.deleteMany({ where: { id } });
        if (!result.count)
          throw new NotFoundException('La categoría ya no está disponible.');
        return { deleted: true };
      });
    }

    private async saveCategory(
      cookie: string | undefined,
      origin: string | undefined,
      body: unknown,
      id?: string,
    ) {
      const { db } = await access(cookie, origin ?? '');
      const input = object(body);
      const name = string(input.name, 100);
      const parentId = input.parentId ? string(input.parentId, 40) : null;
      return db.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(98342)`;
        if (
          parentId &&
          (parentId === id ||
            !(await tx.catalogCategory.findFirst({
              where: { id: parentId, parentId: null },
            })))
        )
          throw new BadRequestException(
            'Elegí una categoría principal válida.',
          );
        if (id && !(await tx.catalogCategory.findUnique({ where: { id } })))
          throw new NotFoundException();
        if (
          id &&
          parentId &&
          (await tx.catalogCategory.count({ where: { parentId: id } }))
        )
          throw new ConflictException('Esta categoría tiene subcategorías.');
        if (
          await tx.catalogCategory.findFirst({
            where: {
              parentId,
              name: { equals: name, mode: 'insensitive' },
              ...(id ? { id: { not: id } } : {}),
            },
          })
        )
          throw new ConflictException(
            'Ese nombre ya existe dentro de esa categoría.',
          );
        return id
          ? tx.catalogCategory.update({
              where: { id },
              data: { name, parentId },
            })
          : tx.catalogCategory.create({ data: { name, parentId } });
      });
    }

    @Patch('products/:id')
    async editProduct(
      @Headers('cookie') cookie: string | undefined,
      @Headers('origin') origin: string | undefined,
      @Param('id') id: string,
      @Body() body: unknown,
    ) {
      return this.saveProduct(cookie, origin, body, id);
    }

    @Post('products/:id/archive')
    async archive(
      @Headers('cookie') cookie: string | undefined,
      @Headers('origin') origin: string | undefined,
      @Param('id') id: string,
    ) {
      const { db } = await access(cookie, origin ?? '');
      return db.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(98342)`;
        const result = await tx.catalogProduct.updateMany({
          where: { id },
          data: { archived: true, web: false, pos: false },
        });
        if (!result.count) throw new NotFoundException();
        return { archived: true };
      });
    }

    @Delete('products/:id')
    async deleteProduct(
      @Headers('cookie') cookie: string | undefined,
      @Headers('origin') origin: string | undefined,
      @Param('id') id: string,
    ) {
      const { db } = await access(cookie, origin ?? '');
      return db.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(98342)`;
        const product = await tx.catalogProduct.findUnique({ where: { id } });
        if (!product) throw new NotFoundException();
        if (product.hasHistory)
          throw new ConflictException(
            'El producto tiene ajustes de stock. Podés archivarlo.',
          );
        await tx.catalogProduct.delete({ where: { id } });
        return { deleted: true };
      });
    }

    @Post('products/import/:mode')
    async importWorkbook(
      @Headers('cookie') cookie: string | undefined,
      @Headers('origin') origin: string | undefined,
      @Param('mode') mode: string,
      @Body() body: unknown,
    ) {
      const { db } = await access(cookie, origin ?? '');
      if (mode !== 'preview' && mode !== 'commit')
        throw new NotFoundException();
      return importProducts(db, body, mode === 'commit', calculateReserve);
    }

    @Post('products')
    async create(
      @Headers('cookie') cookie: string | undefined,
      @Headers('origin') origin: string | undefined,
      @Body() body: unknown,
    ) {
      return this.saveProduct(cookie, origin, body);
    }

    private async saveProduct(
      cookie: string | undefined,
      origin: string | undefined,
      body: unknown,
      id?: string,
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
      const variants = input.variants.map(object).map((row) => ({
        sizeId: string(row.sizeId, 40),
        colorId: string(row.colorId, 40),
        patternId: row.patternId ? string(row.patternId, 40) : null,
        counted: row.counted == null ? null : integer(row.counted, 0, 1000000),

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
          const existing = id
            ? await tx.catalogProduct.findUnique({
                where: { id },
                include: { variants: true },
              })
            : null;
          if (id && !existing) throw new NotFoundException();
          const classificationId = input.classificationId
            ? string(input.classificationId, 40)
            : null;
          if (
            classificationId &&
            !(await tx.catalogCategory.findUnique({
              where: { id: classificationId },
            }))
          )
            throw new BadRequestException('Elegí una categoría existente.');
          const gallery = productGallery(input.gallery, variants);
          if (
            input.web === true &&
            !gallery.some(
              (photo) => photo.cover && !photo.colorId && !photo.patternId,
            )
          )
            throw new BadRequestException(
              'Elegí una portada general para publicar en la web.',
            );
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
            const previous = existing?.variants.find(
              (variant) => variant.combination === combination,
            );
            const counted = row.counted ?? previous?.counted;
            if (counted == null)
              throw new BadRequestException(
                'Ingresá un conteo para cada variante nueva.',
              );
            const reserve =
              row.counted === null && previous
                ? previous.reserve
                : calculateReserve(counted, current);
            if (reserve + (previous?.posReserved ?? 0) > counted)
              throw new ConflictException(
                'El conteo no alcanza para las reservas vigentes de la variante.',
              );
            return { ...row, combination, counted, previous, reserve };
          });
          const data = {
            code,
            name,
            priceCents,
            promotionalCents,
            classificationId,
            gallery,
            category: classificationId ? '' : (existing?.category ?? ''),
            description: string(input.description, 5000, false),
            web: input.web === true && !existing?.archived,
            pos: input.pos === true && !existing?.archived,
            popular: input.popular === true,
            restocked: input.restocked === true,
          };
          if (
            existing &&
            existing.variants.some(
              (row) =>
                !combinations.has(row.combination) &&
                (row.counted > 0 || existing.hasHistory),
            )
          )
            throw new ConflictException(
              'Las variantes con stock o historial deben conservarse.',
            );
          const hasHistory =
            existing?.hasHistory ||
            rows.some(
              (row) => row.previous && row.previous.counted !== row.counted,
            );
          const product = existing
            ? await tx.catalogProduct.update({
                where: { id: existing.id },
                data: { ...data, hasHistory },
              })
            : await tx.catalogProduct.create({ data });
          await tx.catalogVariant.deleteMany({
            where: {
              productId: product.id,
              combination: { notIn: [...combinations] },
            },
          });
          for (const [index, { previous, ...row }] of rows.entries()) {
            if (previous)
              await tx.catalogVariant.update({
                where: { id: previous.id },
                data: row,
              });
            else
              await tx.catalogVariant.create({
                data: {
                  ...row,
                  productId: product.id,
                  sku: existing
                    ? code + '-' + randomUUID().slice(0, 12).toUpperCase()
                    : code + '-' + (index + 1),
                },
              });
          }
          return product;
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
          where: {
            id,
            posReserved: { lte: counted - calculateReserve(counted, current) },
          },
          data: { counted, reserve: calculateReserve(counted, current) },
        });
        if (!result.count)
          throw new BadRequestException(
            'La variante ya no está disponible o el conteo no alcanza para las reservas vigentes.',
          );
        await tx.catalogProduct.updateMany({
          where: { variants: { some: { id } } },
          data: { hasHistory: true },
        });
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
        select: { counted: true, posReserved: true },
      });
      const physical = rows.reduce((sum, row) => sum + row.counted, 0);
      const reserve = rows.reduce(
        (sum, row) => sum + calculateReserve(row.counted, proposed),
        0,
      );
      const reservedPos = rows.reduce((sum, row) => sum + row.posReserved, 0);
      return { physical, reserve, available: physical - reserve - reservedPos };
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
        const [conflict] = await tx.$queryRaw<
          { id: string }[]
        >`SELECT id FROM "CatalogVariant" WHERE ("counted" * ${percent}::integer) / 100 + "posReserved" > "counted" LIMIT 1`;
        if (conflict)
          throw new ConflictException(
            'El porcentaje supera el stock disponible de variantes reservadas en POS.',
          );
        await tx.$executeRaw`UPDATE "CatalogVariant" SET "reserve" = ("counted" * ${percent}::integer) / 100`;
        return value;
      });
    }
  }
  return CatalogController;
}
