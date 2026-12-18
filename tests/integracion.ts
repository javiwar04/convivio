/**
 * Pruebas de integración de punta a punta contra el servidor en ejecución.
 *
 *   BASE_URL=http://localhost:3100 npm test
 *
 * Requiere: servidor corriendo, base de datos migrada y ADMIN_USER / ADMIN_PASSWORD en .env.
 * Crea eventos marcados como DEMOSTRACIÓN y los elimina al terminar.
 */
import 'dotenv/config';
import ExcelJS from 'exceljs';
import { Client } from 'pg';

const BASE = process.env.BASE_URL ?? 'http://localhost:3100';
let ok = 0;
let fallos = 0;
const eventosCreados: number[] = [];

function check(cond: unknown, msg: string) {
  if (cond) {
    ok++;
    console.log(`  ✔ ${msg}`);
  } else {
    fallos++;
    console.log(`  ✖ ${msg}`);
  }
}
const titulo = (t: string) => console.log(`\n▶ ${t}`);
const dormir = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Cliente HTTP con sus propias cookies (simula un navegador/teléfono distinto). */
class Navegador {
  cookies = new Map<string, string>();
  async req(ruta: string, init: RequestInit & { json?: unknown } = {}) {
    const { json, ...rest } = init;
    const headers: Record<string, string> = { ...(rest.headers as Record<string, string>) };
    if (json !== undefined) headers['Content-Type'] = 'application/json';
    if (this.cookies.size) headers.Cookie = [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; ');
    const r = await fetch(BASE + ruta, { ...rest, headers, body: json !== undefined ? JSON.stringify(json) : rest.body, redirect: 'manual' });
    for (const c of r.headers.getSetCookie?.() ?? []) {
      const [kv] = c.split(';');
      const i = kv.indexOf('=');
      const v = kv.slice(i + 1);
      if (v) this.cookies.set(kv.slice(0, i), v);
      else this.cookies.delete(kv.slice(0, i));
    }
    return r;
  }
  async json<T = any>(ruta: string, init: RequestInit & { json?: unknown } = {}): Promise<{ status: number; body: T }> {
    const r = await this.req(ruta, init);
    return { status: r.status, body: (await r.json().catch(() => ({}))) as T };
  }
}

/** Escucha un stream SSE y cuenta los avisos recibidos. */
function escuchar(nav: Navegador, ruta: string) {
  const ctrl = new AbortController();
  const estado = { avisos: 0, hola: 0, abierto: false, tipos: [] as string[] };
  (async () => {
    const headers: Record<string, string> = {};
    if (nav.cookies.size) headers.Cookie = [...nav.cookies].map(([k, v]) => `${k}=${v}`).join('; ');
    const r = await fetch(BASE + ruta, { headers, signal: ctrl.signal });
    estado.abierto = r.ok;
    const lector = r.body!.getReader();
    const dec = new TextDecoder();
    let buf = '';
    for (;;) {
      const { value, done } = await lector.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let i;
      while ((i = buf.indexOf('\n\n')) >= 0) {
        const bloque = buf.slice(0, i);
        buf = buf.slice(i + 2);
        if (bloque.includes('event: hola')) estado.hola++;
        if (bloque.includes('event: cambio')) {
          estado.avisos++;
          const m = bloque.match(/"tipo":"(\w+)"/);
          if (m) estado.tipos.push(m[1]);
        }
      }
    }
  })().catch(() => {});
  return { estado, cerrar: () => ctrl.abort() };
}

async function registrar(slug: string, datos: Record<string, unknown>, nav = new Navegador(), esperar = true) {
  const info = await nav.json(`/api/publico/${slug}`);
  if (esperar) await dormir(2100); // tiempo mínimo anti-robots
  const r = await nav.json(`/api/publico/${slug}`, { method: 'POST', json: { ...datos, ft: info.body.ft } });
  return { ...r, nav, info: info.body };
}

async function main() {
  const db = new Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  const admin = new Navegador();

  // ------------------------------------------------------------------
  titulo('Control de permisos');
  {
    const anon = new Navegador();
    check((await anon.req('/api/admin/eventos')).status === 401, 'Sin sesión no se puede listar eventos');
    check((await anon.req('/api/admin/eventos', { method: 'POST', json: { nombre: 'X' } })).status === 401, 'Sin sesión no se puede crear eventos');
    check((await anon.req('/api/admin/eventos/1/sorteo', { method: 'POST', json: { solicitudId: 'abcdefghij' } })).status === 401, 'Sin sesión no se puede sortear');
    check((await anon.req('/api/admin/eventos/1/stream')).status === 401, 'Sin sesión no se puede escuchar el panel en vivo');
    check((await anon.req('/api/admin/respaldo')).status === 401, 'Sin sesión no se puede descargar el respaldo');
    const pag = await anon.req('/admin');
    check(pag.status === 307 || pag.status === 302 || (pag.headers.get('location') ?? '').includes('/admin/login'), 'La página /admin redirige al inicio de sesión');
    const malo = await anon.json('/api/auth/login', { method: 'POST', json: { usuario: process.env.ADMIN_USER, password: 'incorrecta' } });
    check(malo.status === 401, 'Contraseña incorrecta es rechazada');
    const bien = await admin.json('/api/auth/login', { method: 'POST', json: { usuario: process.env.ADMIN_USER, password: process.env.ADMIN_PASSWORD } });
    check(bien.status === 200 && admin.cookies.has('cvv_admin'), 'Inicio de sesión correcto crea la sesión');
    const csrf = await admin.req('/api/admin/eventos', { method: 'POST', json: { nombre: 'Ataque' }, headers: { Origin: 'https://sitio-malicioso.example' } });
    check(csrf.status === 403, 'Peticiones desde otro sitio (CSRF) son rechazadas');
  }

  // ------------------------------------------------------------------
  titulo('Creación de evento y cierre de inscripciones');
  const { body: creado } = await admin.json('/api/admin/eventos', { method: 'POST', json: { nombre: 'Prueba automática', fecha: '2026-12-20', ubicacion: 'Salón de pruebas' } });
  const eventoId: number = creado.id;
  eventosCreados.push(eventoId);
  await db.query('UPDATE eventos SET es_demo = TRUE WHERE id = $1', [eventoId]);
  const { body: det } = await admin.json(`/api/admin/eventos/${eventoId}`);
  const slug: string = det.evento.slug;
  const tokenPantalla: string = det.evento.pantalla_token;
  check(det.evento.estado === 'configurado', 'El evento nace en estado «configurado»');
  check(/\/r\/[\w-]+$/.test(det.urls.registro), `El QR apunta a una dirección de registro (${det.urls.registro})`);
  const qr = await admin.req(`/api/admin/eventos/${eventoId}/qr?formato=png`);
  check(qr.status === 200 && qr.headers.get('content-type') === 'image/png', 'Se genera el código QR en PNG');
  const { body: catalogos } = await admin.json('/api/admin/catalogos');
  const ests: number[] = catalogos.establecimientos.map((e: { id: number }) => e.id);
  const deps: number[] = catalogos.departamentos.map((e: { id: number }) => e.id);
  check(ests.length === 9 && deps.length === 9, 'Catálogos cargados: 9 establecimientos y 9 departamentos');

  const antes = await registrar(slug, { paso: 'registrar', nombres: 'ana', apellidos: 'pérez', establecimientoId: ests[0], departamentoId: deps[0] });
  check(antes.status === 409, 'Antes de abrir inscripciones, el registro es rechazado');

  // Streams en tiempo real: panel y pantalla
  const sseAdmin = escuchar(admin, `/api/admin/eventos/${eventoId}/stream`);
  const ssePantalla = escuchar(new Navegador(), `/api/pantalla/${tokenPantalla}/stream`);
  await dormir(500);
  check(sseAdmin.estado.abierto && ssePantalla.estado.abierto, 'Panel y pantalla conectados en tiempo real (SSE)');

  check((await admin.json(`/api/admin/eventos/${eventoId}/estado`, { method: 'POST', json: { estado: 'inscripcion_abierta' } })).status === 200, 'Inscripciones abiertas');

  // ------------------------------------------------------------------
  titulo('Registro simultáneo desde 60 teléfonos');
  const nombres = Array.from({ length: 60 }, (_, i) => ({ nombres: `Persona ${i + 1}`, apellidos: `Prueba Simultánea`, codigo: `T${100 + i}` }));
  const avisosAntes = sseAdmin.estado.avisos;
  const t0 = Date.now();
  const resultados = await Promise.all(
    nombres.map((n, i) =>
      registrar(slug, { paso: 'registrar', ...n, establecimientoId: ests[i % ests.length], departamentoId: deps[i % deps.length] }),
    ),
  );
  const exitos = resultados.filter((r) => r.status === 200).length;
  check(exitos === 60, `60 registros simultáneos aceptados (${exitos}/60, ${Date.now() - t0} ms)`);
  const { rows: cuenta } = await db.query('SELECT count(*)::int AS n FROM participantes WHERE evento_id = $1', [eventoId]);
  check(cuenta[0].n === 60, 'La base de datos tiene exactamente 60 participantes');
  const nombre1 = resultados[0].body;
  check(nombre1.nombres === 'Persona 1' && nombre1.apellidos === 'Prueba Simultánea', 'Los nombres se normalizan (mayúsculas iniciales)');
  await dormir(600);
  check(sseAdmin.estado.avisos > avisosAntes, `El panel recibió los avisos de registro en vivo (${sseAdmin.estado.avisos - avisosAntes} avisos)`);

  // ------------------------------------------------------------------
  titulo('Registros duplicados y protección anti-robots');
  const telefono = resultados[0].nav;
  const repetido = await registrar(slug, { paso: 'registrar', nombres: 'PERSONA 1', apellidos: 'prueba simultanea', establecimientoId: ests[0], departamentoId: deps[0] }, telefono);
  check(repetido.status === 200 && repetido.body.yaRegistrado === true, 'Mismo teléfono y mismo nombre: no se duplica');
  const mismoCodigo = await registrar(slug, { paso: 'registrar', nombres: 'Otra', apellidos: 'Persona', codigo: 't 100', establecimientoId: ests[0], departamentoId: deps[0] });
  check(mismoCodigo.status === 409, 'Código de colaborador repetido es rechazado (aunque se escriba distinto)');
  const homonimo = await registrar(slug, { paso: 'registrar', nombres: 'Persona 2', apellidos: 'Prueba Simultanea', establecimientoId: ests[1], departamentoId: deps[1] });
  check(homonimo.status === 200, 'Mismo nombre desde otro teléfono se acepta (puede ser otra persona)…');
  const { rows: dup } = await db.query('SELECT posible_duplicado_de FROM participantes WHERE evento_id = $1 ORDER BY id DESC LIMIT 1', [eventoId]);
  check(dup[0].posible_duplicado_de !== null, '…pero queda marcado como «posible duplicado» para revisión');
  const robot = await registrar(slug, { paso: 'registrar', nombres: 'Bot', apellidos: 'Spam', establecimientoId: ests[0], departamentoId: deps[0], sitio_web: 'http://spam' });
  check(robot.status === 400, 'Formulario con campo trampa lleno (robot) es rechazado');
  const rapido = await registrar(slug, { paso: 'registrar', nombres: 'Muy', apellidos: 'Rápido', establecimientoId: ests[0], departamentoId: deps[0] }, new Navegador(), false);
  check(rapido.status === 429, 'Envío instantáneo (sin tiempo humano) es rechazado');
  const sinToken = await new Navegador().json(`/api/publico/${slug}`, { method: 'POST', json: { paso: 'registrar', nombres: 'A', apellidos: 'B', establecimientoId: ests[0], departamentoId: deps[0] } });
  check(sinToken.status === 400, 'Envío sin el token del formulario es rechazado');
  const invalido = await registrar(slug, { paso: 'registrar', nombres: 'Sin', apellidos: 'Establecimiento', establecimientoId: 99999, departamentoId: deps[0] });
  check(invalido.status === 400, 'Validación en el servidor: establecimiento inexistente es rechazado');

  const { body: lista } = await admin.json(`/api/admin/eventos/${eventoId}/participantes?filtro=duplicados`);
  check(lista.participantes.length === 1, 'El panel lista el posible duplicado para revisión');
  check((await admin.json(`/api/admin/participantes/${lista.participantes[0].id}`, { method: 'PATCH', json: { accion: 'no_duplicado' } })).status === 200, 'El administrador puede marcarlo como «no es duplicado»');

  // ------------------------------------------------------------------
  titulo('Cierre de inscripciones');
  check((await admin.json(`/api/admin/eventos/${eventoId}/estado`, { method: 'POST', json: { estado: 'inscripcion_cerrada' } })).status === 200, 'Inscripciones cerradas');
  const tarde = await registrar(slug, { paso: 'registrar', nombres: 'Llegó', apellidos: 'Tarde', establecimientoId: ests[0], departamentoId: deps[0] });
  check(tarde.status === 409, 'Con inscripciones cerradas, el registro público es rechazado');
  const manual = await admin.json(`/api/admin/eventos/${eventoId}/participantes`, { method: 'POST', json: { nombres: 'Sin', apellidos: 'Celular', establecimientoId: ests[2], departamentoId: deps[2] } });
  check(manual.status === 200, 'El administrador sí puede registrar manualmente a quien no tiene celular');
  const sorteoInactivo = await admin.json(`/api/admin/eventos/${eventoId}/sorteo`, { method: 'POST', json: { solicitudId: 'prueba-inactivo-1' } });
  check(sorteoInactivo.status === 409, 'No se puede sortear antes de iniciar el sorteo');

  // ------------------------------------------------------------------
  titulo('Sorteos simultáneos (doble clic / dos dispositivos)');
  check((await admin.json(`/api/admin/eventos/${eventoId}/estado`, { method: 'POST', json: { estado: 'sorteo_activo' } })).status === 200, 'Sorteo activo');
  const admin2 = new Navegador();
  await admin2.json('/api/auth/login', { method: 'POST', json: { usuario: process.env.ADMIN_USER, password: process.env.ADMIN_PASSWORD } });
  const simultaneos = await Promise.all(
    Array.from({ length: 10 }, (_, i) => (i % 2 ? admin : admin2).json(`/api/admin/eventos/${eventoId}/sorteo`, { method: 'POST', json: { solicitudId: `simultaneo-${i}-${Date.now()}` } })),
  );
  const ganados = simultaneos.filter((r) => r.status === 200);
  check(ganados.length === 1, `10 sorteos lanzados al mismo tiempo → exactamente 1 ganador (${ganados.length})`);
  check(simultaneos.filter((r) => r.status === 409).length === 9, 'Los otros 9 son rechazados sin crear resultados');
  const idem1 = await admin.json(`/api/admin/eventos/${eventoId}/sorteo`, { method: 'POST', json: { solicitudId: `simultaneo-x` } });
  check(idem1.status === 409, 'Mientras el ganador actual no se resuelva, no se puede sortear otro');
  const primero = ganados[0].body.sorteoId;
  await dormir(500);
  const { body: pantalla1 } = await new Navegador().json(`/api/pantalla/${tokenPantalla}`);
  check(pantalla1.ganador?.sorteoId === primero, 'La pantalla de proyección muestra al ganador recién sorteado');
  check(!('codigo' in (pantalla1.ganador ?? {})) && !JSON.stringify(pantalla1).includes('codigo_colaborador'), 'La pantalla no expone códigos ni datos innecesarios');
  check(ssePantalla.estado.tipos.includes('sorteo'), 'La pantalla recibió el aviso del sorteo en tiempo real');
  check((await admin.json(`/api/admin/sorteos/${primero}`, { method: 'POST', json: { accion: 'entregado' } })).status === 200, 'Primer ganador: regalo entregado');

  const idemA = await admin.json(`/api/admin/eventos/${eventoId}/sorteo`, { method: 'POST', json: { solicitudId: 'mismo-clic-12345' } });
  const idemB = await admin.json(`/api/admin/eventos/${eventoId}/sorteo`, { method: 'POST', json: { solicitudId: 'mismo-clic-12345' } });
  check(idemA.status === 200 && idemB.body.sorteoId === idemA.body.sorteoId && idemB.body.repetido, 'El mismo clic enviado dos veces devuelve el mismo resultado (no sortea dos veces)');
  await admin.json(`/api/admin/sorteos/${idemA.body.sorteoId}`, { method: 'POST', json: { accion: 'pendiente' } });

  // ------------------------------------------------------------------
  titulo('Sorteos consecutivos hasta agotar participantes');
  const { rows: tot } = await db.query('SELECT count(*)::int AS n FROM participantes WHERE evento_id = $1 AND NOT anulado', [eventoId]);
  let sorteos = 2;
  let ausenteId: number | null = null;
  const acciones = ['entregado', 'pendiente', 'ausente'] as const;
  for (let i = 0; i < 200; i++) {
    const r = await admin.json(`/api/admin/eventos/${eventoId}/sorteo`, { method: 'POST', json: { solicitudId: `consecutivo-${i}-${Date.now()}` } });
    if (r.status !== 200) {
      check(r.status === 409 && /No quedan/.test(r.body.error), `Al agotarse los elegibles, el sistema lo indica («${r.body.error}»)`);
      break;
    }
    sorteos++;
    const accion = acciones[i % 3];
    const rr = await admin.json(`/api/admin/sorteos/${r.body.sorteoId}`, { method: 'POST', json: { accion } });
    if (rr.status !== 200) check(false, `Resolver sorteo ${r.body.sorteoId}: ${rr.body.error}`);
    if (accion === 'ausente' && !ausenteId) {
      const { rows } = await db.query('SELECT participante_id FROM sorteos WHERE id = $1', [r.body.sorteoId]);
      ausenteId = rows[0].participante_id;
    }
  }
  check(sorteos === tot[0].n, `Se realizaron ${sorteos} sorteos para ${tot[0].n} participantes (uno por persona)`);
  const { rows: rep } = await db.query(
    `SELECT participante_id, count(*) FROM sorteos WHERE evento_id = $1 GROUP BY participante_id HAVING count(*) > 1`,
    [eventoId],
  );
  check(rep.length === 0, 'Ninguna persona resultó seleccionada dos veces');
  const { rows: ordenes } = await db.query('SELECT array_agg(numero ORDER BY numero) AS n FROM sorteos WHERE evento_id = $1', [eventoId]);
  check(ordenes[0].n.every((n: number, i: number) => n === i + 1), 'Los sorteos quedan numerados en orden 1, 2, 3… sin saltos');
  const { rows: bit } = await db.query("SELECT count(*)::int AS n FROM bitacora WHERE evento_id = $1 AND accion LIKE 'sorteo.%'", [eventoId]);
  check(bit[0].n === sorteos * 2, `Cada sorteo y cada resolución quedó en la bitácora (${bit[0].n} entradas)`);

  titulo('Ausentes: excluidos por defecto, reintegrables por el administrador');
  check(ausenteId !== null, 'Hubo ganadores marcados como ausentes');
  const { rows: aus } = await db.query('SELECT elegible FROM participantes WHERE id = $1', [ausenteId]);
  check(aus[0].elegible === false, 'El ausente no vuelve a participar automáticamente');
  check((await admin.json(`/api/admin/participantes/${ausenteId}`, { method: 'PATCH', json: { accion: 'reintegrar', motivo: 'Regresó al salón' } })).status === 200, 'El administrador puede reintegrarlo');
  const re = await admin.json(`/api/admin/eventos/${eventoId}/sorteo`, { method: 'POST', json: { solicitudId: `reintegro-${Date.now()}` } });
  const { rows: reg } = await db.query('SELECT participante_id FROM sorteos WHERE id = $1', [re.body.sorteoId]);
  check(re.status === 200 && reg[0]?.participante_id === ausenteId, 'Al ser el único elegible, el reintegrado gana el siguiente sorteo');
  await admin.json(`/api/admin/sorteos/${re.body.sorteoId}`, { method: 'POST', json: { accion: 'entregado' } });
  const ganadorEditar = await admin.json(`/api/admin/participantes/${ausenteId}`, { method: 'PATCH', json: { accion: 'anular' } });
  check(ganadorEditar.status === 409, 'No se puede eliminar a un ganador (resultados protegidos)');

  // ------------------------------------------------------------------
  titulo('Pérdida de conexión con la base de datos (tiempo real)');
  const avisosPrevios = ssePantalla.estado.avisos;
  await db.query("SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE query ILIKE 'LISTEN convivio%' AND pid <> pg_backend_pid()");
  await dormir(3000);
  await admin.json(`/api/admin/eventos/${eventoId}/pantalla`, { method: 'POST', json: { accion: 'espera' } });
  await dormir(800);
  check(ssePantalla.estado.avisos > avisosPrevios, 'Tras cortar la conexión de escucha, el servidor se reconecta y los avisos siguen llegando');

  // ------------------------------------------------------------------
  titulo('Reportes');
  const xr = await admin.req(`/api/admin/eventos/${eventoId}/exportar`);
  check(xr.status === 200 && (xr.headers.get('content-type') ?? '').includes('spreadsheetml'), 'Se descarga el reporte de Excel');
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load((await xr.arrayBuffer()) as ArrayBuffer);
  const hojas = wb.worksheets.map((w) => w.name);
  check(['Resumen', 'Asistentes', 'Ganadores', 'Por establecimiento', 'Por departamento', 'Ausentes', 'No ganadores', 'Bitácora'].every((h) => hojas.includes(h)), `Hojas: ${hojas.join(', ')}`);
  check(wb.getWorksheet('Asistentes')!.rowCount === tot[0].n + 1, 'La hoja de asistentes tiene una fila por participante');
  check(wb.getWorksheet('Ganadores')!.rowCount === sorteos + 2, 'La hoja de ganadores tiene una fila por sorteo');
  const pdf = await admin.req(`/admin/reporte/${eventoId}`);
  check(pdf.status === 200 && (await pdf.text()).includes('Ganadores en orden de selección'), 'La versión imprimible (PDF) se genera');
  const resp = await admin.req('/api/admin/respaldo');
  const respaldo = await resp.json();
  check(resp.status === 200 && respaldo.datos.participantes.length >= 61 && !JSON.stringify(respaldo).includes('password_hash'), 'El respaldo JSON incluye los datos y no incluye contraseñas');

  // ------------------------------------------------------------------
  titulo('Actividades con votación por QR');
  {
    const anon = new Navegador();
    check((await anon.req(`/api/admin/eventos/${eventoId}/actividades`)).status === 401, 'Sin sesión no se pueden ver ni crear actividades');
    const cre = await admin.json(`/api/admin/eventos/${eventoId}/actividades`, {
      method: 'POST',
      json: { nombre: 'Mejor disfraz', premio: 'Cena', participantes: ['Equipo A', 'Equipo B', '  ', 'Equipo C'] },
    });
    check(cre.status === 200, 'Actividad creada con sus participantes');
    const actId: number = cre.body.id;
    const lista = async () => (await admin.json(`/api/admin/eventos/${eventoId}/actividades`)).body.actividades.find((a: { id: number }) => a.id === actId);
    let act = await lista();
    check(act.opciones.length === 3 && act.estado === 'preparacion', 'Se ignoran líneas vacías; nace «en preparación»');
    const ag = await admin.json(`/api/admin/actividades/${actId}/opciones`, { method: 'POST', json: { nombres: ['Equipo D'], detalle: 'Cocina' } });
    check(ag.status === 200, 'Se agrega un participante a mano');
    act = await lista();
    const [A, B, C, D] = act.opciones.map((o: { id: number }) => o.id);

    const votante = () => new Navegador();
    const votar = async (nav: Navegador, opcionId: number, actividadId = actId) => {
      await nav.req(`/api/votar/${slug}`);
      return nav.json(`/api/votar/${slug}`, { method: 'POST', json: { actividadId, opcionId } });
    };
    check((await votar(votante(), A)).status === 409, 'Antes de abrir la votación no se puede votar');
    check((await (await votante().json(`/api/votar/${slug}`)).body.actividades.length) === 0, 'La página de votar no muestra actividades en preparación');

    const ssePant = ssePantalla.estado.avisos;
    check((await admin.json(`/api/admin/eventos/${eventoId}/pantalla`, { method: 'POST', json: { accion: 'votacion', actividadId: actId } })).status === 200, 'Mostrar votación en pantalla abre la votación');
    const pant = (await new Navegador().json(`/api/pantalla/${tokenPantalla}`)).body;
    check(pant.actividad?.vista === 'votacion' && pant.actividad.participantes.length === 4 && pant.actividad.posiciones.length === 0, 'La pantalla muestra la votación sin revelar posiciones');
    const qrv = await new Navegador().req(`/api/pantalla/${tokenPantalla}/qr?tipo=votar`);
    check(qrv.status === 200 && (qrv.headers.get('x-registro-url') ?? '').endsWith(`/v/${slug}`), 'El QR de la pantalla apunta a la página de votar');

    // 30 teléfonos votando a la vez: B 15, A 10, C 5, D 0
    const plan = [...Array(15).fill(B), ...Array(10).fill(A), ...Array(5).fill(C)];
    const res = await Promise.all(plan.map((o) => votar(votante(), o)));
    check(res.every((r) => r.status === 200), '30 votos simultáneos aceptados');
    const pub = (await votante().json(`/api/votar/${slug}`)).body;
    check(!JSON.stringify(pub).includes('"votos"'), 'La página pública nunca muestra cuántos votos lleva cada uno');

    const mismo = votante();
    await votar(mismo, D);
    const cambio = await votar(mismo, C);
    check(cambio.status === 200 && cambio.body.cambio === true, 'Un mismo teléfono puede cambiar su voto (no suma dos)');
    act = await lista();
    check(act.total_votos === 31, `Total de votos correcto (${act.total_votos})`);
    const mio = (await mismo.json(`/api/votar/${slug}`)).body.actividades[0];
    check(mio.miVoto === C, 'El teléfono ve por quién votó');
    check((await votar(votante(), 999999)).status === 404, 'No se puede votar por un participante de otra actividad');
    await dormir(400);
    check(ssePantalla.estado.avisos > ssePant, 'La pantalla recibe los votos en tiempo real');

    check((await admin.json(`/api/admin/eventos/${eventoId}/pantalla`, { method: 'POST', json: { accion: 'resultados', actividadId: actId } })).status === 200, 'Revelar resultados');
    check((await votar(votante(), A)).status === 409, 'Al revelar resultados la votación se cierra');
    const r = (await new Navegador().json(`/api/pantalla/${tokenPantalla}`)).body.actividad;
    check(
      r.vista === 'resultados' && r.posiciones[0].nombre === 'Equipo B' && r.posiciones[0].votos === 15 && r.posiciones[3].nombre === 'Equipo D',
      'Posiciones correctas: 1.º Equipo B (15 votos) … 4.º Equipo D',
    );
    check(r.posiciones[1].votos === 10 && r.posiciones[2].votos === 6 && r.posiciones[0].porcentaje === 48.4, 'Votos y porcentajes correctos');
    check((await admin.json(`/api/admin/actividades/${actId}/opciones`, { method: 'POST', json: { nombres: ['Tarde'] } })).status === 409, 'Con la votación cerrada no se cambian participantes');

    // Empate en el primer lugar
    const cre2 = await admin.json(`/api/admin/eventos/${eventoId}/actividades`, { method: 'POST', json: { nombre: 'Baile', participantes: ['X', 'Y', 'Z'] } });
    const act2 = (await admin.json(`/api/admin/eventos/${eventoId}/actividades`)).body.actividades.find((a: { id: number }) => a.id === cre2.body.id);
    check((await admin.json(`/api/admin/actividades/${act2.id}`, { method: 'PATCH', json: { accion: 'abrir' } })).status === 200, 'Abrir votación sin pantalla');
    const [x, y, z] = act2.opciones.map((o: { id: number }) => o.id);
    for (const o of [x, x, y, y, z]) await votar(votante(), o, act2.id);
    await admin.json(`/api/admin/eventos/${eventoId}/pantalla`, { method: 'POST', json: { accion: 'resultados', actividadId: act2.id } });
    const emp = (await new Navegador().json(`/api/pantalla/${tokenPantalla}`)).body.actividad.posiciones;
    check(emp[0].posicion === 1 && emp[1].posicion === 1 && emp[2].posicion === 3, 'Empate: comparten el 1.er lugar y el siguiente queda 3.º');

    check((await admin.json(`/api/admin/actividades/${act2.id}`, { method: 'PATCH', json: { accion: 'reiniciar' } })).status === 200, 'Reiniciar votos');
    const tras = (await admin.json(`/api/admin/eventos/${eventoId}/actividades`)).body.actividades.find((a: { id: number }) => a.id === act2.id);
    check(tras.total_votos === 0 && tras.estado === 'preparacion', 'Los votos se borran y la actividad vuelve a preparación');
    check((await new Navegador().json(`/api/pantalla/${tokenPantalla}`)).body.actividad === null, 'La pantalla vuelve a la rifa');
    check((await admin.json(`/api/admin/actividades/${act2.id}`, { method: 'DELETE' })).status === 200, 'Eliminar actividad');
  }

  // ------------------------------------------------------------------
  titulo('Finalizar evento');
  check((await admin.json(`/api/admin/eventos/${eventoId}/estado`, { method: 'POST', json: { estado: 'finalizado' } })).status === 200, 'Evento finalizado');
  check((await admin.json(`/api/admin/eventos/${eventoId}/sorteo`, { method: 'POST', json: { solicitudId: `fin-${Date.now()}` } })).status === 409, 'Después de finalizar no se puede sortear');
  check((await admin.json(`/api/admin/eventos/${eventoId}/estado`, { method: 'POST', json: { estado: 'sorteo_activo' } })).status === 409, 'Un evento finalizado no puede reabrirse');
  check((await admin.json(`/api/admin/eventos/${eventoId}`, { method: 'PATCH', json: { nombre: 'Cambio' } })).status === 409, 'Un evento finalizado no puede modificarse');

  // ------------------------------------------------------------------
  titulo('Registro validado con listado de colaboradores (Excel)');
  const wb2 = new ExcelJS.Workbook();
  const ws = wb2.addWorksheet('Hoja1');
  ws.addRow(['Código', 'Nombres', 'Apellidos', 'Establecimiento', 'Departamento']);
  ws.addRow(['ZT-901', 'María José', 'García López', 'Hotel Petén', 'Recepción']);
  ws.addRow(['ZT-902', 'Luis', 'Pérez', 'hotel casazul', 'COCINA']);
  ws.addRow(['ZT-903', 'Sin', 'Catálogo', 'Hotel Inexistente', 'Recepción']);
  ws.addRow(['', 'Fila', 'SinCódigo', '', '']);
  const fd = new FormData();
  fd.append('archivo', new Blob([await wb2.xlsx.writeBuffer()]), 'colaboradores.xlsx');
  const imp = await admin.json('/api/admin/colaboradores', { method: 'POST', body: fd });
  check(imp.status === 200 && imp.body.nuevos + imp.body.actualizados === 3, `Importación: ${imp.body.nuevos} nuevos, ${imp.body.actualizados} actualizados`);
  check(imp.body.totalErrores === 1 && imp.body.establecimientosNoReconocidos.includes('Hotel Inexistente'), 'Reporta filas con errores y establecimientos no reconocidos');
  const { body: ev2 } = await admin.json('/api/admin/eventos', { method: 'POST', json: { nombre: 'Prueba validada', modo_registro: 'validado' } });
  eventosCreados.push(ev2.id);
  await db.query('UPDATE eventos SET es_demo = TRUE WHERE id = $1', [ev2.id]);
  await admin.json(`/api/admin/eventos/${ev2.id}/estado`, { method: 'POST', json: { estado: 'inscripcion_abierta' } });
  const slug2 = (await admin.json(`/api/admin/eventos/${ev2.id}`)).body.evento.slug;
  const mal = await registrar(slug2, { paso: 'verificar', codigo: 'zt-901', verificacion: 'Pedro' });
  check(mal.status === 404, 'Código correcto con nombre que no coincide es rechazado');
  const verif = await registrar(slug2, { paso: 'verificar', codigo: 'zt-901', verificacion: 'garcia' });
  check(verif.status === 200 && verif.body.colaborador.nombre === 'María José García López', 'Código + apellido (sin tilde) identifica al colaborador');
  const conf = await registrar(slug2, { paso: 'confirmar', codigo: 'ZT-901', verificacion: 'García' }, verif.nav);
  check(conf.status === 200, 'Registro validado completado con datos oficiales');
  const otro = await registrar(slug2, { paso: 'confirmar', codigo: 'ZT-901', verificacion: 'maria' });
  check(otro.status === 409, 'El mismo código desde otro teléfono es rechazado');
  const sinCat = await registrar(slug2, { paso: 'confirmar', codigo: 'ZT-903', verificacion: 'catalogo' });
  check(sinCat.status === 400, 'Si al colaborador le falta el establecimiento, se le pide que lo elija');

  sseAdmin.cerrar();
  ssePantalla.cerrar();
  await db.query(`DELETE FROM colaboradores WHERE codigo LIKE 'ZT-%'`);
  for (const id of eventosCreados) await admin.req(`/api/admin/eventos/${id}`, { method: 'DELETE' });
  await db.end();

  console.log(`\n${fallos === 0 ? '✅' : '❌'} ${ok} pruebas correctas, ${fallos} fallidas`);
  process.exit(fallos ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
