# Despliegue

Así está publicada la aplicación:

```
Navegador ──▶ Página (Vercel) ──/api──▶ API (Render) ──▶ PostgreSQL (Neon)
```

El navegador solo habla con la página; ella reenvía `/api` a la API.

## 1. Base de datos (Neon)

Crea un proyecto PostgreSQL y copia su URL de conexión.

## 2. API (Render)

Nuevo **Web Service** desde el repositorio:

- Directorio raíz: `backend`
- Compilación: `npm ci && npm run build`
- Inicio: `npm run start:prod`
- Health check: `/health`

| Variable | Valor |
| --- | --- |
| `NODE_ENV` | `production` |
| `DATABASE_URL` | URL de Neon |
| `DATABASE_SSL` | `true` |
| `JWT_SECRET` | Texto aleatorio de 32 caracteres o más |
| `FRONTEND_URL` | Dirección de la página, por ejemplo `https://inventario-blancos.vercel.app` |
| `ADMIN_USERNAME` | Usuario del primer administrador |
| `ADMIN_PASSWORD` | Contraseña inicial (12+ caracteres). Quítala después del primer inicio de sesión. |
| `PROXY_SHARED_SECRET` | Texto aleatorio largo; el mismo en Vercel |
| `CLIENT_IP_HEADER` | `cf-connecting-ip` |
| `TRUST_PROXY` | `3` |

Las últimas tres sirven para que el límite de intentos de inicio de sesión cuente la IP real de cada visitante.

## 3. Página (Vercel)

Importa el repositorio con directorio raíz `frontend`.

| Variable | Valor |
| --- | --- |
| `API_PROXY_TARGET` | Dirección de la API en Render, por ejemplo `https://inventario-api.onrender.com` |
| `PROXY_SHARED_SECRET` | El mismo valor que en Render |

No guardes secretos en variables que empiecen con `NEXT_PUBLIC_`: el navegador puede verlas.

## 4. Comprobar

1. `https://<api>/health` debe responder `{"status":"ok","database":"ok"}`.
2. Abre la página, inicia sesión y crea un producto de prueba.
3. Crea una cuenta de empleado desde **Usuarios** y comprueba que no puede editar productos.

Cada push a `main` corre las pruebas en GitHub Actions y Vercel y Render se actualizan solos.
