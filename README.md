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
