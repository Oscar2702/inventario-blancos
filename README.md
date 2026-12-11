# Inventario – Blancos & Confecciones

Aplicación web para llevar el inventario de una tienda de blancos: catálogo de productos, ventas, entradas de mercancía, ajustes, papelera, bitácora y cuentas con roles.

**Página en línea:** https://inventario-blancos.vercel.app

> La primera carga puede tardar unos 50 segundos si nadie la ha usado en un rato (el servidor gratuito se "duerme"). Después funciona normal.

## Qué puede hacer cada cuenta

| Rol | Consultar inventario | Registrar ventas, entradas y ajustes | Agregar, editar o eliminar productos | Usuarios y bitácora |
| --- | --- | --- | --- | --- |
| Administrador | Sí | Sí | Sí | Sí |
| Empleado | Sí | Sí | No | No |

- Las cuentas nuevas las crea un administrador desde **Usuarios**.
- Cada persona cambia su contraseña con el botón **Contraseña**.

Guía de uso paso a paso: [`docs/guia-de-uso.md`](docs/guia-de-uso.md).

## Tecnologías

- **Interfaz:** Next.js + React (publicada en Vercel).
- **API:** NestJS (publicada en Render).
- **Base de datos:** PostgreSQL (Neon).

## Instalarlo en tu computadora

Necesitas [Node.js](https://nodejs.org) 24 o posterior y [Git](https://git-scm.com).

**1. Descargar el proyecto**

```powershell
git clone https://github.com/Oscar2702/inventario-blancos.git
cd inventario-blancos
```

**2. Iniciar la API** (en una terminal)

```powershell
cd backend
npm install
Copy-Item .env.example .env
npm run start:dev
```

**3. Iniciar la página** (en otra terminal, desde la carpeta `inventario-blancos`)

```powershell
cd frontend
npm install
Copy-Item .env.example .env.local
npm run dev
```

**4. Abrir** http://localhost:3000

No necesitas instalar una base de datos: la API crea una sola en `backend/data/`.

Con la configuración de ejemplo entras directo como administrador, sin inicio de sesión. Para probarlo con usuarios y contraseñas, abre `backend/.env`, borra la línea `AUTH_ENABLED=false`, quita el `#` de `JWT_SECRET`, `ADMIN_USERNAME` y `ADMIN_PASSWORD`, ponles tus propios valores y reinicia la API.

En Mac o Linux usa `cp` en lugar de `Copy-Item`. Para detener todo, pulsa `Ctrl+C` en las dos terminales.
