# MyLuz · Consultorio Médico y Botica

Aplicación web funcional: **Node.js (Express) + PostgreSQL**, lista para Railway.
El frontend (Tailwind + las mismas pantallas del prototipo) lo sirve el propio servidor.

## Qué hace cada módulo
| Pantalla | Funcionalidad real |
|---|---|
| `login.html` | Autenticación con usuarios en BD (bcrypt) y sesión en cookie httpOnly. Roles: `admin` y `vendedor`. |
| `index.html` | Resumen por fecha: ingresos, ventas por vendedor, alertas de stock/vencimiento, última consulta del chatbot. |
| `registrar-venta.html` | POS: valida stock y vencimiento en el servidor, descuenta stock en una transacción. **Si no hay red, la venta se guarda en una cola local y se sincroniza sola** (sin duplicarse). |
| `catalogo-inventario.html` | Alta, edición y baja lógica de medicamentos (solo admin). |
| `registrar-compra.html` | Compras a proveedores: incrementa stock en una transacción (solo admin). Alta de proveedores con RUC de 11 dígitos. |
| `chatbot.html` | Chatbot público (horarios y disponibilidad de venta libre; productos con receta se derivan a mostrador). Cada consulta queda auditada en `chatbot_log`, visible para el admin. |

Permisos: el **vendedor** puede vender y consultar inventario; **compras, proveedores, edición de catálogo y logs del chatbot** son solo del administrador (validado en el servidor, no solo en la interfaz).

## Despliegue en Railway
1. Suba esta carpeta a un repositorio de GitHub (el `.gitignore` ya excluye `node_modules` y `.env`).
2. En Railway: **New Project → Deploy from GitHub repo** y elija el repositorio.
3. En el mismo proyecto: **+ New → Database → Add PostgreSQL**.
4. En el servicio web → **Variables**:
   - `DATABASE_URL` = `${{Postgres.DATABASE_URL}}` (referencia al servicio de base de datos; ajuste "Postgres" si lo renombró)
   - `JWT_SECRET` = una cadena larga y aleatoria
   - `ADMIN_PASSWORD` y `VENDEDOR_PASSWORD` = contraseñas iniciales
5. En **Settings → Networking → Generate Domain** para obtener la URL pública.
6. (Opcional) **Settings → Healthcheck Path** = `/health`.

En el primer arranque el servidor crea las tablas (`db/schema.sql`) y los datos iniciales. Usuarios creados: `mcoz_admin` (admin) y `jquispe` (vendedor). Si no definió las contraseñas, se generan y se imprimen **una sola vez** en los logs de Railway.
`SEED_DEMO=false` evita cargar medicamentos y proveedores de ejemplo.

## Ejecución local
```bash
npm install
cp .env.example .env     # edite DATABASE_URL, JWT_SECRET y contraseñas
npm run dev              # requiere Node 20.6+ y un PostgreSQL local
```
Abrir http://localhost:3000

## Estructura
```
server.js            arranque, rutas y manejo de errores
src/                 db, auth (JWT), init (esquema + semilla), routes/*
db/schema.sql        tablas: rol, usuario, producto, cliente, venta, detalle_venta,
                     proveedor, compra, detalle_compra, chatbot_log
public/              pantallas HTML + assets/js/common.js (barra lateral, API, cola offline)
```

## Limitaciones conocidas
- Tailwind se carga por CDN, como en el prototipo. Es válido para este proyecto, pero Tailwind recomienda compilarlo para producción de alto tráfico.
- La cola offline vive en el navegador (localStorage) de cada equipo. Al sincronizar, el precio se toma del catálogo vigente y se rechaza la venta si ya no hay stock.
- No hay emisión de comprobantes SUNAT (fuera de alcance, según la nota del prototipo).
- No hay pantalla para gestionar usuarios; se crean al inicio. Para añadir más, inserte filas en `usuario` con un hash bcrypt.
- Los datos de ejemplo usan fechas de vencimiento ficticias; "Amoxicilina Suspensión" se siembra venciendo en 25 días para que la alerta sea visible.
