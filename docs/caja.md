# Caja · Primera versión local

Rutas aprobadas: /administracion es el ingreso común. Una sesión de administrador abre /administracion/pedidos. Una sesión de Caja abre /caja. La API verifica el rol y devuelve 403 al consultar el perfil de otro rol. Quedan para sus etapas Punto de venta, Punto de control y stock.

Para probar Caja, con las aplicaciones compiladas y la base local migrada, configurá LOCAL_ADMIN_EMAIL con una dirección ficticia distinta de la cuenta administradora, terminada en @example.test, y LOCAL_ADMIN_PASSWORD con una contraseña local de prueba. El comando reutiliza esas variables por compatibilidad.

```powershell
pnpm.cmd --filter '@bla-amor/api...' build
pnpm.cmd --filter '@bla-amor/api' auth:provision --cashier
```

Iniciá sesión en http://127.0.0.1:5173/administracion. Podés quitar la contraseña del entorno después del alta.

El prototipo usa pedidos ficticios, un turno y datos en memoria. Demuestra efectivo inicial, cobros mixtos, verificación manual de transferencias y depósitos, retiro y cierre con diferencia. En esta vista se resuelven pagos pendientes antes de cerrar. La política de arrastrar pendientes entre turnos se revisará con el flujo persistente. No carga comprobantes, factura ni modifica stock. Movimientos manuales de efectivo, conciliación persistente y Reportes quedan pendientes.

## Entrega de pedidos web con saldo pendiente

Decisión confirmada: el dueño puede autorizar una entrega web con saldo pendiente y delegar esa facultad a un administrador de confianza mediante un permiso específico. El rol Administrador por sí solo no concede esta facultad. Caja registra cobros y retiros dentro de sus permisos. El backend deberá validar quién puede delegar y quién puede autorizar cada excepción.

Registrar en el historial del pedido quién autorizó, fecha, motivo, importe confirmado y saldo pendiente al entregar. Propuesta de seguimiento: vista de entregados con saldo, próxima fecha de revisión y responsable para informar al dueño. Las transferencias posteriores se verifican manualmente en Cucuru y reducen el saldo del mismo pedido. Pago y entrega conservan estados independientes.

El cierre de un turno de Caja es manual y puede realizarse después de las 16. Los saldos pendientes de pedidos web no bloquean ese cierre. La autorización, su trazabilidad y el seguimiento pertenecen al flujo persistente pendiente de implementar.
