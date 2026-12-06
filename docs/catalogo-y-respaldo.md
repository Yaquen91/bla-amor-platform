# Catálogo local y stock de respaldo

Ingresá a /administracion. En Catálogo, creá los talles, colores y, si corresponde, estampados. En Productos → Nuevo producto, cargá las combinaciones de forma manual y el conteo físico de cada una. El sistema genera un SKU por combinación. Si dejás desmarcadas Web y POS, la ficha comienza oculta en ambos canales.

En Todos los productos se muestran el conteo físico, el respaldo y el disponible de catálogo por variante. Actualizar un conteo vuelve a calcular el respaldo de esa variante. El precio base y promocional se guardan en el artículo y la variante admite un precio opcional. Las categorías y subcategorías se mantienen desde Catálogo → Categorías. Elegir una subcategoría vincula la ficha con su categoría principal.

La cuenta administradora identificada por CATALOG_STOCK_OWNER_EMAIL en el .env local puede previsualizar y aplicar el porcentaje desde Configuraciones → Stock de respaldo. Se aplica la parte entera de conteo × porcentaje / 100 a cada variante. Desactivar la política lleva el respaldo a cero y conserva el conteo. Cambiar la política actualiza todas las variantes en una transacción. El respaldo y el control de descuento de inventario son opciones independientes.

Alcance de esta etapa. El disponible del listado es conteo menos respaldo. La venta web y POS, las reservas de pedidos y la liberación autorizada de respaldo requieren su integración con inventario. Los carruseles quedan pendientes.

## Muestras de color

En Catálogo → Todos los colores, elegí el tono con el selector o escribí su hexadecimal. Los colores anteriores pueden completarse con Asignar tono. Las cápsulas de Catálogo y del listado de productos muestran nombre y muestra. El POS local presenta el mismo formato en sus datos de prueba.

Un producto habilitado para web ofrece Ver ficha en la tienda local desde Todos los productos. La ficha muestra el primer talle con disponibilidad, selecciona un único color disponible y señala las opciones agotadas. Los colores sin tono conservan la etiqueta de texto. La ficha local permite revisar variantes y precio. El checkout se incorporará en su etapa.

## Edición, publicación y listado

Todos los productos busca por nombre, código o SKU y pagina de a 25. Al filtrar por categoría principal, incluye productos de sus subcategorías. El alta y la edición comparten formulario. Un cambio de ficha o fotos conserva el SKU, el conteo y el respaldo de las variantes existentes que no se modificaron.

La galería admite carga múltiple de hasta 16 fotos JPG, PNG o WebP. Se optimizan para la ficha local. Las fotos pueden ser generales, de un color o de un estampado y color. Elegí una portada por grupo, reordená por arrastre o con las flechas y usá Quitar para reemplazar una imagen. Para publicar en web se requiere una portada general. Borradores y fichas exclusivas de POS se pueden guardar sin fotos.

Eliminar pide confirmación. Si se registraron ajustes de stock, la API solo permite archivar la ficha y sus variantes. El archivo deshabilita Web y POS. La protección se ampliará a las referencias de pedidos y ventas cuando esos módulos persistan su relación con el catálogo.

## Collages de producto

En Imágenes → Crear collage podés cargar entre 2 y 8 fotos o reutilizar fotografías de la galería. La cantidad de fotos determina las distribuciones disponibles. Arrastrá para intercambiar paneles y usá los controles de encuadre para centrar la prenda. El rótulo general y las etiquetas por foto ofrecen posiciones predefinidas y se pueden desplazar dentro del collage o de su panel.

El collage se agrega al final de la galería. Al guardar el producto quedan guardadas la imagen final y su composición editable. La tienda recibe la imagen final. Las asociaciones con color y estampado se gestionan desde su tarjeta de galería.

## Proporción de imágenes

La ficha de producto mantiene un marco vertical 2:3 al cambiar de foto o color. Las imágenes y collages se muestran completos, con fondo neutro si sobra espacio. El backoffice usa miniaturas 2:3 sin recorte. Para las futuras tarjetas de inicio y catálogo, el marco será 2:3 y la portada fotográfica lo llenará. Una portada de 800 × 1200 píxeles encaja directamente. Los collages se mantienen completos para preservar sus paneles y etiquetas.
