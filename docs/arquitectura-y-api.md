# Arquitectura y API

## Componentes

- **Frontend:** Next.js con React y TypeScript. `app/page.tsx` monta `components/InventoryApp.tsx`, que resuelve la sesión y muestra `LoginScreen` o `Dashboard`. El panel se divide en `Catalog`, `ProductForm` y diálogos (`MovementDialog`, `ConfirmDeleteDialog`, `UsersDialog`, `ActivityDialog`, `PasswordDialog`). La lógica sin interfaz vive en `lib/` (cliente de API, validación del formulario, formatos y mensajes de error) y tiene pruebas con `node --test`.
- **API:** NestJS. Módulos `auth`, `products`, `users`, `audit` y `database`. Valida los cuerpos con `ValidationPipe` global, aplica autenticación, roles y límite de solicitudes como guards globales y ejecuta consultas parametrizadas.
- **Base de datos:** PostgreSQL. En desarrollo sin `DATABASE_URL`, la API usa PGlite persistente en `backend/data/postgres/`; en producción `DATABASE_URL` es obligatorio.

El navegador siempre llama a `/api` en el mismo dominio del frontend; Next.js reenvía esas solicitudes a `API_PROXY_TARGET`. Así la cookie de sesión es del propio sitio (`SameSite=Strict`) y no hace falta CORS con credenciales.

El catálogo se consulta de nuevo cada 30 segundos mientras la pestaña está visible y al volver a ella. Cada cambio hecho en esta pantalla recarga la página actual de inmediato.

## Migraciones

`backend/src/database/migrations.ts` contiene la lista ordenada de migraciones. Al iniciar, la API toma un candado de PostgreSQL (`pg_advisory_xact_lock`) para que dos instancias no migren a la vez y aplica, cada una en su propia transacción, las que no estén en `schema_migrations`.

| Versión | Contenido |
| --- | --- |
| `001_esquema_inicial` | Tablas `products` y `users` (compatibles con bases creadas antes de las migraciones) y eliminación de la regla antigua `minimum_stock <= quantity` |
| `002_variantes_movimientos_bitacora` | SKU, medida, color, costo, `updated_at` y `deleted_at` en productos; `active` y `token_version` en usuarios; tablas `stock_movements` y `audit_log`; índices únicos |

Para un cambio de esquema nuevo agrega una migración al final de la lista; nunca edites una ya publicada.

## Modelo de datos

### `products`

| Campo | Tipo | Regla |
| --- | --- | --- |
| `id` | integer | Llave primaria generada |
| `name`, `category` | varchar(80) | Obligatorios |
| `sku` | varchar(40) | Opcional; letras, números, `.`, `_` y `-`; único sin distinguir mayúsculas entre productos no eliminados |
| `size`, `color` | varchar(40) | Opcionales; forman la variante |
| `price` | numeric(12,2) | Obligatorio, 0 a 9,999,999,999.99 |
| `cost_price` | numeric(12,2) | Opcional, mismo rango |
| `quantity`, `minimum_stock` | integer | Obligatorios, no negativos |
| `description` | text | Opcional, hasta 150 caracteres desde la API |
| `created_at`, `updated_at` | timestamptz | Automáticos |
| `deleted_at` | timestamptz | Fecha de envío a la papelera; `NULL` si está activo |

No puede haber dos productos activos con el mismo nombre, medida y color (sin distinguir mayúsculas). Si una base antigua ya tenía duplicados, el índice único no se crea pero la API sigue impidiendo nuevos duplicados; esos productos se pueden seguir editando mientras no se cambie su nombre o variante.

El estado se calcula en la API: `out` con 0 piezas, `low` cuando `quantity <= minimum_stock` y `ok` en otro caso.

### `stock_movements`

`product_id`, `user_id` (y `username` como copia), `type` (`entrada`, `venta`, `ajuste`), `quantity_change` (positivo o negativo, nunca 0), `quantity_after`, `note` y `created_at`. Se crean al registrar un producto con existencias iniciales, al registrar un movimiento y cuando un administrador cambia la cantidad al editar. Una venta mayor que las existencias responde `409`.

### `users`

`id`, `username` único, `password_hash` (bcrypt), `role` (`admin` o `employee`), `active`, `token_version`, `created_at` y `updated_at`. Cambiar la contraseña o desactivar la cuenta incrementa `token_version`, lo que invalida las sesiones abiertas. Un administrador no puede quitarse su propio rol ni desactivarse.

### `audit_log`

