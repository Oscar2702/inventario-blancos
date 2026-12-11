# Plataforma de gestión de inventario

Aplicación para administrar productos de una tienda de blancos y confecciones. Incluye interfaz web, API REST y persistencia PostgreSQL.

## Funciones

- Registrar, consultar, editar y eliminar productos.
- Buscar por nombre o categoría, y revisar existencias y reabastecimiento.
- Consultar categorías comunes de blancos y confecciones, además de crear categorías propias.
- Sincronizar el catálogo automáticamente cada 3 segundos mientras la página está visible.
- Definir un stock mínimo por producto; se marca "Reponer" cuando las existencias llegan a ese número o menos, y "Agotado" en 0.
- Validar datos en la API y en la base de datos.
- Guardar datos con PGlite para desarrollo, PostgreSQL instalado localmente o PostgreSQL administrado.
- Proteger el panel y las operaciones con inicio de sesión, activo por defecto (solo se puede desactivar en desarrollo con `AUTH_ENABLED=false` y `NEXT_PUBLIC_AUTH_ENABLED=false`).
- Dar acceso de solo lectura a empleados; únicamente administradores pueden modificar productos.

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

### Terminal 2: interfaz

```powershell
cd frontend
npm.cmd ci
Copy-Item .env.example .env.local
npm.cmd run dev
```

Si `.env.local` ya existe, omite `Copy-Item`. Abre `http://localhost:3000`. El frontend usa `/api` y Next.js reenvía esas solicitudes a la API local; así el navegador no depende de que la laptop conserve la misma IP. Para cerrar, pulsa `Ctrl+C` en ambas terminales.

Para mostrar la app en otro dispositivo conectado a la misma red Wi-Fi, abre `http://IP-DE-LA-LAPTOP:3000`. Consulta la IP con `ipconfig` en PowerShell; el frontend permite las direcciones IPv4 locales detectadas al iniciar. Si cambias de red Wi-Fi, reinicia el frontend para que detecte la nueva dirección. El login de esta laptop usa el usuario `admin`; su contraseña se guarda únicamente en `backend/.env` como `ADMIN_PASSWORD`.

Para cambiar la contraseña del administrador en la base local, abre PowerShell en la carpeta del proyecto, ejecuta `cd backend` y luego `npm.cmd run admin:password`. Escribe la nueva contraseña dos veces; mientras la escribes solo aparecen asteriscos. La cuenta la toma de `ADMIN_USERNAME` en `backend/.env` (por defecto, `admin`).

Para crear una cuenta de empleado, agrega `EMPLOYEE_USERNAME=empleado` y `EMPLOYEE_PASSWORD` (12 caracteres o más) a `backend/.env`, y reinicia el backend. Se crea una sola vez; después puedes quitar `EMPLOYEE_PASSWORD` del archivo. El empleado puede iniciar sesión, buscar y consultar el inventario, pero no verá el formulario ni las acciones de edición y eliminación. La API también bloquea esas operaciones y responde `403` aunque se intente llamar directamente.

### Ver la base local en pgAdmin

En pgAdmin registra un servidor con estos datos:

| Campo | Valor |
| --- | --- |
| Nombre | Blancos y Confecciones local |
| Host | `127.0.0.1` |
| Puerto | `5432` |
| Maintenance database | `inventario_blancos` |
| Usuario | `inventario_app` |
| Contraseña | El valor de `DATABASE_URL` en `backend/.env`, entre `inventario_app:` y `@127.0.0.1` |

En pgAdmin abre **Servers → Blancos y Confecciones local → Databases → inventario_blancos → Schemas → public → Tables** y actualiza la lista. El backend crea las tablas automáticamente. No compartas ni subas el archivo `backend/.env`.

## Preparación para producción

La API **no inicia con PGlite en producción**. Necesita PostgreSQL externo, HTTPS, secretos del proveedor y una URL exacta del frontend para CORS.

### API en Render (o un proveedor Node equivalente)

