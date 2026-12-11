# Plataforma de gestión de inventario

Aplicación para administrar productos de una tienda de blancos y confecciones. Incluye interfaz web, API REST y persistencia PostgreSQL.

## Funciones

- Registrar, consultar, editar y enviar productos a una papelera de la que se pueden restaurar (también con el botón «Deshacer»).
- Variantes por medida y color, SKU opcional único, precio de venta y costo opcional con el margen calculado.
- Registrar **ventas, entradas y ajustes** de existencias con nota; cada producto guarda su historial de movimientos. Los empleados también pueden registrarlos.
- Buscar por nombre, categoría, descripción, SKU, medida o color; filtrar por categoría o estado (por reabastecer, agotados, papelera) y ordenar por columnas. La paginación y la búsqueda se hacen en el servidor.
- Stock mínimo por producto: «Reponer» cuando las existencias llegan a ese número o menos y «Agotado» en 0.
- Bitácora de actividad (quién agregó, editó, eliminó o movió cada producto y los cambios de cuentas).
- Administración de usuarios: crear cuentas, cambiar rol, desactivar y asignar contraseñas nuevas. Cada usuario puede cambiar su contraseña.
- Sesión en cookie `HttpOnly` que se renueva sola mientras la página está abierta; el catálogo se sincroniza cada 30 segundos y al volver a la pestaña.
- Datos en PGlite para desarrollo, PostgreSQL local o PostgreSQL administrado, con migraciones versionadas.

## Desarrollo local en Windows

Requiere Node.js 24 o posterior. Abre dos terminales PowerShell desde la carpeta raíz del repositorio.

### Terminal 1: API y base local

```powershell
cd backend
npm.cmd ci
Copy-Item .env.example .env
npm.cmd run start:dev
```

Si `.env` ya existe, omite `Copy-Item`. La API queda en `http://localhost:4000`. Sin `DATABASE_URL`, usa PGlite y persiste en `backend/data/postgres/`. En esta laptop, `backend/.env` ya apunta al servidor PostgreSQL instalado localmente y tiene autenticación activada.

Al iniciar, la API aplica las migraciones pendientes (tabla `schema_migrations`). Son acumulativas y no borran datos.

### Terminal 2: interfaz

```powershell
cd frontend
npm.cmd ci
Copy-Item .env.example .env.local
npm.cmd run dev
```

Si `.env.local` ya existe, omite `Copy-Item`. Abre `http://localhost:3000`. El navegador siempre llama a `/api` y Next.js reenvía esas solicitudes a la API (`API_PROXY_TARGET`, por defecto `http://127.0.0.1:4000`). Al ser el mismo origen, la cookie de sesión funciona sin configurar CORS. Para cerrar, pulsa `Ctrl+C` en ambas terminales.

Para mostrar la app en otro dispositivo de la misma red Wi-Fi, abre `http://IP-DE-LA-LAPTOP:3000`. Consulta la IP con `ipconfig`; si cambias de red, reinicia el frontend. El login de esta laptop usa el usuario `admin`; su contraseña inicial está en `backend/.env` como `ADMIN_PASSWORD`.

### Cuentas

- **Desde la aplicación (recomendado):** un administrador abre **Usuarios** para crear cuentas de empleado o administrador, cambiar roles, desactivarlas o asignar una contraseña nueva. Al desactivar una cuenta o cambiar su contraseña, sus sesiones abiertas se cierran.
- **Contraseña propia:** botón **Contraseña** en la barra superior.
- **Sin acceso a la app:** desde `backend/`, `npm.cmd run admin:password` cambia la contraseña de `ADMIN_USERNAME` directamente en la base.
- La cuenta inicial de empleado también se puede sembrar con `EMPLOYEE_USERNAME` y `EMPLOYEE_PASSWORD` en `backend/.env` (se crea una sola vez).

| Rol | Consultar | Ventas, entradas y ajustes | Productos, papelera, usuarios y bitácora |
| --- | --- | --- | --- |
| Administrador | Sí | Sí | Sí |
| Empleado | Sí | Sí | No (la API responde `403`) |

### Ver la base local en pgAdmin

| Campo | Valor |
| --- | --- |
| Nombre | Blancos y Confecciones local |
| Host | `127.0.0.1` |
| Puerto | `5432` |
| Maintenance database | `inventario_blancos` |
| Usuario | `inventario_app` |
| Contraseña | El valor de `DATABASE_URL` en `backend/.env`, entre `inventario_app:` y `@127.0.0.1` |

