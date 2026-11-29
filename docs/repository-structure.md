# Repositorio bla-amor-platform

Carpeta hermana de Product Lab. Git local, rama main. GitHub privado a cargo del usuario.

| Ruta prevista | Propósito |
| --- | --- |
| apps/storefront | Next.js, experiencia pública |
| apps/backoffice / apps/pos | React + Vite, dominios de operación separados |
| apps/api | NestJS modular. Adaptadores HTTP, aplicación, dominio y persistencia por módulo |
| apps/api/prisma | Esquema y migraciones si Prisma pasa validación. Acceso exclusivo API |
| packages/api-client | Tipos/clientes desde OpenAPI. Sin importar entidades de persistencia |
| packages/ui / packages/config | Componentes y tokens compartidos, configuración estándar. Crear cuando haya consumidores reales |
| docs | Blueprint saneado, ADR, arquitectura, decisiones, roadmap, pruebas y diseño |
| compose.yaml | Futuro servicio PostgreSQL local con versión fijada y volumen aislado |

En el primer commit solo se incluyen documentación, README, AGENTS, ignore y ejemplo de variables. Los directorios de software y Compose se crean tras aprobar Foundation. Código TypeScript estricto. Preferir nombres de dominio del negocio y contratos REST consistentes. Migraciones versionadas hacia adelante, ensayo desde cero y sobre la versión anterior. Cambios incompatibles por expandir/migrar/contraer y copias verificadas. Fixtures sintéticas.

Variables propuestas: DATABASE_URL solo API, API_PORT, WEB_ORIGINS y URLs públicas separadas por cliente. Auth y Object Storage se incorporan cuando estén aprobados. Producción usa gestor de secretos. Mantener .env.example con placeholders. Branches cortas, commits enfocados, PR con prueba y criterio, main protegida cuando exista remoto. No almacenar volcados, capturas privadas ni datos de clientes.