- Directorio raíz: `backend`
- Instalación y compilación: `npm ci && npm run build`
- Comando de inicio: `npm run start:prod`
- Health check: `/health`
- Crea PostgreSQL administrado en el mismo proveedor o región y configura estas variables en el servicio:

| Variable | Valor |
| --- | --- |
| `NODE_ENV` | `production` |
| `DATABASE_URL` | URL privada de PostgreSQL del proveedor |
| `DATABASE_SSL` | `true` |
| `TRUST_PROXY` | `1` al usar Render detrás de su proxy |
| `JWT_SECRET` | Secreto aleatorio de al menos 32 caracteres |
| `ADMIN_USERNAME` | Nombre del administrador inicial |
| `ADMIN_PASSWORD` | Contraseña única de 12 caracteres o más, solo para el primer arranque con la base vacía |
| `EMPLOYEE_USERNAME` | Opcional: usuario inicial de solo lectura |
| `EMPLOYEE_PASSWORD` | Opcional: contraseña única de 12 caracteres o más; quítala después de crear el empleado |
| `FRONTEND_URL` | Origen exacto de la web, por ejemplo `https://mi-inventario.vercel.app` |

El backend crea las tablas al iniciar. Las contraseñas se guardan como hash. Después de confirmar las cuentas, elimina `ADMIN_PASSWORD` y `EMPLOYEE_PASSWORD` de las variables del proveedor; no se necesitan cuando los usuarios ya existen.

### Interfaz en Vercel

- Importa el repositorio y selecciona `frontend` como directorio raíz.
- Configura `NEXT_PUBLIC_API_URL` con la URL HTTPS de la API.
- Configura `NEXT_PUBLIC_AUTH_ENABLED=true`.
- Vuelve al servicio de API y configura `FRONTEND_URL` con el dominio HTTPS de producción de Vercel.

No pongas secretos en variables `NEXT_PUBLIC_*`: Next.js las incluye en el código que recibe el navegador. Mantén `DATABASE_URL`, `JWT_SECRET` y la contraseña del administrador solo en el backend. El archivo [`backend/.env.production.example`](backend/.env.production.example) muestra el formato; no lo copies con sus valores de ejemplo.

Pasos detallados y límites de la configuración están en [`docs/despliegue-produccion.md`](docs/despliegue-produccion.md).

## Seguridad incluida

- Login con JWT de vida corta; administradores pueden modificar el inventario y empleados solo consultarlo.
- Hash bcrypt para la contraseña inicial; el repositorio no contiene credenciales.
- Helmet, validación estricta, consultas SQL parametrizadas y CORS por origen.
- Límite general de solicitudes y límite más estricto para el login, aplicado por ruta (no se salta con variantes de la URL como `/auth/login/`).
- Respuesta de login con el mismo costo exista o no el usuario, para no revelar qué cuentas existen.
- `/health` verifica que la API pueda consultar la base.
- Producción exige PostgreSQL, HTTPS en la configuración del frontend, un secreto JWT y credenciales iniciales.

Esta es una base para el despliegue académico. Antes de un uso comercial, revisa recuperación/rotación de contraseñas, política de retención y restauración de respaldos, monitoreo y almacenamiento del token del navegador.

## API

| Método | Ruta | Uso |
| --- | --- | --- |
| `GET` | `/health` | Estado de API y base |
| `POST` | `/auth/login` | Obtener token de acceso |
| `GET` | `/products` | Listar productos |
| `GET` | `/products/:id` | Consultar producto |
| `POST` | `/products` | Crear producto |
| `PATCH` | `/products/:id` | Actualizar producto |
| `DELETE` | `/products/:id` | Eliminar producto |

El login y health check son públicos. En producción, las rutas de productos requieren `Authorization: Bearer <token>`.

## Verificación

Desde `backend/`:

```powershell
npm.cmd test -- --runInBand
npm.cmd run test:e2e -- --runInBand
npm.cmd run build
npm.cmd run lint
npm.cmd audit --omit=dev
```

Desde `frontend/`:

```powershell
npm.cmd run lint
npm.cmd run build
npm.cmd audit --omit=dev
```
