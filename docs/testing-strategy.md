# Estrategia de pruebas

| Nivel | Cobertura |
| --- | --- |
| Jest unitario | Curvas, mínimo por canal, permisos, redondeo una vez aprobado, transiciones y diferencias de corrección |
| Integración PostgreSQL | Conexiones independientes compiten por última variante. Solo una confirma. Rollback total con un renglón inválido. Reintento devuelve mismo ID. Liberación repetida no altera saldo. Corrección en carrera con cierre. Migraciones desde base vacía y desde versión anterior |
| API y contrato | OpenAPI coherente con runtime, respuestas, recursos por rol y cliente tipado. Validar versión/idempotencia y bloqueo de venta web para SKU oculto |
| Playwright | Carrito 7/8 prendas, parcial, checkout por modalidad, login o invitado al aprobarse, administración, POS propio frente a ajeno, fallos de red y recuperación |
| Hardware y operación | Chrome con comandera 80 mm y A4, cancelar/reimprimir sin nueva venta, corte de conexión, backup y reversa |

Fixtures anónimas, DB aislada por ejecución y fallas inyectadas localmente. Fixtures nunca productivas. Trazar CA1–CA10 a pruebas. Gates de CI propuestos: lint, tipos, unitarios, integración, contratos y E2E según etapa. No usar cobertura numérica como sustituto de escenarios críticos.
