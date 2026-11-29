# Arquitectura de software

```mermaid
flowchart LR
  Web[Next.js storefront] --> API[NestJS REST OpenAPI]
  Admin[React Vite backoffice] --> API
  POS[React Vite POS] --> API
  API --> DB[(PostgreSQL)]
  API --> Blob[Object Storage]
  POS --> Print[Chrome y comandera]
```

| Módulo | Propiedad y límites |
| --- | --- |
| Identidad | Identidades, sesiones y permisos por acción y recurso. Usar proveedor o biblioteca consolidada, con elección posterior. |
| Catálogo | Productos, variantes, SKU, precio y publicación por canal. Una prenda oculta puede venderse en POS. |
| Inventario | Saldos, reserva, respaldo, movimientos y recuentos. Único propietario de escrituras de stock. |
| Pedidos | Carrito, checkout y ciclo web. Pide reserva/liberación mediante un comando de inventario en la misma transacción. |
| POS | Venta, revisión, caja y ticket. Descuenta o ajusta diferencias mediante inventario. Impresión posterior al commit. |
| Administración | Configuraciones comerciales versionadas y operaciones autorizadas sobre los módulos. |
| Reportes | Consultas y proyecciones de lectura. Sin capacidad de cambiar el saldo. |

Físico elegible de salón y depósito puede formar la disponibilidad habilitada compartida. Producto visible y elegibilidad de unidades son independientes. No se solicita origen en caja. Definir reparto automático si se decide conservar saldos por ubicación. Disponibilidad por variante descuenta reservas y respaldo sin duplicar unidades entre canales. Ubicación, redondeo y hito físico son decisiones bloqueantes de Inventario.

Comandos comerciales con transacción atómica, clave de idempotencia e historial. Concurrencia mediante actualización condicional o bloqueo y reintentos acotados, a validar en PostgreSQL real. Validar versión y permiso en corrección, liberación o cancelación. Mantener pagos manuales con registro separado de pedido e inventario. Operación externa posterior al commit. Sin acceso BD desde frontend. REST versionada por compatibilidad, errores y esquemas OpenAPI reproducibles. Nombres de rutas del roadmap son candidatos.

Stack aprobado/preferente según ADR y plan. Desarrollo local con Docker Compose para DB y datos ficticios. Producción futura con DB administrada, backups y recuperación ensayada, objetos privados para cargas, entrega pública controlada de imágenes, monitoreo y secretos gestionados.
