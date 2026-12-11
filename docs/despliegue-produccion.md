# Preparación para producción

Esta guía deja la aplicación preparada para desplegarse; seguirla no publica automáticamente el sistema. La API requiere una base PostgreSQL administrada y una conexión HTTPS entre navegador y servicios.

## 1. Preparar PostgreSQL

Provisiona PostgreSQL en el proveedor de hosting. Usa la URL privada desde la API cuando ambos servicios estén en la misma red, guarda la URL como secreto y configura `DATABASE_SSL=true` si el proveedor lo requiere. No subas una copia de `backend/data/postgres/` ni uses PGlite en producción.

La API crea las tablas `products` y `users` al arrancar. En producción no realiza migraciones versionadas; antes de cambios futuros de esquema conviene incorporar migraciones controladas y respaldo/restauración del proveedor.

## 2. Desplegar la API

Configuración sugerida para Render u otro servicio Node:

- Directorio raíz: `backend`
- Instalación: `npm ci`
- Compilación: `npm run build`
- Inicio: `npm run start:prod`
- Health check: `/health`

Configura estas variables en el backend:

| Variable | Configuración |
| --- | --- |
| `NODE_ENV` | `production` |
| `PORT` | La asignada por el proveedor, normalmente automática |
| `DATABASE_URL` | URL privada de PostgreSQL |
| `DATABASE_SSL` | `true` si la conexión del proveedor usa TLS |
| `TRUST_PROXY` | `1` si hay un proxy inverso confiable delante de la API |
| `JWT_SECRET` | Secreto aleatorio único de 32 caracteres o más |
| `FRONTEND_URL` | Origen HTTPS exacto del frontend, sin ruta ni `/` final |
| `ADMIN_USERNAME` | Usuario inicial; solo se necesita al crear la primera cuenta |
| `ADMIN_PASSWORD` | Contraseña inicial única de 12 caracteres o más |
| `EMPLOYEE_USERNAME` | Opcional: cuenta inicial de solo lectura |
| `EMPLOYEE_PASSWORD` | Opcional: contraseña única de 12 caracteres o más para crear esa cuenta |

Genera `JWT_SECRET` con un gestor de secretos o con un generador criptográfico. No reutilices la contraseña del correo ni publiques secretos en el repositorio o en capturas. Tras comprobar los inicios de sesión, elimina `ADMIN_PASSWORD` y `EMPLOYEE_PASSWORD` de la configuración del backend. El empleado puede consultar productos; el backend deniega sus operaciones de escritura con `403`.

## 3. Desplegar el frontend

Configura el directorio raíz `frontend` en Vercel u otro hosting Next.js. Variables:

| Variable | Configuración |
| --- | --- |
| `NEXT_PUBLIC_API_URL` | Origen HTTPS de la API, por ejemplo `https://api.ejemplo.com` |
| `NEXT_PUBLIC_AUTH_ENABLED` | `true` |

Después de obtener el dominio HTTPS del frontend, actualiza `FRONTEND_URL` en la API con ese origen exacto y reinicia el servicio. El backend rechazará en producción orígenes frontend que no sean HTTPS válidos.

Las variables con prefijo `NEXT_PUBLIC_` son visibles para el navegador. Nunca guardes allí `DATABASE_URL`, `JWT_SECRET` ni contraseñas.

## 4. Comprobación posterior

1. Abre `https://<dominio-api>/health`; debe devolver `{"status":"ok","database":"ok"}`.
2. Abre el dominio HTTPS del frontend y confirma que muestra el formulario de acceso.
3. Inicia sesión y crea un producto de prueba; confirma que aparece después de recargar.
4. Comprueba que un usuario sin token recibe `401` al solicitar `/products`.
5. Revisa los registros del proveedor y conserva una copia de seguridad de PostgreSQL.

## Operación y límites

- La API usa un limitador de solicitudes en memoria. Si escalas a varias instancias, reemplázalo por un limitador compartido para que los contadores sean consistentes.
- Configura copias de seguridad, alertas y un procedimiento probado de restauración en PostgreSQL.
- El proyecto aún no proporciona migraciones automáticas ni despliegue continuo con pruebas. Revisa la configuración y las políticas vigentes de tu proveedor antes de publicar.
- Los comandos de desarrollo local y la conexión con pgAdmin están en el [README](../README.md).
