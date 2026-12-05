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

### Prueba local del permiso de entrega

Configurá en el entorno de la API DEMO_DELIVERY_OWNER_EMAIL con el correo ficticio de la cuenta dueña y, opcionalmente, DEMO_DELIVERY_DELEGATE_EMAILS con correos ficticios de administradores separados por comas. Reiniciá la API y abrí Seguimiento de cobros desde el menú administrativo. La API valida el permiso y devuelve quién autorizó, cuándo y por qué. La prueba usa un pedido fijo y conserva el registro en memoria de la pantalla hasta recargar. Para el cierre de Caja, los pagos bancarios pendientes del local siguen bloqueando el turno y los de web siguen pendientes de revisión.

## Pantallas operativas locales

El acceso común sigue en /administracion. Además de Caja, cada perfil de prueba llega a su pantalla desde el mismo ingreso.

| Alta local | Ruta | Pantalla inicial |
| --- | --- | --- |
| --pos | /punto-de-venta | Búsqueda de prendas por producto o código |
| --control | /punto-de-control | Prendas de un ticket de prueba para verificar |
| --stock | /control-de-stock | Consulta de existencias de ejemplo por variante |

Para dar de alta cada perfil se usa el comando de Caja con la opción correspondiente y un correo ficticio distinto. La sesión determina el perfil en el servidor. Las pantallas muestran talle y color, con estampado opcional. Los ejemplos usan un código por variante. La matriz de control, las imágenes de estampados y el modelo comercial de variantes quedan para la siguiente iteración. La venta, el control de pedidos y los ajustes de inventario requieren sus módulos persistentes.

## Gestión de perfiles internos

Desde Usuarios → Todos los administradores se crean cuentas internas con nombre, apellido, correo local y contraseña. También se pueden editar, bloquear, desbloquear y eliminar. El bloqueo y la eliminación revocan sesiones. La eliminación retira el perfil del listado y conserva su identificador y correo para trazabilidad. Cambiar el correo, rol o contraseña también revoca sesiones. La cuenta en uso conserva su acceso administrativo. Solo la cuenta dueña configurada puede gestionar perfiles con permiso de entrega con saldo.

La gestión está habilitada para desarrollo local con direcciones @example.test. Aplicá las migraciones con pnpm.cmd db:deploy y reiniciá la API antes de usarla.
