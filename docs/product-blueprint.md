# Bla+Amor · Product Blueprint TO-BE v0.2

29 de noviembre de 2026 · Propuesta para revisión de producto y arquitectura.

## Visión y resultados

Permitir que revendedores y comercios armen surtidos con disponibilidad confiable y que las cuatro cajas y administración trabajen sobre la misma disponibilidad habilitada de mercadería elegible de salón y depósito. Medir minutos de conciliación al cierre, pedidos que requieren corrección de stock, conflictos por última unidad y tiempo de carga/corrección de caja. Línea base, metas y composición real de la clientela pendientes.

C = confirmado por el negocio como práctica o regla objetivo. P = propuesta. S = supuesto por verificar.

| Módulo | Alcance y dependencia |
| --- | --- |
| Catálogo y contenido | C opción al crear producto para ocultarlo de la web y conservarlo en el catálogo interno. C conservar home, navegación, búsqueda, fichas, variantes y tamaños de curva, precios, imágenes, categorías, banners y configuraciones comerciales útiles. P catálogo maestro con SKU estable, publicación y trazabilidad. |
| Storefront | C mínimo web de 8 unidades efectivas, surtido y curva por color con agregado parcial y aviso. Conservar carrito, acceso/cuenta, opciones de envío/retiro y consulta de pedidos. P explicitar faltantes y unidades que faltan para el mínimo. Depende de catálogo, inventario, cuenta y pedidos. |
| Pedidos y transferencias | C reservar al finalizar compra web. El carrito no constituye reserva. Cobro coordinado por WhatsApp, verificación humana en Cucuru, liberación manual sin vencimiento automático a criterio de administración. P separar pago, preparación y entrega y conservar cancelaciones auditadas. |
| POS | C cuatro cajas, catálogo compartido, búsqueda, cantidad, talle/color, curva y todos los colores de un talle, tickets 80 mm y A4. Mínimo comercial local de 3; aplicar bloqueo o excepción en caja queda pendiente. C cada POS corrige sus propios tickets hasta el cierre. P permitir nueva venta o reimpresión tras confirmar. |
| Depósito e inventario | C web y POS comparten la disponibilidad habilitada de mercancía elegible de salón y depósito. Respaldo configurable y liberación autorizada. La caja no solicita origen por renglón. P recuentos, ajustes, movimientos consultables y trazabilidad de traslados. |
| Administración y reportes | C conservar listas web/POS y visión conjunta por canal. P estados accionables, filtros por antigüedad de pendientes, historial de tickets y respaldo, conciliación por variante. Depende de eventos y estados del mismo núcleo. |

## Responsabilidades y permisos propuestos

| Actor | Acceso |
| --- | --- |
| Comprador | Catálogo y disponibilidad pública, carrito y pedidos propios. |
| Operador POS | Buscar, armar y confirmar ventas de su caja, consultar/reimprimir sus tickets y corregirlos antes de cierre. Sin facultad de liberar respaldo. |
| Depósito | Consultar listas de preparación, registrar recepción/recuento o traslado según permiso y preparar pedidos verificados. Sin confirmar pagos. |
| Administración | Ver ventas de todas las cajas, verificar pago, gestionar pedido y reserva, supervisar correcciones y gestionar excepciones después del cierre. |
| Dueño o delegado | Configurar política de habilitación y autorizar liberaciones, otorgar roles, consultar auditoría. |
| Soporte | Acceso temporal y explícito para diagnóstico bajo registro. |

P configurar mínimos por canal, surtidos, envío/retiro, porcentajes y vigencia del reparto, permisos de liberación, contenido y formato de ticket. Vista previa, auditoría y vigencia de cambios. S confirmar las configuraciones actuales que se deben migrar. La consistencia transaccional, los límites de saldo, la idempotencia y el historial son garantías de sistema. No se exponen como interruptores comerciales.

## Ciclos y aceptación funcional

| ID | Dado / cuando / entonces |
| --- | --- |
| CA1 | Carrito con siete prendas efectivas tras surtido o curva parcial → intento de finalizar → bloqueo y mensaje. Con ocho se cumple el mínimo. Mostrá por variante lo pedido y lo agregado. |
| CA2 | Pedido web válido → finalizar → crear un único pedido pendiente de pago y reservar sus variantes en la misma operación. Si compite con caja por la última unidad, solo una operación la obtiene. |
| CA3 | Administración comprueba acreditación en Cucuru → confirma pago → habilita preparación. Al registrar la salida física se concilia la reserva sin descontar disponibilidad dos veces. Si se cancela una reserva vigente, se libera una sola vez; dejar motivo y actor. |
| CA4 | Ticket POS con unidades de la disponibilidad compartida → confirmar → descontar y numerar una sola vez. Mostrar éxito antes de imprimir; reimprimir no produce otra venta ni movimiento. Caja confirma sin seleccionar manualmente el origen de cada renglón. La asignación física, si se necesitan saldos por ubicación, requiere política aprobada. |
| CA5 | POS corrige una venta propia antes del cierre → guarda nueva revisión y ajusta solo las diferencias, con verificación de stock. Administración ve la misma venta actualizada. Caja ajena o cerrada rechaza el cambio del operador. |
| CA6 | Persona autorizada libera respaldo de una variante → aumenta su disponibilidad habilitada y queda auditada. Sin permiso o sin saldo, no cambia estado. |
| CA7 | Confirmación POS pierde conexión tras enviar → al reconectar se consulta el mismo intento. Hay un solo resultado y el ticket es recuperable si quedó confirmado. |
| CA9 | Producto creado con visibilidad interna → sigue en backoffice, aparece en la búsqueda interna del POS y se puede agregar y vender en caja si cumple sus validaciones. Queda fuera del catálogo público, buscador público y compra directa en web. |
| CA10 | Continuar como invitado, ingresar o registrarse con cuenta existente o Google → conservar carrito. Elegir provincia primero → mostrar modalidades y resumen. Retiro y transporte muestran sus campos y medios de pago configurados. Cambiar modalidad revalida datos y total. |
| CA8 | Administración consulta un pedido o ticket → identifica estado, fecha y responsables sin consultar registros duplicados. Un cambio de observación no mueve stock. |

**Dirección aprobada:** Commerce Core propio en monolito modular con REST/OpenAPI y PostgreSQL. [ADR](architecture-decision-record.md). Antes de los módulos afectados, validar CA2/3/5/6 con datos ficticios y probar impresión en notebook. **Primer alcance funcional candidato, condicionado a aprobación:** catálogo publicable → compra/reserva → verificación → preparación y entrega o cancelación, junto con venta POS → ticket → corrección y cierre sobre el mismo saldo. **Evolución:** etiquetas y escaneo, conciliación asistida y automatización logística tras medir la demanda y confirmar interfaces. [Decisiones pendientes](decisiones-pendientes.md)
