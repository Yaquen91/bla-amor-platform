# Identity & Access · Administración local

El usuario aprobó un único rol, Administrador. Se incorporó Better Auth 1.7.29 (MIT), con adaptador PostgreSQL de Prisma, gestión de contraseña y cookies de sesión. Los endpoints públicos de autenticación se limitan a ingreso y salida. NestJS verifica la sesión y el rol en GET /admin/me. La cuenta se crea desde un comando local con variables privadas y de prueba. La migración de identidad es aditiva.

Validación en Windows con PostgreSQL en Docker y una cuenta ficticia. Playwright comprobó 401 antes de ingresar, 404 en alta HTTP, rechazo de contraseña incorrecta, acceso administrativo, persistencia tras recarga y revocación al salir. Pasaron cinco pruebas E2E en total. El límite de solicitudes de Better Auth usa un contador compartido por ruta en esta configuración local sin proxy. Una futura configuración de producción deberá revisar proxy de confianza, cookies HTTPS, almacenamiento del límite y requisitos de recuperación.

Siguientes roles se definen cuando haya operaciones concretas que comprobar. Google, cuentas de compradores y alta pública quedan para sus etapas.
