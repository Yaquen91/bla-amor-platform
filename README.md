# Bla+Amor Platform

Plataforma mayorista independiente con storefront, backoffice, POS e inventario. Commerce Core propio aprobado en [ADR-001](docs/architecture-decision-record.md).

Etapa 00 aprobada. Este repositorio contiene el entorno y las pruebas de [Project Foundation](docs/project-foundation-plan.md).

- [Blueprint](docs/product-blueprint.md) y [decisiones pendientes](docs/decisiones-pendientes.md)
- [Arquitectura](docs/software-architecture.md) y [roadmap](docs/development-roadmap.md)
- [Estructura y entorno](docs/repository-structure.md), [reglas de ingeniería](docs/engineering-guidelines.md) y [pruebas](docs/testing-strategy.md)
- [Roadmap de diseño](docs/design-roadmap.md)

## Entorno local · Project Foundation

Requisitos: Node 24 (mínimo 24.15), pnpm 11.25, Docker con Compose V2 y un navegador Chromium para E2E. API y frontends escuchan en loopback.

1. Ejecutá `pnpm install --frozen-lockfile`.
2. Copiá `.env.example` a `.env`. Elegí una contraseña descartable local para `POSTGRES_PASSWORD` y usá el mismo valor, codificado para URL si corresponde, en `DATABASE_URL`: `postgresql://bla_dev:<password>@127.0.0.1:55432/bla_foundation`.
3. Ejecutá `docker compose up -d --wait` y después `pnpm db:deploy`.
4. Ejecutá `pnpm dev`. Tienda en http://127.0.0.1:3000, backoffice en :5173, POS en :5174 y API en :3001. Swagger en /docs, contrato JSON en /docs-json, proceso en /health y DB migrada en /ready. El botón de las tres apps consulta /foundation/status.
5. `docker compose down` detiene la DB y conserva el volumen.

La API y Prisma leen el .env raíz. Para personalizar la URL pública, definí NEXT_PUBLIC_API_BASE_URL en apps/storefront/.env.local y VITE_API_BASE_URL en el .env.local de cada app Vite, o exportalas antes de iniciar. Los valores por defecto apuntan a la API local. WEB_ORIGINS debe incluir los orígenes exactos usados. Si cambiás los puertos, ajustá también la configuración E2E.

## Verificaciones

- `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build` y `pnpm format:check`.
- `pnpm db:status` comprueba que la migración esté aplicada. Volvé a correr `pnpm db:deploy` para comprobar que no queda nada pendiente.
- Exportá FOUNDATION_DATABASE_URL con la URL de la base local dedicada bla_foundation. Ejecutá `pnpm test:db`. Usa dos conexiones independientes, filas sintéticas únicas y limpia esas filas.
- Instalá Chromium para Playwright con `pnpm exec playwright install chromium`, o exportá FOUNDATION_BROWSER=chrome si Chrome está disponible. Detené los procesos manuales que usen esos puertos, mantené la base migrada y ejecutá `pnpm build` y después `pnpm test:e2e`.

Migraciones versionadas y aplicadas con `migrate deploy`. El ensayo de persistencia utiliza un contador y un registro de operación ficticios. Las correcciones de esquema posteriores se escriben hacia adelante; la recuperación productiva debe ensayarse con backup y reconciliación antes de un corte.



[Registro de versiones y validación](docs/foundation-validation.md).

## Acceso administrativo local

Identity & Access incluye una cuenta administradora de prueba. En el .env local configurá AUTH_SECRET con un valor aleatorio de 32 caracteres o más (por ejemplo, generá uno con `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`), LOCAL_ADMIN_EMAIL con una cuenta ficticia como admin@example.test y LOCAL_ADMIN_PASSWORD con una contraseña de prueba de al menos 12 caracteres.

Con PostgreSQL activo, ejecutá:

```powershell
pnpm.cmd db:deploy
pnpm.cmd --filter '@bla-amor/api...' build
pnpm.cmd --filter '@bla-amor/api' auth:provision
pnpm.cmd dev
```

Abrí http://127.0.0.1:5173 y usá la cuenta local que configuraste. El alta solo se ejecuta desde consola, sobre la base local bla_foundation y con correo @example.test. Se rechaza si ya existe una cuenta. Luego del alta podés quitar LOCAL_ADMIN_PASSWORD del .env para el uso normal. Si corrés las pruebas E2E, volvé a pasar LOCAL_ADMIN_EMAIL y LOCAL_ADMIN_PASSWORD en el entorno de esa sesión y usá una cuenta de prueba previamente creada.
