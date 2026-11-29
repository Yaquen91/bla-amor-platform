# Project Foundation · Registro técnico

Etapa 00 aprobada el 29/11/2026 en bla-amor-platform. Validación local en Windows con Node 24.19.0 y pnpm 11.25.0.

| Rol | Versiones y motivo |
| --- | --- |
| Interfaces | Next.js 16.4.6, React y React DOM 19.3.1, Vite 8.4.0. Storefront y dos shells operativas |
| Backend | NestJS 12.6.3, Swagger 12.1.3, RxJS 7.8.2, reflect-metadata 0.2.2. API documentada y runtime de decoradores |
| PostgreSQL | 17.12 PostgreSQL License. Prisma CLI, Client y adapter-pg 7.10.1 Apache-2.0. dotenv 18.0.10 BSD-2-Clause para API/CLI |
| Compilación y calidad | TypeScript 6.0.3 Apache-2.0, ESLint 10.16.0, typescript-eslint 8.74.0, Prettier 3.10.1. Tipos de Node 24 y React 19 |
| Pruebas | Jest 30.5.2 y Playwright 1.65.1. Prueba de contratos y recorrido real de los tres clientes |

Verifiqué metadatos de npm, engines y peers antes de instalar. Fijé TS 6 porque typescript-eslint admite versiones menores que 6.1 y Prisma 7 porque el tag latest de Prisma ofrecía una RC. Licencias directas MIT, Apache-2.0 y BSD-2-Clause. Inventario transitivo incluye LGPL en el binario de sharp en Windows, EPL en elkjs y MPL en lightningcss. Revisar avisos y obligaciones aplicables antes de distribuir artefactos. El lockfile pasó las políticas de pnpm. La descarga de paquetes grandes requirió un reintento con timeout ampliado. Se desactivó el script de telemetría de Scarf y los scripts opcionales que no fueron necesarios para build y tests. No se agregaron bibliotecas de diseño ni estado sin un consumidor real.

| Verificación | Resultado |
| --- | --- |
| Build, lint, tipos estrictos, formato y Jest | Aprobados |
| Prisma sobre PostgreSQL 17.12 | Migración aplicada y segundo deploy sin diferencias pendientes. Esquema experimental, no comercial |
| Persistencia | 4/4: atomicidad, rollback, dos conexiones por la última unidad e idempotencia con validación de payload |
| Playwright + Chrome | 5/5: tres interfaces contra NestJS, Swagger JSON y readiness respaldado por PostgreSQL |
| Docker Compose | Archivo preparado y servicio limitado a loopback. Arranque no ejecutado en este equipo porque Docker no está instalado y WSL no está habilitado. La prueba real de PostgreSQL se ejecutó con binarios portátiles verificados. El workflow incluye el chequeo de Compose cuando se ejecute en un runner con Docker |

Antes de cerrar el DoD, ejecutar docker compose up -d --wait, pnpm db:deploy y las pruebas dependientes de PostgreSQL sobre el contenedor en un entorno que disponga de Docker. La siguiente etapa requiere autorización explícita. Antes de Identity & Access, acordar un proveedor o biblioteca consolidada, condiciones de login con Google y matriz de permisos por recurso.
