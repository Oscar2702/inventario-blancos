# Arquitectura y API

## Componentes

El sistema separa la interfaz, la API y la persistencia:

- **Frontend:** Next.js con React y TypeScript. Presenta el inicio de sesión y el panel para buscar, crear, editar y eliminar productos.
- **API:** NestJS expone endpoints REST, valida los cuerpos de las solicitudes, aplica autenticación y ejecuta consultas parametrizadas.
- **Base de datos:** PostgreSQL. En desarrollo sin `DATABASE_URL`, la API usa PGlite persistente en `backend/data/postgres/`; en producción `DATABASE_URL` es obligatorio.

En desarrollo el navegador llama a `/api`; Next.js reenvía esa ruta a `API_PROXY_TARGET` (por defecto `http://127.0.0.1:4000`). Esto evita fijar la IP de la laptop en el navegador y permite abrir el frontend desde otro equipo en la misma red. Para producción se configura `NEXT_PUBLIC_API_URL` con el origen HTTPS de la API y `FRONTEND_URL` con el origen HTTPS exacto del frontend.

El catálogo se vuelve a consultar cada 3 segundos mientras la pestaña está visible y sincroniza al regresar a ella. La pantalla muestra la hora de la última actualización; no hace falta recargar el navegador para ver altas, cambios o eliminaciones hechos desde otro equipo.

## Modelo de datos

### `products`

| Campo | Tipo | Regla |
| --- | --- | --- |
| `id` | integer | Identificador generado y llave primaria |
| `name` | varchar(80) | Obligatorio, no vacío |
| `category` | varchar(80) | Obligatorio, no vacío |
| `price` | numeric(12,2) | Obligatorio, entre 0 y 9,999,999,999.99 |
| `quantity` | integer | Obligatorio, entero no negativo |
| `minimum_stock` | integer | Obligatorio, entero no negativo |
| `description` | text | Opcional |
| `created_at` | timestamptz | Fecha de alta generada por PostgreSQL |

### `users`

Contiene `id`, `username` único, `password_hash` y `role` (`admin` o `employee`). La contraseña se almacena con bcrypt; el hash nunca se devuelve en la respuesta de login.

`minimum_stock` es el umbral de reabastecimiento: las existencias pueden quedar por debajo de él (incluso en 0), y la interfaz marca el producto como "Reponer" cuando `quantity <= minimum_stock` y "Agotado" cuando `quantity = 0`. La restricción anterior `products_minimum_stock_le_quantity` se elimina al iniciar el backend. El formulario sugiere categorías habituales de blancos y confecciones, conserva las categorías que ya existen y permite agregar una nueva.

## Permisos por rol

| Rol | Consultar inventario | Crear, editar o eliminar |
| --- | --- | --- |
| `admin` | Sí | Sí |
| `employee` | Sí | No; la API responde `403` |

Con autenticación activa, la cuenta opcional de empleado se siembra una sola vez con `EMPLOYEE_USERNAME` y `EMPLOYEE_PASSWORD` en el backend. La contraseña se guarda como hash; elimina la variable de contraseña después de crear la cuenta.

## Endpoints

| Método | Ruta | Acceso | Resultado |
| --- | --- | --- | --- |
| `GET` | `/health` | Público | Estado de la API y conexión a la base |
| `POST` | `/auth/login` | Público | JWT para una credencial válida |
| `GET` | `/products` | Requiere JWT si la autenticación está activa | Lista de productos |
| `GET` | `/products/:id` | Requiere JWT si está activa | Producto o `404` |
| `POST` | `/products` | Requiere JWT si está activa | Producto creado (`201`) |
| `PATCH` | `/products/:id` | Requiere JWT si está activa | Producto actualizado |
| `DELETE` | `/products/:id` | Requiere JWT si está activa | Confirmación de eliminación |

Para las rutas protegidas envía `Authorization: Bearer <token>`. La API valida los datos con una lista permitida de propiedades; rechaza campos desconocidos, cadenas vacías, tipos incorrectos, cantidades fuera del rango de `INTEGER` y precios fuera del rango de `NUMERIC(12,2)`. Los errores de validación responden `400`, credenciales inválidas `401`, recursos inexistentes `404` y una base no disponible en health `503`.

## Seguridad y límites conocidos

- `ValidationPipe` usa `whitelist` y `forbidNonWhitelisted`.
- Helmet establece encabezados HTTP de seguridad; CORS solo permite los orígenes configurados.
- Las consultas SQL usan parámetros, no concatenan valores del usuario.
- JWT expira en 15 minutos y el frontend conserva el token en `sessionStorage` hasta cerrar la pestaña o vencer la sesión.
- La autenticación está activa por defecto. Solo se desactiva fuera de producción con `AUTH_ENABLED=false`; con `NODE_ENV=production` siempre está activa. Sin `JWT_SECRET` fuera de producción se genera un secreto aleatorio por proceso; en producción es obligatorio (32 caracteres o más). Los tokens se firman y verifican solo con HS256.
- El guard de límite de solicitudes está en memoria por proceso (5 solicitudes de login y 120 generales por minuto e IP). El límite de login se asigna a la ruta con el decorador `@RateLimit`, así que las variantes de URL (`/auth/login/`, `/AUTH/LOGIN`) comparten el mismo contador. En despliegues con varias instancias se debe sustituir por un limitador compartido, por ejemplo Redis.
- El usuario inicial solo se crea al arrancar con una tabla de usuarios vacía y `ADMIN_USERNAME` / `ADMIN_PASSWORD` válidos. Cambia la contraseña inicial y elimina la variable de contraseña del proveedor tras confirmar el acceso.
- La aplicación no incluye todavía recuperación de contraseña, roles configurables, historial de movimientos ni exportación de reportes.

Consulta [`despliegue-produccion.md`](despliegue-produccion.md) para preparar variables y servicios.
