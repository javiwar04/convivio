# Convivio · Rifas digitales de Hoteles de Petén

Aplicación web para registrar a los asistentes con un código QR y sortear ganadores en los convivios, sin papelitos ni tómbolas.

Tiene tres interfaces independientes conectadas a la misma base de datos:

| Interfaz | Dirección | Quién la usa |
|---|---|---|
| **Registro** | `/r/<código-del-evento>` (la abre el QR) | Colaboradores, desde su celular, sin iniciar sesión |
| **Panel de administración** | `/admin` | El organizador, desde su celular o computadora (con usuario y contraseña) |
| **Pantalla de proyección** | `/pantalla/<token>` | Computadora conectada al proyector o televisor (16:9) |

Tecnología: Next.js 16 (React 19, TypeScript), Tailwind CSS 4, PostgreSQL, Server-Sent Events con `LISTEN/NOTIFY` de PostgreSQL para el tiempo real.

---

## 1. Instalación local (para probar)

Requisitos: **Node.js 20 o superior**. No hace falta instalar PostgreSQL: el proyecto incluye uno local para pruebas.

```powershell
npm install
```

1. Copie `.env.example` a `.env` y complete los valores (para pruebas locales use la sección de abajo).
2. En una terminal, levante la base de datos local (déjela abierta):
   ```powershell
   npm run db:local
   ```
   Los datos se guardan en `%LOCALAPPDATA%\convivio-pgdata`, **fuera de OneDrive**, para que la sincronización no dañe la base de datos.
3. En otra terminal, cree las tablas, los catálogos y el usuario administrador:
   ```powershell
   npm run db:migrate
   ```
4. Compile e inicie:
   ```powershell
   npm run build
   ```
   ```powershell
   npm start
   ```
5. Abra <http://localhost:3100/admin> e inicie sesión con `ADMIN_USER` / `ADMIN_PASSWORD` del archivo `.env`.

`.env` para uso local:

```
DATABASE_URL=postgres://postgres:postgres@localhost:5433/convivio
DATABASE_SSL=false
SESSION_SECRET=<texto aleatorio de 32+ caracteres>
ADMIN_USER=admin
ADMIN_PASSWORD=<contraseña de 10+ caracteres>
PUBLIC_URL=
```

> En `localhost` los teléfonos **no** pueden abrir el QR. Para el evento real use una dirección pública con HTTPS (sección 3).

### Probar con datos ficticios

En **Eventos → Crear evento de demostración** se crea un evento con 120 participantes ficticios, marcado como «Demostración» y separado de los eventos reales. Los eventos de demostración pueden eliminarse; los reales no (se conservan como historial).

---

## 2. Variables de entorno

| Variable | Obligatoria | Descripción |
|---|---|---|
| `DATABASE_URL` | Sí | Cadena de conexión a PostgreSQL 14 o superior |
| `DATABASE_SSL` | No | `true` si el proveedor exige SSL (Neon, Supabase, Railway, Render…) |
| `SESSION_SECRET` | Sí | Secreto para firmar las sesiones. Mínimo 32 caracteres aleatorios |
| `ADMIN_USER` / `ADMIN_PASSWORD` | Para el primer arranque | `npm run db:migrate` crea este administrador si no existe. Con `ADMIN_RESET_PASSWORD=true` actualiza su contraseña |
| `PUBLIC_URL` | Recomendada en producción | Dirección pública HTTPS (ej. `https://rifas.hotelesdepeten.com`). Es la que va dentro del QR |
| `PORT` | No | Puerto del servidor (predeterminado 3100) |
| `TZ_EVENTOS` | No | Zona horaria de los reportes (predeterminada `America/Guatemala`) |
| `COOKIE_INSECURE` | No | `true` solo si va a usar la aplicación sin HTTPS (por ejemplo, en una red local). No recomendado |

---

## 3. Despliegue en producción (HTTPS)

