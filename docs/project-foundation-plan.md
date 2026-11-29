# Project Foundation · Plan para aprobación

**Estado:** READY WITH CONDITIONS para Foundation documental y técnica, pendiente de aprobación para implementar. Arquitectura ya aprobada. Preparación del repositorio y primer commit documental autorizados por separado.

## Alcance propuesto después de aprobar

1. Fijar un conjunto estable compatible de Node, pnpm, PostgreSQL, TypeScript, Next.js, Vite/React y NestJS. Consultar documentación y licencias de cada dependencia directa y verificar transitivas en lockfile. Registrar versiones, engines y justificación en el repositorio. Node 24 LTS compatible es candidato sujeto a verificación del conjunto. [Guía Prisma/NestJS](https://www.prisma.io/docs/guides/frameworks/nestjs)
2. Inicializar pnpm Workspaces, shells mínimos y scripts reproducibles. Docker Compose con PostgreSQL aislado, volumen local y healthcheck. Sin producción ni credenciales reales.
3. Levantar REST/OpenAPI, health/readiness y CI de build, tipos, lint y pruebas. Validar Prisma con esquema técnico descartable, transacciones, último saldo concurrente y migración/reversión de ensayo. Evitar cambios de esquema comercial.
4. Registrar ADR y contratos y hacer demostración local. No incluir catálogo, checkout ni venta funcional en Foundation.

Stack preferente: Next.js y React storefront, React/Vite backoffice y POS, NestJS, TypeScript, PostgreSQL, Prisma sujeto a prueba, Tailwind, shadcn/ui cuando sirva, TanStack Query, React Hook Form, Zod, pnpm, Docker, Swagger/OpenAPI, Jest y Playwright. Incorporar dependencias por necesidad de etapa. Turborepo, Redis, colas externas y PWA quedan fuera del alcance inicial. GitHub privado futuro.

| Condición | Impacto y etapa | Responsable y acción |
| --- | --- | --- |
| Aprobación explícita de versión, repositorio y alcance | Alta, bloquea implementación Foundation | Usuario revisa plan y decide |
| Compatibilidad y licencias | Alta, condiciona fijar dependencias | Ingeniería verifica antes del lockfile |
| Prisma y PostgreSQL | Alta, bloquea elección de persistencia y stock | Ingeniería ejecuta prueba técnica y documenta alternativas |
| Reglas de stock y operación | Alta, bloquea módulos afectados, no Foundation | Negocio revisa decisiones pendientes antes de etapa |
| Diseño y validación | Media para Foundation, alta para UX funcional | Diseño registra referencias y criterios; QA verifica reproducibilidad |

DoD Foundation: desde clon limpio se ejecutan los comandos documentados, Compose arranca DB, API publica OpenAPI y responde health/readiness, el pipeline pasa y la prueba Prisma deja evidencia y decisión. Product: alcance técnico delimitado. Dominio: reglas pendientes ubicadas. Technical: arquitectura y controles definidos con ensayos pendientes. Design: shells únicamente. Validation: protocolo y criterios documentados, sin ejecución aún.