Abre **Servers → Blancos y Confecciones local → Databases → inventario_blancos → Schemas → public → Tables**. Tablas: `products`, `stock_movements`, `users`, `audit_log` y `schema_migrations`. No compartas ni subas el archivo `backend/.env`.

### Bases dentro de OneDrive

Ninguna base en uso debe estar en una carpeta sincronizada por OneDrive. El PostgreSQL de esta laptop ya guarda sus datos fuera de OneDrive; la carpeta `postgres/` de la raíz es una copia antigua de PGlite sin uso. Detalles en [`docs/despliegue-produccion.md`](docs/despliegue-produccion.md#bases-de-datos-dentro-de-onedrive).

## Producción

La API **no inicia con PGlite en producción**: necesita PostgreSQL externo, HTTPS y secretos del proveedor. El frontend reenvía `/api` a la API, así que el navegador solo habla con el dominio del frontend. Pasos y variables en [`docs/despliegue-produccion.md`](docs/despliegue-produccion.md).

No pongas secretos en variables `NEXT_PUBLIC_*`: Next.js las incluye en el código que recibe el navegador.

## Seguridad incluida

- Sesión JWT (HS256, 15 minutos) en cookie `HttpOnly`, `SameSite=Strict` y `Secure` en producción; JavaScript de la página no puede leerla. Se renueva mientras la página está abierta, hasta 12 horas.
- Cada solicitud comprueba en la base que la cuenta siga activa y que su sesión no se haya revocado (cambio de contraseña o desactivación) y toma el rol de la base.
- Protección CSRF: las operaciones de escritura con cookie exigen el encabezado `X-Requested-With: inventario`, que otro sitio no puede enviar.
- Encabezados de seguridad en el frontend: Content-Security-Policy, `frame-ancestors 'none'`, `nosniff`, Referrer-Policy, Permissions-Policy y HSTS en producción. Helmet en la API.
- Validación estricta con lista blanca de campos, consultas SQL parametrizadas, identificadores fuera de rango responden `400`.
- Límite de solicitudes por IP: 5 intentos de login por minuto, 5 cambios de contraseña por minuto y 120 solicitudes generales por minuto.
- Contraseñas con bcrypt; login con el mismo costo exista o no el usuario.
- Bitácora de cambios con el usuario y la fecha.

Límites conocidos: la CSP usa `'unsafe-inline'` porque Next.js genera scripts en línea sin nonces; el limitador de solicitudes vive en memoria (con varias instancias hace falta uno compartido, por ejemplo Redis); no hay recuperación de contraseña por correo.

## API

| Método | Ruta | Acceso | Uso |
| --- | --- | --- | --- |
| `GET` | `/health` | Público | Estado de API y base |
| `POST` | `/auth/login` | Público | Inicia sesión (pone la cookie) |
| `GET` | `/auth/me` | Sesión | Usuario actual |
| `POST` | `/auth/refresh` | Sesión | Renueva la cookie |
| `POST` | `/auth/logout` | Público | Borra la cookie |
| `POST` | `/auth/password` | Sesión | Cambia la contraseña propia |
| `GET` | `/products` | Sesión | Lista paginada con búsqueda, filtros y orden |
| `GET` | `/products/summary` | Sesión | Métricas y categorías |
| `GET` | `/products/:id` | Sesión | Consultar producto |
| `POST` | `/products` | Admin | Crear producto |
| `PATCH` | `/products/:id` | Admin | Actualizar producto |
| `DELETE` | `/products/:id` | Admin | Enviar a la papelera |
| `POST` | `/products/:id/restore` | Admin | Restaurar de la papelera |
| `GET` / `POST` | `/products/:id/movements` | Sesión | Historial / registrar venta, entrada o ajuste |
| `GET` / `POST` | `/users` | Admin | Listar / crear cuentas |
| `PATCH` | `/users/:id` | Admin | Rol, estado o contraseña |
| `GET` | `/audit` | Admin | Bitácora paginada |

Detalle de parámetros y del modelo de datos en [`docs/arquitectura-y-api.md`](docs/arquitectura-y-api.md).

## Verificación

GitHub Actions ejecuta todo esto en cada push y pull request ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)). Para correrlo a mano:

Desde `backend/`:

```powershell
npm.cmd run lint
npm.cmd run build
npm.cmd test -- --runInBand
npm.cmd run test:e2e -- --runInBand
```

Desde `frontend/`:

```powershell
npm.cmd run lint
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
```

Si `npm run dev` está abierto, compila en otra carpeta para no chocar con él: `$env:NEXT_DIST_DIR='.next-build'; npm.cmd run build`.