Necesita **un servidor Node.js** (no sirve un hosting estático) y **una base de datos PostgreSQL**. El tiempo real usa conexiones SSE de larga duración, así que se recomienda un servidor que se mantenga encendido (Railway, Render, Fly.io, un VPS…). Las plataformas «serverless», como Vercel, cortan esas conexiones; la aplicación igual se recupera sola cada 15–20 segundos, pero la experiencia es mejor con un servidor normal.

### Opción A: Railway o Render (la más sencilla)

1. Suba este proyecto a un repositorio privado de GitHub.
2. Cree un proyecto nuevo desde el repositorio y agregue una base de datos **PostgreSQL** en la misma plataforma.
3. Configure las variables de entorno de la sección 2 (`DATABASE_URL` la da la plataforma; `DATABASE_SSL=true`).
4. Comando de build: `npm ci && npm run build`
   Comando de inicio: `npm run db:migrate && npm start`
5. La plataforma entrega una dirección `https://…`. Póngala en `PUBLIC_URL` (o conecte un dominio propio).
6. Active los **respaldos automáticos** de la base de datos en el panel del proveedor.

### Opción B: Docker (VPS o servidor propio)

```powershell
docker build -t convivio .
```
```powershell
docker run -d -p 3100:3100 --env-file .env --restart unless-stopped convivio
```

El contenedor aplica la estructura de la base de datos al arrancar. Ponga delante un proxy con HTTPS (Caddy, Nginx o Cloudflare Tunnel). Si usa Nginx, desactive el búfer para `/api/*/stream` (`proxy_buffering off;`).

### Opción C: computadora del evento + túnel

Si el evento se hace con una laptop: ejecute la aplicación localmente (sección 1) y exponga el puerto 3100 con un túnel HTTPS (por ejemplo `cloudflared tunnel --url http://localhost:3100`). Ponga la dirección del túnel en `PUBLIC_URL` **antes** de imprimir el QR, porque el QR cambia si cambia la dirección.

---

## 4. Uso durante el evento

1. **Antes:** cree el evento (nombre, fecha, ubicación, modalidad), revise la **Configuración** (logo, colores, mensajes, sonido) y descargue o imprima el QR desde **Resumen**.
2. Conecte la computadora al proyector, abra **Abrir pantalla ↗**, presione **Pantalla completa** y una vez **Activar sonido**.
3. **Abrir inscripciones:** la pantalla muestra el QR y el contador de participantes en vivo.
4. Quien no tenga celular se registra con **Participantes → + Agregar participante**.
5. Revise **Participantes → Posibles duplicados**. Un nombre igual no siempre es la misma persona: compare establecimiento y departamento.
6. **Iniciar sorteo:** cierra las inscripciones. Presione **Sortear ganador**; la pantalla hace la cuenta regresiva, el giro de nombres y revela al ganador.
7. Indique qué pasó con el ganador:
   - **Regalo entregado:** confirma la entrega; no vuelve a participar.
   - **Pendiente de entrega:** se guarda y puede seguir sorteando; no vuelve a participar.
   - **No está presente:** anula al ganador y permite sortear de nuevo. Queda fuera de los siguientes sorteos; puede reintegrarlo desde **Participantes → Ausentes → Reintegrar**.
8. Al terminar, use **Finalizar** y descargue el **Excel** y la versión **PDF** desde **Resumen**. En **Cuenta y respaldos** descargue el respaldo completo.

Si se cae el internet, el panel y la pantalla muestran «Reconectando…» y se recuperan solos al volver la conexión. Si recarga la página, el estado se recupera desde la base de datos (si recarga la pantalla durante un sorteo, continúa la animación o muestra directamente al ganador).

---

## 5. Cómo funciona el sorteo (transparencia)

