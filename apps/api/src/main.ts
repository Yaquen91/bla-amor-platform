import type { NestExpressApplication } from '@nestjs/platform-express';
import 'reflect-metadata';
import {
  Controller,
  Delete,
  Param,
  Query,
  StreamableFile,
  NotFoundException,
  Patch,
  Post,
  Body,
  HttpCode,
  HttpException,
  BadRequestException,
  Get,
  Headers,
  UnauthorizedException,
  ForbiddenException,
  Module,
  ServiceUnavailableException,
} from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ApiOkResponse, DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { foundationRoute, type FoundationStatus } from '@bla-amor/contracts';
import { config } from 'dotenv';
import { resolve } from 'node:path';
import { toNodeHandler } from 'better-auth/node';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createIdentity } from './identity.js';
import { createWebCheckoutController } from './web-checkout.js';
import { createDatabase } from './database.js';
import { createSalesController } from './sales.js';
import { createCatalogController } from './catalog.js';
import {
  profileFields,
  profileInput,
  staffRoles,
  writeStaff,
} from './staff.js';

config({ path: resolve(import.meta.dirname, '../../../.env'), quiet: true });
const db = process.env.DATABASE_URL
  ? createDatabase(process.env.DATABASE_URL)
  : undefined;

const defaults =
  'http://localhost:3000,http://localhost:5173,http://localhost:5174,http://127.0.0.1:3000,http://127.0.0.1:5173,http://127.0.0.1:5174';
const origins = (process.env.WEB_ORIGINS || defaults)
  .split(',')
  .map((value) => value.trim());
const identity =
  db && process.env.AUTH_SECRET
    ? createIdentity(
        db,
        process.env.AUTH_SECRET,
        process.env.AUTH_BASE_URL || 'http://127.0.0.1:3001',
        origins,
      )
    : undefined;

function canAuthorizeDemoDelivery(email: string) {
  const approved = [
    process.env.DEMO_DELIVERY_OWNER_EMAIL,
    ...(process.env.DEMO_DELIVERY_DELEGATE_EMAILS ?? '').split(','),
  ];
  return (
    process.env.NODE_ENV !== 'production' &&
    approved.some(
      (entry) => entry?.trim().toLowerCase() === email.toLowerCase(),
    )
  );
}

async function activeSession(cookie?: string) {
  if (!identity || !db) throw new ServiceUnavailableException();
  const session = await identity.api.getSession({
    headers: new globalThis.Headers(cookie ? { cookie } : {}),
  });
  if (!session) throw new UnauthorizedException();
  const user = await db.user.findUnique({ where: { id: session.user.id } });
  if (!user || user.blocked || user.deletedAt)
    throw new UnauthorizedException();
  return { user };
}

@Controller('admin/staff')
class StaffController {
  private async authorize(cookie?: string, origin?: string) {
    if (process.env.NODE_ENV === 'production') throw new ForbiddenException();
    if (origin !== undefined && !origins.includes(origin))
      throw new ForbiddenException();
    const { user } = await activeSession(cookie);
    if (user.role !== 'administrator') throw new ForbiddenException();
    if (!db || !identity) throw new ServiceUnavailableException();
    return { db, identity, user };
  }

  @Get()
  async list(@Headers('cookie') cookie?: string) {
    const { db, user } = await this.authorize(cookie);
    const profiles = await db.user.findMany({
      where: { deletedAt: null, role: { in: [...staffRoles] } },
      select: profileFields,
      orderBy: { createdAt: 'asc' },
    });
    return { actorId: user.id, profiles };
  }

  @Post()
  async create(
    @Headers('cookie') cookie: string | undefined,
    @Headers('origin') origin: string | undefined,
    @Body() body: Record<string, unknown>,
  ) {
    const { db, identity, user } = await this.authorize(cookie, origin ?? '');
    const { profile, password } = profileInput(body ?? {}, true);
    const hash = await (await identity.$context).password.hash(password);
    return writeStaff(db, user.id, undefined, { profile, hash });
  }

