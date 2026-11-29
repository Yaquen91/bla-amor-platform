# Guía de ingeniería

- TypeScript estricto, funciones legibles y SOLID cuando ayude. Agregar abstracciones cuando exista una necesidad concreta.
- Una regla comercial se ejecuta en backend. Validación de forma en el límite y de permisos por recurso dentro del caso de uso. El frontend presenta errores y mantiene el estado de interacción.
- Inventario es dueño del saldo. Pedido, reserva, venta y corrección se escriben con transacciones, protección de concurrencia, idempotencia y auditoría. Reimpresión lee un ticket confirmado.
- Usar bibliotecas consolidadas de autenticación y mecanismos estándar. Credenciales fuera de Git. Excluir PII y secretos de logs, tests y capturas.
- Los módulos invocan contratos públicos internos, con acceso a persistencia bajo responsabilidad de su dueño. Compartir contratos y UI a partir de necesidades reales.
- Cambios con migración comprobada y compatibilidad de API. Priorizar entregas pequeñas con evidencia de aceptación. Gestionar incidentes y rollback mediante runbooks antes de activar producción.
