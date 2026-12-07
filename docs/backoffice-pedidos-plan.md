# -Bla +Amor · Backoffice · Pedidos

Propuesta funcional para revisión. Primera página administrativa de la etapa 05, Order Management. Las capturas aportadas muestran el flujo de trabajo actual. La propuesta usa sus patrones sin registrar datos personales ni montos de operaciones reales.

## Navegación y listado

En escritorio, menú lateral izquierdo con Pedidos activo y contenido a la derecha. En móvil, menú desplegable y listado compacto. Mantener número, estado, total y acceso al detalle a la vista. Los filtros y acciones de impresión deben poder usarse con teclado y tacto.

- Encabezado «Pedidos» con total de resultados que coinciden con los filtros. Orden inicial por fecha descendente y paginación de servidor.
- Tabla de pedidos web con selección, número, fecha y hora, referencia del comprador, estado y método de pago, modalidad de entrega o transportista, total y acciones. Los datos completos del destinatario se consultan en detalle.
- Filtros iniciales propuestos: número de pedido, fechas, estado de pago, método, modalidad de entrega y transportista cuando aplique. Incluir Limpiar filtros y estados de carga, sin resultados y error. Filtrar por impresión queda sujeto a la definición del estado documental.
- Número de pedido como enlace a un detalle navegable. Mostrar variantes, cantidades, precios, totales, estado de pago, contacto y datos de retiro o envío. Volver al listado conserva filtros y página. Mostrar pago, preparación y entrega por separado cuando existan en el modelo.

## Impresión individual y en lote

La fila y el detalle ofrecen «Imprimir pedido» e «Imprimir transporte» cuando corresponda. El encabezado de tabla selecciona la página actual. Una barra de selección indica cuántos pedidos se incluyeron. La selección explícita puede mantenerse al paginar dentro del mismo filtro y se limpia al cambiar los filtros, con aviso visible. Recomiendo empezar por selección explícita y evaluar «todos los resultados filtrados» después de observar el volumen de trabajo.

| Documento | Contenido propuesto |
| --- | --- |
| Pedido | Identificador, fecha, modalidad, datos necesarios para preparación y renglones con producto, talle, color, cantidad, precio y subtotal. Desglose de cargos y total. |
| Transporte | Referencia del pedido, remitente, destinatario y contacto necesarios, datos de entrega, transportista y guía si está disponible. Confirmar campos obligatorios, copias y tratamiento de retiro. |

Propuesta inicial: vista previa A4 individual o agrupada por tipo de documento, con saltos de página legibles y diálogo de impresión del navegador. Si una selección mezcla modalidades, indicar cuáles son elegibles para el documento de transporte y qué pedidos quedaron excluidos. Mostrar errores por pedido si falta información. Generar o reimprimir documentos no modifica pago, stock ni despacho. Abrir el diálogo no confirma que el papel salió. Si se requiere el filtro «Sin imprimir», acordar si significa documento generado o impresión confirmada por una persona.

## Contratos futuros y verificación

- API REST para listado filtrado y paginado, detalle por identificador y vista de impresión individual o por selección. Verificar permiso administrativo en cada acceso y validar todos los IDs del lote del lado servidor. Usar los datos persistidos del pedido para emitir el documento, con manejo explícito de cambios posteriores.
- Aceptación: el listado muestra solo pedidos web, los filtros acotan resultados y el detalle conserva el contexto del listado. Imprimir un pedido genera un documento y seleccionar varios genera exactamente el conjunto elegible. Cancelar la vista previa no cambia el pedido. Revisar A4 con pedidos largos y mobile estrecho, con datos ficticios.
- Pendientes de aprobación: impresión de transporte para retiro en local, número de copias por hoja, tamaño máximo del lote y significado de «Sin imprimir». Las capturas exhiben exportación Excel, edición, eliminación y un límite del sistema existente. Se registran como referencias para una evaluación posterior.
- Secuencia: acordar documentos y reglas, preparar revisión visual con pedidos ficticios y desarrollar lista, detalle e impresión en ese orden cuando la etapa esté aprobada.

## Ajustes solicitados después de la compra

Confirmado: para retiro en local alcanza la ficha del pedido. Se usa para preparar e identificar el paquete. El cliente puede pagar en caja al retirarlo. Métodos de envío tendrá su propia sección. Propuesta previamente aceptada: actualizar el listado mediante SSE al registrar pedidos, respetando filtros, y volver a consultarlo al reconectar.

Propuesta para revisión: el operador autorizado abre un pedido web y registra el motivo de la modificación (por ejemplo, solicitud por WhatsApp). Puede ajustar la forma de pago o los artículos según el estado del pedido. Cambiar cómo se pagará no acredita el cobro. Al ajustar artículos o cantidades, mostrar el total actualizado y validar disponibilidad. Si existe una reserva, aplicar solo la diferencia de forma atómica y conservar el pedido anterior si la operación falla. Usar una versión del pedido para evitar sobreescribir cambios hechos en paralelo. Tras guardar, notificar al listado y señalar si la ficha anterior debe reimprimirse.

El historial conserva el número de pedido, fecha y hora, motivo, diferencias antes/después, identificador estable del operador y nombre y apellido al momento del cambio. En la futura sección de usuarios, cada persona tendrá su propia cuenta, con nombre, apellido, correo de acceso y rol. Un POS identifica la caja por separado. Las acciones habilitadas de administración, caja o control se definirán cuando se diseñen sus tareas.

Recomendación pendiente de aprobación: edición habitual mientras el pedido esté pendiente de pago y aún no se esté preparando. Si ya se acreditó el pago, o el pedido está en preparación o fue retirado/despachado, definir un flujo autorizado de corrección que contemple cualquier diferencia de cobro y de stock. No incluir contenido privado de WhatsApp en el historial.
