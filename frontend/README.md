# Frontend: inventario de Blancos y Confecciones

Interfaz en Next.js (App Router) y React. La guía completa del proyecto está en el [README principal](../README.md).

## Estructura

| Ruta | Contenido |
| --- | --- |
| `app/page.tsx` | Monta `InventoryApp` |
| `app/globals.css` | Estilos (colores con contraste AA, texto de 12 px o más) |
| `components/InventoryApp.tsx` | Comprueba la sesión, renueva la cookie y decide entre login y panel |
| `components/Dashboard.tsx` | Estado del panel, sincronización cada 30 s y diálogos |
| `components/Catalog.tsx` | Búsqueda, filtros, tabla ordenable y paginación |
| `components/ProductForm.tsx` | Alta y edición con validación por campo y borrador |
| `components/*Dialog.tsx` | Movimientos, eliminar, usuarios, actividad y contraseña |
| `lib/api.ts` | Cliente de la API (`/api`, cookie de sesión, encabezado CSRF, tiempo límite) |
| `lib/product-form.ts`, `lib/format.ts`, `lib/errors.ts` | Lógica sin interfaz, con pruebas `*.test.mts` |
| `next.config.ts` | Reenvío de `/api`, CSP y encabezados de seguridad |

## Comandos

```powershell
npm.cmd run dev        # http://localhost:3000
npm.cmd run lint
npm.cmd run typecheck
npm.cmd test           # node --test, sin dependencias extra
npm.cmd run build
```

Para compilar mientras `npm run dev` está abierto: `$env:NEXT_DIST_DIR='.next-build'; npm.cmd run build`.

Esta versión de Next.js tiene cambios respecto a versiones anteriores; la documentación incluida está en `node_modules/next/dist/docs/`.