- El ganador se elige **en el servidor** con `crypto.randomInt` (generador criptográficamente seguro, distribución uniforme): todos los elegibles tienen exactamente la misma probabilidad.
- Elegibles = participantes no eliminados que no han ganado ni fueron marcados ausentes en ese evento.
- Cada sorteo se ejecuta dentro de una **transacción** que bloquea el evento (`SELECT … FOR UPDATE`): dos sorteos simultáneos nunca se cruzan.
- El resultado **se guarda antes de mostrarse**. La animación de la pantalla es solo visual y no influye en el resultado.
- Índices únicos en la base de datos impiden que una persona gane dos veces y que haya dos ganadores sin resolver al mismo tiempo. Un doble clic no genera dos sorteos (identificador de solicitud).
- No existe ninguna función para elegir o cambiar un ganador a mano. Cada sorteo, entrega, ausencia, corrección o reintegro queda en la **bitácora**, junto con la cantidad de elegibles, la posición elegida y una huella SHA-256 de la lista de elegibles.

---

## 6. Estructura de la base de datos

El archivo [db/schema.sql](db/schema.sql) contiene la definición completa (se aplica con `npm run db:migrate`).

| Tabla | Contenido |
|---|---|
| `usuarios_admin` | Administradores (contraseña con bcrypt) |
| `establecimientos`, `departamentos` | Listas desplegables del registro (editables en **Catálogos**) |
| `colaboradores` | Listado maestro importado desde Excel para el registro validado |
| `eventos` | Cada convivio: datos, estado, modalidad, tema visual, QR (`slug`) y enlace de pantalla (`pantalla_token`) |
| `participantes` | Registros por evento, con nombre normalizado, origen (QR / manual / demo), elegibilidad y marca de posible duplicado |
| `sorteos` | Un registro por ganador: orden, estado (seleccionado, pendiente, entregado, ausente) y datos de auditoría |
| `bitacora` | Auditoría de todas las acciones administrativas |
| `media` | Logos, fondos y música subidos (guardados en la base de datos) |
| `intentos_registro` | Control de abuso del registro público por IP |

---

## 7. Seguridad

- El panel y sus APIs requieren sesión (cookie `httpOnly` firmada, 14 horas). Las peticiones que modifican datos desde otros sitios se rechazan (protección CSRF).
- Inicio de sesión con bloqueo temporal tras 8 intentos fallidos.
- El registro público valida todo en el servidor. También usa un token firmado del formulario, un tiempo mínimo de llenado, un campo trampa para robots, un límite por IP (generoso, porque muchos teléfonos comparten el wifi del salón) y un máximo de 4 registros por teléfono.
- La pantalla de proyección no muestra códigos de colaborador ni otros datos personales; solo nombre, establecimiento y, si se activa, departamento.

---

## 8. Pruebas

Con el servidor en marcha y la base de datos migrada:

```powershell
$env:BASE_URL="http://localhost:3100"; npm test
```

[tests/integracion.ts](tests/integracion.ts) ejecuta 71 comprobaciones de punta a punta contra el servidor real:

- Permisos y CSRF.
- 60 registros simultáneos.
- Duplicados y protección anti-robots.
- Cierre de inscripciones.
- 10 sorteos lanzados al mismo tiempo (resultado: exactamente 1 ganador).
- Sorteos consecutivos hasta agotar participantes, sin ganadores repetidos.
- Ausentes y reintegro.
- Sincronización en tiempo real y reconexión tras cortar la conexión a la base de datos.
- Exportación a Excel, PDF y respaldo.
- Finalización del evento.
- Registro validado con importación de Excel.

Los eventos de prueba se crean como demostración y se eliminan al final. Por el límite por IP, espere unos 5 minutos entre dos ejecuciones seguidas.

---

## 9. Comandos

| Comando | Qué hace |
|---|---|
| `npm run db:local` | PostgreSQL local para desarrollo (puerto 5433) |
| `npm run db:migrate` | Crea/actualiza tablas, catálogos y el administrador inicial |
| `npm run dev` | Servidor de desarrollo en el puerto 3100 |
| `npm run build` / `npm start` | Compilar e iniciar en modo producción (puerto 3100) |
| `npm test` | Pruebas de integración (requiere el servidor en marcha) |
| `npm run typecheck` | Verificación de tipos de TypeScript |