  @Patch(':id')
  async edit(
    @Headers('cookie') cookie: string | undefined,
    @Headers('origin') origin: string | undefined,
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
  ) {
    const { db, identity, user } = await this.authorize(cookie, origin ?? '');
    if (typeof body?.blocked === 'boolean')
      return writeStaff(db, user.id, id, { blocked: body.blocked });
    const { profile, password } = profileInput(body ?? {}, false);
    const hash = password
      ? await (await identity.$context).password.hash(password)
      : undefined;
    return writeStaff(db, user.id, id, { profile, hash });
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(
    @Headers('cookie') cookie: string | undefined,
    @Headers('origin') origin: string | undefined,
    @Param('id') id: string,
  ) {
    const { db, user } = await this.authorize(cookie, origin ?? '');
    await writeStaff(db, user.id, id, { remove: true });
  }
}

@Controller('admin')
class AdminController {
  private verificationWindow = { expires: 0, attempts: 0 };

  @Post('verify-stock-password')
  @HttpCode(204)
  async verifyStockPassword(
    @Headers('cookie') cookie: string | undefined,
    @Headers('origin') origin: string | undefined,
    @Body('password') password: unknown,
  ) {
    if (!origin || !origins.includes(origin)) throw new ForbiddenException();
    if (!identity) throw new ServiceUnavailableException();
    const headers = new globalThis.Headers(cookie ? { cookie } : {});
    const current = await activeSession(cookie);

    if (current.user.role !== 'administrator') throw new ForbiddenException();
    if (typeof password !== 'string' || !password || password.length > 128)
      throw new BadRequestException();
    const now = Date.now();
    if (this.verificationWindow.expires <= now) {
      this.verificationWindow = { expires: now + 60_000, attempts: 0 };
    }
    if (this.verificationWindow.attempts >= 5)
      throw new HttpException('Too many attempts', 429);
    this.verificationWindow.attempts += 1;
    const response = await identity.api.verifyPassword({
      body: { password },
      headers,
      asResponse: true,
    });
    if (response.status === 400) throw new ForbiddenException();
    if (response.status === 401) throw new UnauthorizedException();
    if (!response.ok) throw new ServiceUnavailableException();
  }

  @Post('demo-delivery-authorization')
  async authorizeDemoDelivery(
    @Headers('cookie') cookie: string | undefined,
    @Headers('origin') origin: string | undefined,
    @Body('reason') reason: unknown,
  ) {
    if (!origin || !origins.includes(origin)) throw new ForbiddenException();
    if (!identity) throw new ServiceUnavailableException();
    const current = await activeSession(cookie);
    if (
      current.user.role !== 'administrator' ||
      !canAuthorizeDemoDelivery(current.user.email)
    ) {
      throw new ForbiddenException();
    }
    if (typeof reason !== 'string' || !reason.trim() || reason.length > 300)
      throw new BadRequestException();
    return {
      actor: current.user.email,
      at: new Date().toISOString(),
      reason: reason.trim(),
    };
  }

  @Get('me')
  async me(@Headers('cookie') cookie?: string) {
    if (!identity)
      throw new ServiceUnavailableException('Identity not configured');
    const current = await activeSession(cookie);
    if (current.user.role !== 'administrator') throw new ForbiddenException();
    return {
      id: current.user.id,
      email: current.user.email,
      role: 'administrator',
      canAuthorizeDelivery: canAuthorizeDemoDelivery(current.user.email),
    };
  }
}

@Controller('staff')
class OperationsController {
  @Get('me')
  async me(@Headers('cookie') cookie?: string) {
    if (!identity) throw new ServiceUnavailableException();
    const current = await activeSession(cookie);
    const { id, email, role } = current.user;
    if (role !== 'pos' && role !== 'control' && role !== 'stock')
      throw new ForbiddenException();
    return { id, email, role };
  }
}

@Controller('cashier')
class CashierController {
  @Get('me')
  async me(@Headers('cookie') cookie?: string) {
    if (!identity) throw new ServiceUnavailableException();
    const current = await activeSession(cookie);
    if (current.user.role !== 'cashier') throw new ForbiddenException();
    return { id: current.user.id, email: current.user.email, role: 'cashier' };
  }
}

@Controller()
class FoundationController {
  @Get('health')
  health() {
    return { status: 'ok' };
  }

  @Get('ready')
  async ready() {
    try {
      if (!db) throw new Error('DATABASE_URL missing');
      await db.foundationCounter.count();
      return { status: 'ready' };
    } catch {
      throw new ServiceUnavailableException('Database not ready');
    }
  }