`user_id`, `username`, `action` (`product.create`, `product.update`, `product.delete`, `product.restore`, `stock.movement`, `user.create`, `user.update`, `user.password`, `auth.password`), `entity`, `entity_id`, `details` (JSON con los valores anteriores y nuevos) y `created_at`. Nunca se guardan contraseñas ni hashes.

## Sesión

1. `POST /auth/login` valida la contraseña y responde con la cookie `inventario_session` (`HttpOnly`, `SameSite=Strict`, `Path=/`, `Secure` en producción o con `COOKIE_SECURE=true`, 15 minutos). El cuerpo solo contiene el usuario.
2. Cada solicitud acepta el token de la cookie o de `Authorization: Bearer` (para clientes de API). El guard verifica la firma HS256 y consulta la base: la cuenta debe estar activa y su `token_version` debe coincidir. El rol se toma de la base.
3. Las solicitudes de escritura que usan la cookie deben incluir `X-Requested-With: inventario` (protección CSRF); si falta, la API responde `403`.
4. El frontend llama a `POST /auth/refresh` cada 5 minutos mientras la pestaña está visible y al volver a ella. La sesión no se renueva más allá de 12 horas desde el login.
5. `POST /auth/logout` borra la cookie.

Con `AUTH_ENABLED=false` (solo fuera de producción) la API trata todas las solicitudes como un administrador de desarrollo y el frontend lo indica con un aviso.

## Endpoints

| Método | Ruta | Acceso | Resultado |
| --- | --- | --- | --- |
| `GET` | `/health` | Público | Estado de la API y la base |
| `POST` | `/auth/login` | Público, 5 por minuto | `{ user, expiresIn }` y cookie |
| `GET` | `/auth/me` | Sesión | `{ user, authEnabled }`; `401` sin sesión |
| `POST` | `/auth/refresh` | Sesión | Cookie renovada |
| `POST` | `/auth/logout` | Público | Cookie borrada |
| `POST` | `/auth/password` | Sesión, 5 por minuto | `{ currentPassword, newPassword }` (12+ caracteres) |
| `GET` | `/products` | Sesión | `{ items, total, page, pageSize, totalPages }` |
| `GET` | `/products/summary` | Sesión | Totales, valor a precio y a costo, categorías, papelera |
| `GET` | `/products/:id` | Sesión | Producto o `404` |
| `POST` | `/products` | Admin | Producto creado (`201`) |
| `PATCH` | `/products/:id` | Admin | Producto actualizado |
| `DELETE` | `/products/:id` | Admin | Producto enviado a la papelera |
| `POST` | `/products/:id/restore` | Admin | Producto restaurado |
| `GET` | `/products/:id/movements` | Sesión | Últimos 50 movimientos |
| `POST` | `/products/:id/movements` | Sesión | `{ type, quantity, note? }` → `{ product, movement }` |
| `GET` | `/users` | Admin | Cuentas |
| `POST` | `/users` | Admin | `{ username, password, role }` |
| `PATCH` | `/users/:id` | Admin | `{ role?, active?, password? }` |
| `GET` | `/audit` | Admin | Bitácora paginada |

Parámetros de `GET /products`: `page`, `pageSize` (1–100, por defecto 20), `search` (busca en nombre, categoría, descripción, SKU, medida y color), `category`, `status` (`all`, `low`, `out`, `deleted`; `deleted` solo admin), `sort` (`name`, `category`, `price`, `quantity`, `createdAt`, `updatedAt`) y `order` (`asc`, `desc`).

En un movimiento, `quantity` son las piezas vendidas o recibidas (1 o más) o, para `ajuste`, las existencias contadas (0 o más).

Códigos: `400` validación o identificador inválido (por ejemplo `/products/99999999999`), `401` sin sesión o sesión vencida, `403` sin permiso o sin el encabezado CSRF, `404` inexistente, `409` duplicado o existencias insuficientes, `429` demasiadas solicitudes, `503` base no disponible en health.

## Seguridad y límites conocidos

- `ValidationPipe` global con `whitelist`, `forbidNonWhitelisted` y `transform`.
- Helmet en la API; CSP y encabezados de seguridad en `frontend/next.config.ts`. La CSP permite `'unsafe-inline'` en scripts porque Next.js los genera en línea sin nonces.
- Consultas parametrizadas; los comodines `%` y `_` de la búsqueda se escapan.
- El limitador de solicitudes es en memoria por proceso. Con varias instancias se necesita uno compartido.
- Sin `JWT_SECRET` fuera de producción se genera un secreto aleatorio por proceso; en producción es obligatorio (32 caracteres o más).
- No incluye recuperación de contraseña por correo ni exportación de reportes.

Consulta [`despliegue-produccion.md`](despliegue-produccion.md) para preparar variables y servicios.
