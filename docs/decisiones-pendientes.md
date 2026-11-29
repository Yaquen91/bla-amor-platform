# Decisiones para revisión

| ID | Acordado | Pendiente, responsable y qué bloquea |
| --- | --- | --- |
| D1 | Catálogo web y stock elegible de depósito y salón. La caja no marca origen por renglón. Producto ocultable al crearlo y vendible en POS, confirmado el 29/11/2026 | Dueño/operación: confirmar si hace falta saldo físico por ubicación y cómo asignarlo automáticamente. |
| D2 | Porcentaje habilitado configurable, 80/20 fue ejemplo | Dueño: base por variante, redondeo y excepción de una unidad, nuevos ingresos y cambios de vigencia. Probar vista previa. Bloquea configuración de respaldo. |
| D3 | Respaldo con autorización | Dueño: delegados, liberación parcial, motivo y trazabilidad. Bloquea pantalla de autorización. |
| D4 | Reserva al finalizar web y liberación manual sin vencimiento | Administración: pago parcial, tardío, duplicado o posterior a cancelar, momento exacto del movimiento físico y tratamiento de retiro. Bloquea excepciones de pedido y conciliación. |
| D5 | POS corrige sus propios tickets hasta cierre | Administración/caja: quién cierra, cómo reabrir y reglas de anulación y diferencia de cobro. Bloquea permisos finos y reversas. |
| D6 | Mínimos comerciales web 8/local 3 | Negocio: bloqueo en POS y posibles excepciones. Validación del checkout actual queda a cargo del usuario. |
| D7 | Mantener circuito de transferencia, WhatsApp y Cucuru | Administración: campos y responsables de acreditación, alcance fiscal del comprobante y eventual integración autorizada. Configurar transportistas, seguro y elegibilidad de los medios de pago por modalidad. Validar cómo opera Acuerdo con el vendedor. |
| D8 | Se conserva identidad Bla+Amor | Usuario: revisar el uso de las propuestas aportadas, confirmar el logo vigente y definir datos mínimos y recuperación del pedido invitado y alcance del acceso con Google. Inventario funcional disponible para revisión. |
| D9 | Coexistencia durante evaluación | Dueño/proveedor: APIs/exportaciones, derechos, costo de soporte, RPO/RTO, continuidad sin conexión y criterios de piloto. Bloquea cualquier corte productivo. |

**Aprobado el 29/11/2026:** Commerce Core propio y arquitectura del ADR-001. Repo local independiente y commit documental autorizados. Project Foundation aprobada por el usuario el 29/11/2026. Identity & Access requiere aprobación posterior. [Plan](project-foundation-plan.md)

En la revisión se propone aprobar primero el alcance de los ensayos y las decisiones de inventario. Identidad aplicada y futura implementación requieren sus aprobaciones según etapa.