  @Get(foundationRoute)
  @ApiOkResponse({
    schema: {
      type: 'object',
      required: ['service', 'stage'],
      properties: {
        service: { type: 'string', enum: ['bla-amor-api'] },
        stage: { type: 'string', enum: ['foundation'] },
      },
    },
  })
  status(): FoundationStatus {
    return { service: 'bla-amor-api', stage: 'foundation' };
  }
}

const CatalogController = createCatalogController(
  db,
  async (cookie) => {
    const { user } = await activeSession(cookie);
    if (user.role !== 'administrator') throw new ForbiddenException();
    return user;
  },
  origins,
);

@Controller('catalog/products')
class StoreProductController {
  @Get()
  async list(@Query() query: Record<string, unknown>) {
    if (!db || process.env.NODE_ENV === 'production')
      throw new NotFoundException();
    const text = (key: string) =>
      typeof query[key] === 'string' ? query[key].trim() : '';
    const term = text('q').slice(0, 100);
    const category = text('categoria').slice(0, 100);
    const min = Number(text('desde'));
    const max = Number(text('hasta') || Infinity);
    const pageSize = 12;
    const [products, categories] = await db.$transaction([
      db.catalogProduct.findMany({
        where: {
          web: true,
          archived: false,
          ...(category && {
            OR: [
              { classificationId: category },
              { classification: { parentId: category } },
            ],
          }),
          ...(term && { name: { contains: term, mode: 'insensitive' } }),
        },
        select: {
          id: true,
          name: true,
          description: true,
          classificationId: true,
          priceCents: true,
          promotionalCents: true,
          popular: true,
          restocked: true,
          variants: {
            select: {
              counted: true,
              reserve: true,
              posReserved: true,
              priceCents: true,
            },
          },
        },
        orderBy: [
          { popular: 'desc' },
          { restocked: 'desc' },
          { name: 'asc' },
          { id: 'asc' },
        ],
      }),
      db.catalogCategory.findMany({
        where: {
          OR: [
            { products: { some: { web: true, archived: false } } },
            {
              children: {
                some: { products: { some: { web: true, archived: false } } },
              },
            },
          ],
        },
        select: { id: true, name: true, parentId: true },
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
      }),
    ]);
    const results = products
      .map(({ variants, ...product }) => {
        const available = variants.filter(
          (variant) => variant.counted > variant.reserve + variant.posReserved,
        );
        const priced = available.length ? available : variants;
        const best = priced.reduce<
          { cents: number; baseCents: number } | undefined
        >((lowest, variant) => {
          const baseCents = variant.priceCents ?? product.priceCents;
          const cents =
            variant.priceCents ?? product.promotionalCents ?? baseCents;
          return !lowest || cents < lowest.cents
            ? { cents, baseCents }
            : lowest;
        }, undefined) ?? {
          cents: product.promotionalCents ?? product.priceCents,
          baseCents: product.priceCents,
        };
        return { ...product, ...best, available: available.length > 0 };
      })
      .filter(
        ({ cents, popular }) =>
          (text('destacados') !== '1' || popular) &&
          cents >= min * 100 &&
          cents <= max * 100,
      );
    const sort = text('orden');
    if (sort === 'precio-asc' || sort === 'precio-desc') {
      results.sort(
        (a, b) => (a.cents - b.cents) * (sort === 'precio-asc' ? 1 : -1),
      );
    }
    if (sort === 'nombre')
      results.sort((a, b) => a.name.localeCompare(b.name, 'es-AR'));
    const page = Math.max(
      1,
      Math.min(
        Math.ceil(results.length / pageSize),
        Math.trunc(Number(text('pagina'))) || 1,
      ),
    );
    return {
      categories,
      total: results.length,
      page,
      pageSize,
      products: results.slice((page - 1) * pageSize, page * pageSize),
    };
  }

  @Get('availability')
  async availability(@Query('ids') ids?: string) {
    if (!db || process.env.NODE_ENV === 'production')
      throw new NotFoundException();
    if (typeof ids !== 'string' || ids.length > 4000)
      throw new BadRequestException();
    const keys = [
      ...new Set(ids.split(',').filter((id) => id && id.length <= 40)),
    ];
    if (keys.length > 50) throw new BadRequestException();
    const variants = await db.catalogVariant.findMany({
      where: { id: { in: keys }, product: { web: true, archived: false } },
      select: {
        id: true,
        counted: true,
        reserve: true,
        posReserved: true,
        priceCents: true,
        product: { select: { priceCents: true, promotionalCents: true } },
      },
    });
    return variants.map(
      ({ id, counted, reserve, posReserved, priceCents, product }) => ({
        id,
        quantity: Math.max(0, counted - reserve - posReserved),
        cents: priceCents ?? product.promotionalCents ?? product.priceCents,
      }),
    );
  }

