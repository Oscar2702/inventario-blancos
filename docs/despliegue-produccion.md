# Preparación para producción

Esta guía deja la aplicación preparada para desplegarse; seguirla no publica automáticamente el sistema. La API requiere PostgreSQL administrado y HTTPS.

## Cómo se conectan las piezas

```
Navegador ──HTTPS──▶ Frontend (Vercel)  ──/api/* reenviado──▶ API (Render) ──▶ PostgreSQL
```

El navegador solo habla con el dominio del frontend. Next.js reenvía `/api/*` a la API, así que la cookie de sesión pertenece al dominio del frontend, es `SameSite=Strict` y no se necesita CORS con credenciales.

## 1. Preparar PostgreSQL

Provisiona PostgreSQL en el proveedor de hosting. Usa la URL privada desde la API cuando ambos servicios estén en la misma red, guárdala como secreto y configura `DATABASE_SSL=true` si el proveedor lo requiere. No subas una copia de `backend/data/postgres/` ni uses PGlite en producción.

La API aplica las migraciones pendientes al arrancar (ver [`arquitectura-y-api.md`](arquitectura-y-api.md#migraciones)). Antes de desplegar una versión con migraciones nuevas, crea un respaldo de la base.

## 2. Desplegar la API

Configuración sugerida para Render u otro servicio Node:

- Directorio raíz: `backend`
- Instalación: `npm ci`
- Compilación: `npm run build`
- Inicio: `npm run start:prod`
- Health check: `/health`

| Variable | Configuración |
| --- | --- |
| `NODE_ENV` | `production` |
| `PORT` | La asignada por el proveedor |
| `DATABASE_URL` | URL privada de PostgreSQL |
| `DATABASE_SSL` | `true` si la conexión usa TLS |
| `TRUST_PROXY` | Número de proxies confiables delante de la API (ver abajo) |
| `CLIENT_IP_HEADER` | Opcional: cabecera con la IP real del visitante, por ejemplo `cf-connecting-ip` (ver abajo) |
| `PROXY_SHARED_SECRET` | Secreto aleatorio, igual al del frontend, para aceptar la IP que reenvía (ver abajo) |
| `JWT_SECRET` | Secreto aleatorio único de 32 caracteres o más |
| `FRONTEND_URL` | Origen HTTPS exacto del frontend, sin ruta ni `/` final |
| `ADMIN_USERNAME` | Usuario inicial; solo se necesita al crear la primera cuenta |
| `ADMIN_PASSWORD` | Contraseña inicial única de 12 caracteres o más |

Las demás cuentas se crean desde la pantalla **Usuarios**. Tras comprobar el acceso, elimina `ADMIN_PASSWORD` de la configuración del proveedor y cambia la contraseña desde la app.

**IP real y límite de solicitudes.** El límite (5 intentos de login por minuto) se cuenta por IP, así que la API necesita la IP real del visitante y no la de un proxy. La API la elige en este orden:

1. **Desde el frontend:** `frontend/proxy.ts` toma la IP que escribe la plataforma (`x-real-ip` en Vercel) y la reenvía en `x-inventario-client-ip` junto con el secreto `PROXY_SHARED_SECRET`. La API solo la acepta si el secreto coincide. Esto es necesario porque Vercel reenvía el `X-Forwarded-For` que manda el visitante, que se puede inventar.
2. **`CLIENT_IP_HEADER`:** para solicitudes directas a la API. En Render (detrás de Cloudflare) usa `cf-connecting-ip`, que Cloudflare siempre reescribe.
3. **`TRUST_PROXY`:** número de proxies confiables, si no hay ninguna de las anteriores. No pongas un número mayor que los proxies reales: un visitante podría inventar su IP.

Genera el secreto compartido (una cadena aleatoria larga) y pon **el mismo valor** como `PROXY_SHARED_SECRET` en la API y en el frontend. Para revisar qué llega, pon `LOG_CLIENT_IP=true` en la API, haz unas solicitudes y mira los registros (`RateLimitGuard`); después **quita `LOG_CLIENT_IP`**, porque registra direcciones IP.

Configuración usada en Render + Vercel: `CLIENT_IP_HEADER=cf-connecting-ip`, `TRUST_PROXY=3` y `PROXY_SHARED_SECRET` en ambos servicios.

## 3. Desplegar el frontend

Directorio raíz `frontend` en Vercel u otro hosting Next.js:

| Variable | Configuración |
| --- | --- |
| `API_PROXY_TARGET` | URL HTTPS de la API, por ejemplo `https://inventario-api.onrender.com` |
| `NEXT_PUBLIC_API_URL` | `/api` (valor por defecto; no apuntes el navegador directo a la API) |
| `PROXY_SHARED_SECRET` | El mismo secreto que en la API; con él la API recibe la IP real del visitante |

Después, actualiza `FRONTEND_URL` en la API con el dominio HTTPS del frontend y reinicia el servicio.

`NEXT_PUBLIC_AUTH_ENABLED` ya no se usa: el frontend pregunta a la API si el login está activo. Las variables con prefijo `NEXT_PUBLIC_` son visibles para el navegador; nunca guardes allí secretos.

El frontend envía Content-Security-Policy, `X-Frame-Options: DENY`, `nosniff`, Referrer-Policy, Permissions-Policy y HSTS (configurados en `frontend/next.config.ts`).

## 4. Comprobación posterior

1. `https://<dominio-api>/health` debe devolver `{"status":"ok","database":"ok"}`.
2. Abre el dominio del frontend: debe aparecer el inicio de sesión.
3. Inicia sesión. En las herramientas del navegador (Aplicación → Cookies) la cookie `inventario_session` debe aparecer con `HttpOnly`, `Secure` y `SameSite=Strict`.
4. Crea un producto de prueba, registra una venta y confirma que aparece en **Actividad**.
5. Crea una cuenta de empleado y comprueba que puede registrar movimientos pero no editar productos.
6. Revisa los registros del proveedor y programa copias de seguridad de PostgreSQL.

## Integración continua

`.github/workflows/ci.yml` ejecuta en cada push y pull request: lint, compilación, pruebas unitarias y de extremo a extremo del backend (con PGlite en memoria), y lint, revisión de tipos, pruebas y compilación del frontend. Conviene proteger la rama principal en GitHub para exigir que pase antes de fusionar.

## Operación y límites

- El limitador de solicitudes vive en memoria. Con varias instancias de la API, reemplázalo por uno compartido (por ejemplo Redis).
- La CSP permite scripts en línea (`'unsafe-inline'`) porque Next.js los genera sin nonces. Para quitarlo habría que generar nonces por solicitud, lo que impide servir la página como estática.
- Configura copias de seguridad, alertas y un procedimiento probado de restauración.

## Bases de datos dentro de OneDrive

OneDrive puede bloquear archivos mientras los sincroniza o subir copias a medio escribir, así que ninguna base en uso debe vivir dentro de una carpeta sincronizada.

- El servidor PostgreSQL de la laptop (servicio `postgresql-x64-18`) guarda sus datos en `C:\Program Files\PostgreSQL\18\data`, fuera de OneDrive. No hay que moverlo.
- La carpeta `postgres/` en la raíz del repositorio es una copia antigua de PGlite que ya no usa el backend (está en `.gitignore` y nunca se subió). Si ya no necesitas esos datos, puedes moverla fuera de OneDrive o borrarla.
- Si vuelves a usar PGlite (sin `DATABASE_URL`), apunta `PGLITE_DATA_DIR` a una carpeta fuera de OneDrive, por ejemplo `C:/inventario-data/pglite`.

Los comandos de desarrollo local y la conexión con pgAdmin están en el [README](../README.md).
