# Guía general del sistema de inventario

**Blancos y Confecciones**  
Descripción para usuarios y colaboradores  
Proyecto académico, actualizado el 11 de diciembre de 2026

## ¿Qué es el sistema?

Es una aplicación web académica para llevar el catálogo y las existencias de una tienda de blancos y confecciones. Permite consultar y mantener los productos desde un panel central. La información se conserva en una base de datos PostgreSQL.

## Pantallas principales

| Pantalla | Qué permite hacer |
| --- | --- |
| Inicio de sesión | Entrar con una cuenta de administrador o de empleado. La sesión se mantiene mientras la página está abierta y se cierra sola tras 15 minutos con la página cerrada. |
| Panel de inventario | Resumen, catálogo, formulario de productos y acceso a movimientos, papelera, usuarios, actividad y cambio de contraseña. |

## Funciones del panel

- **Resumen:** productos registrados, piezas disponibles, productos por reabastecer (al pulsarlo filtra el catálogo) y valor del inventario a precio de venta y, si hay costos, a costo.
- **Productos:** nombre, categoría, medida, color, SKU opcional, precio de venta, costo opcional (muestra la ganancia por pieza), existencias, stock mínimo y descripción.
- **Movimientos:** registrar ventas, entradas de mercancía y ajustes por conteo. Cada producto guarda su historial con quién lo hizo y cuándo. Los empleados también pueden registrarlos.
- **Búsqueda, filtros y orden:** busca en nombre, categoría, descripción, SKU, medida y color; filtra por categoría y estado; ordena por nombre, precio, existencias o fecha. El catálogo se muestra en páginas de 20 productos.
- **Estado de existencias:** «Reponer» cuando la cantidad es igual o menor al mínimo y «Agotado» en 0.
- **Papelera:** los productos eliminados se pueden restaurar desde el filtro «Papelera» o con «Deshacer» justo después de eliminarlos.
- **Usuarios (administradores):** crear cuentas, cambiar el rol, desactivar cuentas y asignar contraseñas nuevas.
- **Actividad (administradores):** bitácora de altas, cambios, eliminaciones, movimientos y cambios de cuentas.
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

- **Tablas:** productos, movimientos de existencias, usuarios y bitácora. Los cambios de estructura se aplican con migraciones versionadas al iniciar la API.
- **Cuentas:** roles de administrador y empleado. Las contraseñas se guardan como hash bcrypt. La sesión viaja en una cookie que el código de la página no puede leer; al cambiar la contraseña o desactivar una cuenta se cierran sus sesiones.
- **Protecciones:** validación de datos, consultas SQL parametrizadas, protección contra solicitudes falsificadas desde otros sitios, política de seguridad de contenido, cabeceras Helmet y límite de solicitudes repetidas.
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

Cada usuario cambia su contraseña con el botón **Contraseña** del panel. Si el administrador pierde el acceso, puede cambiarla desde `backend` con `npm.cmd run admin:password`.

## Alcance actual y límites

El sistema cubre el catálogo con variantes, existencias con historial de movimientos, papelera, varias cuentas con roles y bitácora. No incluye todavía punto de venta con tickets, reportes descargables, exportación a Excel ni recuperación de contraseña por correo.

El repositorio incluye una guía para preparar el despliegue del frontend, la API y PostgreSQL en servicios de hosting. La aplicación aún no está publicada en Internet; para producción necesita completar la configuración del proveedor, dominios HTTPS, secretos y una base PostgreSQL administrada.

## Documentación relacionada

- [`README.md`](../README.md): pasos locales y visión general.
- [`arquitectura-y-api.md`](arquitectura-y-api.md): componentes y rutas de la API.
- [`despliegue-produccion.md`](despliegue-produccion.md): preparación para hosting.
