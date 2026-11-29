# ADR-001 · Commerce Core propio

**Estado:** aprobado por el usuario el 29/11/2026. **Alcance:** dirección arquitectónica. La autorización de Project Foundation se revisa por separado.

## Contexto y alternativas

La venta mayorista combina mínimos por canal, curvas parciales, pedidos web con reserva previa a acreditar la transferencia, correcciones POS y respaldo autorizado. En la evaluación documental, Medusa ofrecía inventario y reservas reutilizables; Vendure permitía extender la asignación; Saleor ofrecía un núcleo headless con almacenes. Cada opción requería adaptar el ciclo de pagos, el respaldo y el alcance de correcciones POS. No se midió el costo de esas extensiones con una prueba de concepto. Optimizar el sistema actual puede continuar en paralelo.

## Decisión y motivos

Core propio en monolito modular. Backend independiente, REST/OpenAPI y PostgreSQL como autoridad transaccional. Monorepo para clientes y backend. Se elige para conservar control sobre código, datos, reglas y evolución, con un modelo de stock compartido directamente alineado al negocio. Medusa, Vendure y Saleor quedan como antecedente.

## Beneficios, costos y consecuencias

Una única implementación de reglas para POS, web y administración. Mayor control de permisos, reservas y auditoría. El equipo asume costo de construir catálogo, pedido, caja, integraciones, soporte, seguridad y migraciones. Una falla del backend afecta varios canales: exigir recuperación ensayada, observabilidad y reversa antes de producción. Object Storage para imágenes y base administrada en producción. Desarrollo local.

Revisar el ADR si las pruebas muestran que el equipo no puede mantener seguridad, integridad o recuperación con los recursos aprobados, o si surgen nuevas obligaciones, un cambio de escala medido o una integración que cambie los límites del sistema. Reabrir requiere aprobación explícita.
