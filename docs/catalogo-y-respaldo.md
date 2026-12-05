# Catálogo local y stock de respaldo

Ingresá a /administracion. En Catálogo, creá los talles, colores y, si corresponde, estampados. En Productos → Nuevo producto, cargá las combinaciones de forma manual y el conteo físico de cada una. El sistema genera un SKU por combinación. Si dejás desmarcadas Web y POS, la ficha comienza oculta en ambos canales.

En Todos los productos se muestran el conteo físico, el respaldo y el disponible de catálogo por variante. Actualizar un conteo vuelve a calcular el respaldo de esa variante. El precio base y promocional se guardan en el artículo y la variante admite un precio opcional. Las categorías se cargan como texto mientras se define su administración.

La cuenta administradora identificada por CATALOG_STOCK_OWNER_EMAIL en el .env local puede previsualizar y aplicar el porcentaje desde Configuraciones → Stock de respaldo. Se aplica la parte entera de conteo × porcentaje / 100 a cada variante. Desactivar la política lleva el respaldo a cero y conserva el conteo. Cambiar la política actualiza todas las variantes en una transacción. El respaldo y el control de descuento de inventario son opciones independientes.

Alcance de esta etapa. El disponible del listado es conteo menos respaldo. La venta web y POS, las reservas de pedidos y la liberación autorizada de respaldo requieren su integración con inventario. La galería de producto, la edición general de fichas, y los carruseles quedan pendientes.

## Muestras de color

En Catálogo → Todos los colores, elegí el tono con el selector o escribí su hexadecimal. Los colores anteriores pueden completarse con Asignar tono. Las cápsulas de Catálogo y del listado de productos muestran nombre y muestra. El POS local presenta el mismo formato en sus datos de prueba.

Un producto habilitado para web ofrece Ver ficha en la tienda local desde Todos los productos. La ficha muestra el primer talle con disponibilidad, selecciona un único color disponible y señala las opciones agotadas. Los colores sin tono conservan la etiqueta de texto. La ficha local permite revisar variantes y precio. El checkout y la galería de imágenes se incorporarán en sus etapas.
