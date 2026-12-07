import { BadRequestException, ConflictException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { PrismaClient } from './generated/prisma/client.js';
import { calculateReserve } from './catalog.js';

type Cell = string | number | boolean | null;

function rows(value: unknown, limit: number, width: number): Cell[][] {
  if (
    !Array.isArray(value) ||
    value.length > limit ||
    value.some(
      (row) =>
        !Array.isArray(row) ||
        row.length !== width ||
        row.some(
          (cell) =>
            cell !== null &&
            !['string', 'number', 'boolean'].includes(typeof cell),
        ),
    )
  )
    throw new BadRequestException(
      'Revisá el formato y la cantidad de filas del Excel.',
    );
  return value as Cell[][];
}

const label = (value: Cell | undefined) => String(value ?? '').trim();
const key = (value: Cell | undefined) =>
  label(value).normalize('NFC').toUpperCase();
const codePattern = /^[A-Z0-9][A-Z0-9_-]{0,63}$/;
const cents = (value: Cell | undefined) => {
  const amount = typeof value === 'number' ? value : NaN;
  const rounded = Math.round(amount * 100);
  return rounded > 0 &&
    rounded <= 2000000000 &&
    Math.abs(amount * 100 - rounded) < 0.000001
    ? rounded
    : null;
};

export async function importProducts(
  db: PrismaClient,
  body: unknown,
  commit: boolean,
  reserve: typeof calculateReserve,
) {
  const input = (body ?? {}) as Record<string, unknown>;
  const products = rows(input.products, 2000, 6);
  const variants = rows(input.variants, 12000, 7);
  return db.$transaction(
    async (tx) => {
      if (commit) await tx.$executeRaw`SELECT pg_advisory_xact_lock(98342)`;
      const [categories, attributes, existing, stockPolicy] = await Promise.all(
        [
          tx.catalogCategory.findMany({ include: { parent: true } }),
          tx.catalogAttribute.findMany(),
          tx.catalogProduct.findMany({ select: { code: true } }),
          tx.stockPolicy.findUnique({ where: { id: 1 } }),
        ],
      );
      const categoriesByPath = new Map(
        categories.map((category) => [
          key(
            category.parent
              ? category.parent.name + ' / ' + category.name
              : category.name,
          ),
          category.id,
        ]),
      );
      const attributesByName = new Map(
        attributes.map((attribute) => [
          attribute.kind + ':' + key(attribute.name),
          attribute.id,
        ]),
      );
      const existingCodes = new Set(
        existing.map((product) => key(product.code)),
      );
      const issues: string[] = [];
      const skipped: string[] = [];
      const seen = new Set<string>();
      const newProducts = new Map<
        string,
        {
          id: string;
          code: string;
          name: string;
          classificationId: string;
          category: string;
          description: string;
          priceCents: number;
          pos: boolean;
          combinations: Set<string>;
          pattern?: boolean;
        }
      >();
      for (const [index, row] of products.entries()) {
        if (row.every((cell) => !label(cell))) continue;
        const [rawCode, rawName, category, price, rawPos, rawDescription] = row;
        const code = key(rawCode);
        const name = label(rawName);
        const description = label(rawDescription);
        const classificationId = categoriesByPath.get(key(category));
        const priceCents = cents(price);
        const posValue = key(rawPos);
        const prefix = 'Productos, fila ' + (index + 2) + '. ';
        if (existingCodes.has(code)) {
          if (!seen.has(code)) skipped.push(code);
          seen.add(code);
          continue;
        }
        if (seen.has(code)) {
          issues.push(prefix + 'Código repetido.');
          continue;
        }
        seen.add(code);
        if (
          !codePattern.test(code) ||
          !name ||
          name.length > 160 ||
          description.length > 5000 ||
          !classificationId ||
          priceCents === null ||
          !['', 'SÍ', 'SI', 'NO'].includes(posValue)
        ) {
          issues.push(
            prefix +
              'Revisá código, nombre, categoría, precio en pesos, POS (Sí o No) y descripción.',
          );
          continue;
        }
        newProducts.set(code, {
          id: randomUUID(),
          code,
          name,
          classificationId,
          category: '',
          description,
          priceCents,
          pos: posValue === 'SÍ' || posValue === 'SI',
          combinations: new Set(),
        });
      }

      const newVariants: {
        productId: string;
        sku: string;
        sizeId: string;
        colorId: string;
        patternId: string | null;
        combination: string;
        counted: number;
        reserve: number;
        priceCents: number | null;
      }[] = [];
      const skuRows = new Map<string, number>();
      for (const [index, row] of variants.entries()) {
        if (row.every((cell) => !label(cell))) continue;
        const [rawCode, size, color, pattern, stock, rawSku, price] = row;
        const code = key(rawCode);
        if (seen.has(code) && existingCodes.has(code)) continue;
        const product = newProducts.get(code);
        const prefix = 'Variantes, fila ' + (index + 2) + '. ';
        if (!product) {
          issues.push(
            prefix +
              'El código no corresponde a un producto válido de la hoja Productos.',
          );
          continue;
        }
        const sizeId = attributesByName.get('size:' + key(size));
        const colorId = attributesByName.get('color:' + key(color));
        const patternId = key(pattern)
          ? attributesByName.get('pattern:' + key(pattern))
          : null;
        const priceCents = label(price) ? cents(price) : null;
        const sku =
          key(rawSku) ||
          code + '-' + String(product.combinations.size + 1).padStart(3, '0');
        if (
          !sizeId ||
          !colorId ||
          patternId === undefined ||
          typeof stock !== 'number' ||
          !Number.isInteger(stock) ||
          stock < 0 ||
          stock > 1000000 ||
          (label(price) && priceCents === null) ||
          (label(rawSku) && !codePattern.test(sku))
        ) {
          issues.push(
            prefix + 'Revisá talle, color, estampado, stock, SKU y precio.',
          );
          continue;
        }
        const combination = [sizeId, colorId, patternId].join(':');
        if (
          product.combinations.has(combination) ||
          product.combinations.size >= 300 ||
          (product.pattern !== undefined &&
            product.pattern !== Boolean(patternId))
        ) {
          issues.push(
            prefix +
              'Variante repetida, límite de 300 superado o estampado inconsistente.',
          );
          continue;
        }
        product.combinations.add(combination);
        product.pattern = Boolean(patternId);
        if (skuRows.has(sku))
          issues.push(prefix + 'SKU repetido: ' + sku + '.');
        else skuRows.set(sku, index + 2);
        newVariants.push({
          productId: product.id,
          sku,
          sizeId,
          colorId,
          patternId,
          combination,
          counted: stock,
          reserve: reserve(
            stock,
            stockPolicy ?? { enabled: false, percentage: 20 },
          ),
          priceCents,
        });
      }
      for (const product of newProducts.values()) {
        if (!product.combinations.size)
          issues.push(product.code + '. Agregá al menos una variante.');
      }
      if (skuRows.size) {
        const collisions = await tx.catalogVariant.findMany({
          where: { sku: { in: [...skuRows.keys()] } },
          select: { sku: true },
        });
        for (const { sku } of collisions)
          issues.push(
            'Variantes, fila ' +
              skuRows.get(sku) +
              '. El SKU ya existe: ' +
              sku +
              '.',
          );
      }
      if (commit && issues.length)
        throw new ConflictException(
          'El archivo tiene errores. Volvé a revisar la vista previa.',
        );
      if (commit && newProducts.size) {
        await tx.catalogProduct.createMany({
          data: [...newProducts.values()].map(
            ({
              id,
              code,
              name,
              category,
              classificationId,
              description,
              priceCents,
              pos,
            }) => ({
              id,
              code,
              name,
              category,
              classificationId,
              description,
              priceCents,
              pos,
            }),
          ),
        });
        for (let offset = 0; offset < newVariants.length; offset += 2000)
          await tx.catalogVariant.createMany({
            data: newVariants.slice(offset, offset + 2000),
          });
      }
      return {
        products: [...newProducts.values()].map(
          ({ code, name, combinations }) => ({
            code,
            name,
            variants: combinations.size,
          }),
        ),
        skipped,
        issues,
        variants: newVariants.length,
      };
    },
    { timeout: 30000 },
  );
}
