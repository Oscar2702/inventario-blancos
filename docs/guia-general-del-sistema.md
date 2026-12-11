# Guía general del sistema de inventario

**Blancos y Confecciones**  
Descripción para usuarios y colaboradores  
Proyecto académico, 30 de noviembre de 2026

## ¿Qué es el sistema?

Es una aplicación web académica para llevar el catálogo y las existencias de una tienda de blancos y confecciones. Permite consultar y mantener los productos desde un panel central. La información se conserva en una base de datos PostgreSQL.

## Pantallas principales

| Pantalla | Qué permite hacer |
| --- | --- |
| Inicio de sesión | Entrar con la cuenta autorizada de administrador. Al iniciar sesión correctamente se abre el panel. |
| Panel de inventario | Ver un resumen de productos, registrar o editar productos, buscar y filtrar el catálogo, y eliminar registros. |

## Funciones del panel

- **Resumen:** muestra productos registrados, unidades disponibles, productos en o debajo del stock mínimo y el valor estimado del inventario.
- **Productos:** guarda nombre, categoría, precio, existencias, stock mínimo y una descripción opcional.
- **Búsqueda y filtros:** permite buscar por nombre y categoría y mostrar una categoría a la vez.
- **Estado de existencias:** marca para reabastecer los productos cuya cantidad es igual o menor al mínimo configurado.
- **Acciones:** permite crear productos, editar sus datos y eliminarlos con confirmación.

## Tecnologías

| Componente | Tecnología y función |
| --- | --- |
| Interfaz web | Next.js 16, React 19, TypeScript y Tailwind CSS. Presenta el login y el panel adaptable a distintos tamaños de pantalla. |
| API | NestJS 12 sobre Node.js y TypeScript. Expone rutas REST que reciben y responden datos JSON. |
| Base de datos | PostgreSQL. En la laptop está instalado localmente; el backend usa el driver `pg`. En desarrollo también puede usar PGlite si no se configura una URL PostgreSQL. |
| Herramientas | Visual Studio Code para editar y ejecutar el proyecto; pgAdmin para explorar la base PostgreSQL local. |

## Cómo trabajan juntas las partes

El navegador carga Next.js en el puerto 3000. La interfaz envía solicitudes a la ruta `/api`; Next.js las reenvía al backend NestJS, que normalmente escucha en el puerto 4000. El backend valida los datos y consulta PostgreSQL. El navegador nunca se conecta directamente a la base de datos.

## Datos y seguridad

- **Productos:** cada producto tiene identificador, nombre, categoría, precio, cantidad, mínimo de stock, descripción y fecha de creación.
- **Cuenta:** el sistema contempla un rol de administrador. La contraseña se guarda como hash bcrypt; el acceso a la API usa tokens JWT.
- **Protecciones:** la API valida los datos, usa consultas SQL parametrizadas, aplica cabeceras Helmet y limita solicitudes repetidas.
- **Credenciales:** las claves y variables privadas se guardan en archivos `.env` locales y no deben compartirse ni subirse a GitHub.

## Cómo usarlo en la laptop

Se necesitan dos procesos activos. Desde la carpeta del proyecto, abre dos terminales de PowerShell:

**Terminal 1, backend:**

```powershell
cd backend
npm.cmd run start:dev
```

**Terminal 2, frontend:**

```powershell
cd frontend
npm.cmd run dev
```

Luego abre `http://localhost:3000` en la laptop. Para mostrarlo en otro dispositivo conectado a la misma red, usa `http://IP-DE-LA-LAPTOP:3000`. Consulta la dirección IPv4 con `ipconfig` en PowerShell. El puerto 4000 corresponde a la API, no a la página de la aplicación.

La contraseña del administrador puede cambiarse desde `backend` ejecutando `npm.cmd run admin:password`. El comando pide la contraseña nueva dos veces y no la muestra mientras se escribe.

## Alcance actual y límites

El sistema cubre un catálogo de productos con cantidades disponibles y controles básicos de bajo stock. No incluye todavía registro de entradas y salidas por movimiento, ventas o compras, reportes descargables, exportación a Excel, recuperación de contraseña ni administración de varios usuarios.

El repositorio incluye una guía para preparar el despliegue del frontend, la API y PostgreSQL en servicios de hosting. La aplicación aún no está publicada en Internet; para producción necesita completar la configuración del proveedor, dominios HTTPS, secretos y una base PostgreSQL administrada.

## Documentación relacionada

- [`README.md`](../README.md): pasos locales y visión general.
- [`arquitectura-y-api.md`](arquitectura-y-api.md): componentes y rutas de la API.
- [`despliegue-produccion.md`](despliegue-produccion.md): preparación para hosting.
