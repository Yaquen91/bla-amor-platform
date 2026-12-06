# Bla+Amor Platform

Este repositorio implementa la plataforma del producto de forma independiente. Seguí el Blueprint, ADR-001, roadmap y decisiones vigentes de docs/. La investigación y validación externa se coordinan con Product Lab.

Implementá solo la etapa aprobada. Antes de cambiar reglas comerciales, permisos o alcance, registrá la decisión correspondiente. Project Foundation e Identity & Access están aprobadas. Identity & Access se limita al rol Administrador. Catalog Management requiere aprobación posterior.

- TypeScript estricto. Backend REST/OpenAPI como autoridad de reglas. Los clientes nunca acceden directamente a la base.
- Ubicá cada escritura en su módulo dueño. Las operaciones comerciales críticas requieren transacciones, concurrencia, idempotencia y auditoría.
- Verificá permisos por recurso. Usá soluciones consolidadas para autenticación. Protegé secretos y usá datos ficticios durante el desarrollo.
- Conservá identidad Bla+Amor y validá cada interfaz según sus tareas de compra, caja o administración.
- Mantené migraciones y contratos revisables. Ejecutá pruebas pertinentes y documentá límites o resultados pendientes.
- Cualquier acceso a producción, integración con datos reales o despliegue requiere autorización explícita.

## Base visual del backoffice

Aplicá la opción A descrita en [la guía visual del backoffice](docs/guia-visual-backoffice.md). Reutilizá los estilos compartidos de bloques, campos, acciones y tablas. Verificá los cambios en escritorio y móvil.