  @Get(':id/cover')
  async cover(@Param('id') id: string) {
    if (!db || process.env.NODE_ENV === 'production')
      throw new NotFoundException();
    const product = await db.catalogProduct.findFirst({
      where: { id, web: true, archived: false },
      select: { gallery: true },
    });
    const gallery = Array.isArray(product?.gallery)
      ? (product.gallery as {
          src?: string;
          cover?: boolean;
          colorId?: string;
          patternId?: string;
        }[])
      : [];
    const photo =
      gallery.find((item) => item?.cover && !item.colorId && !item.patternId) ??
      gallery.find((item) => item?.cover) ??
      gallery.find((item) => item?.src);
    const match =
      /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+=*)$/.exec(
        photo?.src ?? '',
      );
    if (!match) throw new NotFoundException();
    return new StreamableFile(Buffer.from(match[2]!, 'base64'), {
      type: match[1],
    });
  }

  @Get(':id')
  async product(@Param('id') id: string) {
    if (!db || process.env.NODE_ENV === 'production')
      throw new NotFoundException();
    const product = await db.catalogProduct.findFirst({
      where: { id, web: true, archived: false },
      select: {
        gallery: true,
        name: true,
        description: true,
        classificationId: true,
        priceCents: true,
        promotionalCents: true,
        variants: {
          select: {
            id: true,
            sizeId: true,
            patternId: true,
            colorId: true,
            counted: true,
            reserve: true,
            posReserved: true,
            priceCents: true,
          },
        },
      },
    });
    if (!product) throw new NotFoundException();
    const ids = product.variants.flatMap(({ sizeId, colorId, patternId }) =>
      patternId ? [sizeId, colorId, patternId] : [sizeId, colorId],
    );
    const attributes = await db.catalogAttribute.findMany({
      where: { id: { in: ids } },
      orderBy: [{ position: 'asc' }, { name: 'asc' }],
      select: { id: true, kind: true, name: true, hex: true, image: true },
    });
    return {
      ...product,
      gallery: Array.isArray(product.gallery)
        ? product.gallery.map((item) => {
            const photo = item as {
              src: string;
              colorId: string | null;
              patternId: string | null;
              cover: boolean;
            };
            return {
              src: photo.src,
              colorId: photo.colorId,
              patternId: photo.patternId,
              cover: photo.cover,
            };
          })
        : [],
      attributes,
      variants: product.variants.map(
        ({ counted, reserve, posReserved, ...variant }) => ({
          ...variant,
          available: counted > reserve + posReserved,
          quantity: Math.max(0, counted - reserve - posReserved),
        }),
      ),
    };
  }
}

const SalesController = createSalesController(db, activeSession, origins);

const WebCheckoutController = createWebCheckoutController(db, async (cookie) => {
  const { user } = await activeSession(cookie);
  if (user.role !== 'administrator') throw new ForbiddenException();
});

@Module({
  controllers: [
    WebCheckoutController,
    SalesController,
    CatalogController,
    StoreProductController,
    StaffController,
    FoundationController,
    AdminController,
    CashierController,
    OperationsController,
  ],
})
class FoundationModule {}

async function bootstrap() {
  const app =
    await NestFactory.create<NestExpressApplication>(FoundationModule);

  app.enableCors({ origin: origins, credentials: true });
  if (identity) {
    const handler = toNodeHandler(identity);
    app.use((req: IncomingMessage, res: ServerResponse, next: () => void) => {
      const path = req.url?.split('?')[0];
      if (!path?.startsWith('/api/auth/')) return next();
      if (
        req.method !== 'POST' ||
        !['/api/auth/sign-in/email', '/api/auth/sign-out'].includes(path)
      ) {
        res.statusCode = 404;
        res.end();
        return;
      }
      void handler(req, res);
    });
  }
  app.useBodyParser('json', { limit: '4mb' });
  const swagger = new DocumentBuilder()
    .setTitle('Bla+Amor Platform')
    .setVersion('0.1.0')
    .build();
  SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, swagger));
  await app.listen(Number(process.env.API_PORT || 3001), '127.0.0.1');
}

void bootstrap();
