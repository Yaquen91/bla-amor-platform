# Modelo de dominio conceptual

| Entidad | Significado |
| --- | --- |
| Producto / variante / SKU | Producto comercial agrupador. Variante vendible por atributos como talle y color o estampa. SKU único y estable por variante, con equivalencia legacy. Posible código de barras después de validar etiquetado. |
| Ubicación y condición | Depósito, salón y eventual tránsito. Condición distingue mercadería apta de mercadería con falla. Respaldo es una asignación del stock elegible. Su base de cálculo y composición por ubicación siguen pendientes. |
| Saldo físico | Unidades contabilizadas en la ubicación y condición correspondientes. La salida se reconoce en un hito físico definido. |
| Disponible, reservado y respaldo | Disponible = físico vendible menos reservado y respaldo no liberado, dentro de la misma ubicación y condición. Pedido pendiente de pago conserva reserva. La oferta web incluye existencias elegibles de salón y depósito. La publicación del producto es un atributo independiente de la ubicación y la condición. |
| Pedido, venta y ticket | Pedido web y venta POS tienen líneas por variante, precio y cantidad registrados. Ticket representa una versión de venta y conserva el número comercial. |
| Movimiento, traslado, ajuste | Movimiento inmutable con cantidad, variante, origen/destino, referencia, actor, fecha y motivo. Traslado mueve entre ubicaciones sin cambiar el físico global. Ajuste corrige diferencias de recuento con motivo. |
| Reserva y revisión | Reserva asociada a líneas de pedido. Revisión de venta conserva antes/después, motivo, permiso y diferencias. |

Regla conceptual de conciliación por variante/ubicación/condición. Físico vendible = disponible + reservado + respaldo. En tránsito se contabiliza aparte si se adopta ese estado. Liberar respaldo transfiere unidades de respaldo a disponible. Cumplir un pedido reduce físico y reservado por igual. Cancelar antes de la salida reduce reservado y aumenta disponible. Reservas, autorizaciones y cargas no pueden producir negativos. Un recuento menor a compromisos abre una discrepancia para resolución explícita. Cambiar el porcentaje nunca invalida reservas existentes.

**Concurrencia y reconciliación propuestas**

- Última unidad POS vs web o dos web. Misma fila de saldo con actualización condicional o bloqueo transaccional. Reservar/confirmar y registrar su referencia en una sola transacción. Orden estable al bloquear varias variantes y reintentos acotados de conflictos.
- Si vence el tiempo de red tras confirmar, consultar clave de idempotencia asociada al intento y su payload. Reintento idéntico devuelve el resultado previo. Contenido diferente con la misma clave se rechaza.
- Cancelación vs despacho. Transiciones condicionadas a estado y versión. Si ya salió, una devolución o reversión autorizada sustituye la liberación simple.
- Corrección vs otra compra o cierre. Verificar nueva variante, permisos y caja abierta en la misma operación y revertir/cargar solo diferencias. Sin saldo para el cambio, queda la versión anterior.
- Liberación vs recuento o cambio de porcentaje. Validar saldo y versión. Aplicar solo a unidades elegibles. No recalcular automáticamente tras cada venta. Mantener actor, vigencia y auditoría.

Separar estados de pago, preparación e inventario. Pendientes: si se requiere saldo por ubicación y cómo asignarlo automáticamente sin intervención en caja, momento exacto del consumo físico, redondeo y política de una unidad, liberación por caso y cambios masivos, excepciones de pago y correcciones después de cierre. [Decisiones](decisiones-pendientes.md)
