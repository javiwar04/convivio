import 'server-only';
import { randomBytes } from 'node:crypto';
import { listarActividades, posiciones } from './actividades';
import { ApiError } from './api';
import { notificar, q, q1, registrarBitacora, tx, type Db } from './db';
import { temaCompleto } from './tema';
import { claveNombre, limpiar, nombreCorto, nombrePropio, normalizarCodigo } from './texto';

export const ESTADOS = ['configurado', 'inscripcion_abierta', 'inscripcion_cerrada', 'sorteo_activo', 'finalizado'] as const;
export type EstadoEvento = (typeof ESTADOS)[number];

export const TRANSICIONES_EVENTO: Record<EstadoEvento, EstadoEvento[]> = {
  configurado: ['inscripcion_abierta', 'finalizado'],
  inscripcion_abierta: ['inscripcion_cerrada', 'sorteo_activo', 'finalizado'],
  inscripcion_cerrada: ['inscripcion_abierta', 'sorteo_activo', 'finalizado'],
  sorteo_activo: ['inscripcion_cerrada', 'finalizado'],
  finalizado: [],
};

export function token(n = 9) {
  return randomBytes(n).toString('base64url');
}

export type EventoFila = {
  id: number;
  nombre: string;
  fecha: string | null;
  ubicacion: string;
  slug: string;
  pantalla_token: string;
  estado: EstadoEvento;
  modo_registro: 'libre' | 'validado';
  es_demo: boolean;
  tema: unknown;
  logo_media_id: number | null;
  fondo_media_id: number | null;
  musica_media_id: number | null;
  pantalla_sorteo_id: number | null;
  pantalla_actividad_id: number | null;
  pantalla_vista: 'votacion' | 'resultados' | null;
  pantalla_vista_at: string | null;
  created_at: string;
  finalizado_at: string | null;
};

const COLS_EVENTO = `id, nombre, to_char(fecha, 'YYYY-MM-DD') AS fecha, ubicacion, slug, pantalla_token, estado, modo_registro,
  es_demo, tema, logo_media_id, fondo_media_id, musica_media_id, pantalla_sorteo_id,
  pantalla_actividad_id, pantalla_vista, pantalla_vista_at, created_at, finalizado_at`;

export async function obtenerEvento(id: number, db: Db | undefined = undefined) {
  const e = await q1<EventoFila>(`SELECT ${COLS_EVENTO} FROM eventos WHERE id = $1`, [id], db);
  if (!e) throw new ApiError(404, 'Evento no encontrado');
  return e;
}

export async function eventoPorSlug(slug: string) {
  return q1<EventoFila>(`SELECT ${COLS_EVENTO} FROM eventos WHERE slug = $1`, [slug]);
}

export async function eventoPorPantalla(tk: string) {
  return q1<EventoFila>(`SELECT ${COLS_EVENTO} FROM eventos WHERE pantalla_token = $1`, [tk]);
}

export async function crearEvento(
  datos: { nombre: string; fecha?: string | null; ubicacion?: string; modo_registro?: 'libre' | 'validado'; es_demo?: boolean; tema?: unknown },
  usuario: string,
) {
  return tx(async (c) => {
    const e = (await q1<{ id: number }>(
      `INSERT INTO eventos (nombre, fecha, ubicacion, slug, pantalla_token, modo_registro, es_demo, tema)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
      [
        limpiar(datos.nombre),
        datos.fecha || null,
        limpiar(datos.ubicacion ?? ''),
        token(6),
        token(12),
        datos.modo_registro ?? 'libre',
        datos.es_demo ?? false,
        JSON.stringify(temaCompleto(datos.tema)),
      ],
      c,
    ))!;
    await registrarBitacora(c, e.id, usuario, 'evento.creado', { nombre: datos.nombre, demo: !!datos.es_demo });
    return e.id;
  });
}

export async function cambiarEstado(eventoId: number, nuevo: EstadoEvento, usuario: string) {
  return tx(async (c) => {
    const e = await q1<{ estado: EstadoEvento }>('SELECT estado FROM eventos WHERE id = $1 FOR UPDATE', [eventoId], c);
    if (!e) throw new ApiError(404, 'Evento no encontrado');
    if (e.estado === nuevo) return { ok: true };
    if (!TRANSICIONES_EVENTO[e.estado].includes(nuevo))
      throw new ApiError(409, `No se puede pasar de "${e.estado}" a "${nuevo}".`);
    if (nuevo === 'finalizado') {
      const sel = await q1("SELECT 1 FROM sorteos WHERE evento_id = $1 AND estado = 'seleccionado'", [eventoId], c);
      if (sel) throw new ApiError(409, 'Hay un ganador sin resolver. Indique si recibió su regalo antes de finalizar.');
    }
    await c.query(
      `UPDATE eventos SET estado = $2, updated_at = now(),
         finalizado_at = CASE WHEN $2 = 'finalizado' THEN now() ELSE finalizado_at END,
         pantalla_sorteo_id = CASE WHEN $2 = 'finalizado' THEN NULL ELSE pantalla_sorteo_id END,
         pantalla_vista = CASE WHEN $2 = 'finalizado' THEN NULL ELSE pantalla_vista END
       WHERE id = $1`,
      [eventoId, nuevo],
    );
    await registrarBitacora(c, eventoId, usuario, 'evento.estado', { de: e.estado, a: nuevo });
    await notificar(eventoId, 'estado', c);
    return { ok: true };
  });
}

// ---------------------------------------------------------------------------
// Registro de participantes
// ---------------------------------------------------------------------------

export type DatosRegistro = {
  nombres: string;
  apellidos: string;
  establecimientoId: number | null;
  departamentoId: number | null;
  codigo?: string | null;
  colaboradorId?: number | null;
};

export async function registrarParticipante(
  eventoId: number,
  d: DatosRegistro,
  opt: { origen: 'qr' | 'manual' | 'demo'; usuario?: string; dispositivo?: string | null; ipHash?: string | null },
) {
  const nombres = nombrePropio(d.nombres);
  const apellidos = nombrePropio(d.apellidos);
  if (nombres.length < 2) throw new ApiError(400, 'Escriba sus nombres');
  if (apellidos.length < 2) throw new ApiError(400, 'Escriba sus apellidos');
  const clave = claveNombre(`${nombres} ${apellidos}`);
  const codigo = normalizarCodigo(d.codigo);

  return tx(async (c) => {
    const ev = await q1<{ estado: EstadoEvento }>('SELECT estado FROM eventos WHERE id = $1 FOR UPDATE', [eventoId], c);
    if (!ev) throw new ApiError(404, 'Evento no encontrado');
    if (opt.origen === 'qr' && ev.estado !== 'inscripcion_abierta')
      throw new ApiError(409, ev.estado === 'configurado' ? 'Las inscripciones aún no están abiertas.' : 'Las inscripciones ya cerraron.');
    if (opt.origen !== 'qr' && ev.estado === 'finalizado') throw new ApiError(409, 'El evento ya finalizó.');

    if (d.establecimientoId) {
      const okE = await q1('SELECT 1 FROM establecimientos WHERE id = $1', [d.establecimientoId], c);
      if (!okE) throw new ApiError(400, 'Establecimiento inválido');
    }
    if (d.departamentoId) {
      const okD = await q1('SELECT 1 FROM departamentos WHERE id = $1', [d.departamentoId], c);
      if (!okD) throw new ApiError(400, 'Departamento inválido');
    }

    if (codigo) {
      const dup = await q1<{ id: number; nombres: string; apellidos: string }>(
        'SELECT id, nombres, apellidos FROM participantes WHERE evento_id = $1 AND codigo_colaborador = $2 AND NOT anulado',
        [eventoId, codigo],
        c,
      );
      if (dup) {
        if (opt.dispositivo && (await q1('SELECT 1 FROM participantes WHERE id = $1 AND dispositivo = $2', [dup.id, opt.dispositivo], c)))
          return { id: dup.id, yaRegistrado: true, nombres: dup.nombres, apellidos: dup.apellidos };
        throw new ApiError(409, 'Este código de colaborador ya está registrado en el evento.');
      }
    }

    const mismoNombre = await q1<{ id: number; dispositivo: string | null }>(
      'SELECT id, dispositivo FROM participantes WHERE evento_id = $1 AND nombre_clave = $2 AND NOT anulado ORDER BY id LIMIT 1',
      [eventoId, clave],
      c,
    );
    // Misma persona desde el mismo teléfono: no duplicar, devolver su registro.
    if (mismoNombre && opt.dispositivo && mismoNombre.dispositivo === opt.dispositivo)
      return { id: mismoNombre.id, yaRegistrado: true, nombres, apellidos };

    if (opt.origen === 'qr' && opt.dispositivo) {
      const n = (await q1<{ n: number }>(
        'SELECT count(*)::int AS n FROM participantes WHERE evento_id = $1 AND dispositivo = $2 AND NOT anulado',
        [eventoId, opt.dispositivo],
        c,
      ))!.n;
      if (n >= 4)
        throw new ApiError(429, 'Desde este teléfono ya se registraron varias personas. Solicite ayuda al organizador.');
    }

    const p = (await q1<{ id: number }>(
      `INSERT INTO participantes (evento_id, nombres, apellidos, nombre_clave, establecimiento_id, departamento_id,
         codigo_colaborador, colaborador_id, origen, posible_duplicado_de, dispositivo, ip_hash)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id`,
      [
        eventoId,
        nombres,
        apellidos,
        clave,
        d.establecimientoId,
        d.departamentoId,
        codigo,
        d.colaboradorId ?? null,
        opt.origen,
        mismoNombre?.id ?? null,
        opt.dispositivo ?? null,
        opt.ipHash ?? null,
      ],
      c,
    ))!;
    if (opt.origen === 'manual')
      await registrarBitacora(c, eventoId, opt.usuario ?? '', 'participante.agregado', { participanteId: p.id, nombre: `${nombres} ${apellidos}` });
    await notificar(eventoId, 'registro', c);
    return { id: p.id, yaRegistrado: false, nombres, apellidos, posibleDuplicado: !!mismoNombre };
  });
}

// ---------------------------------------------------------------------------
// Indicadores
// ---------------------------------------------------------------------------

export async function resumenEvento(eventoId: number) {
  const k = (await q1<{ registrados: number; elegibles: number; ganadores: number; entregados: number; pendientes: number; ausentes: number; sorteos: number; duplicados: number }>(
    `SELECT
       (SELECT count(*) FROM participantes WHERE evento_id = $1 AND NOT anulado)::int AS registrados,
       (SELECT count(*) FROM participantes WHERE evento_id = $1 AND NOT anulado AND elegible)::int AS elegibles,
       (SELECT count(*) FROM sorteos WHERE evento_id = $1 AND estado <> 'ausente')::int AS ganadores,
       (SELECT count(*) FROM sorteos WHERE evento_id = $1 AND estado = 'entregado')::int AS entregados,
       (SELECT count(*) FROM sorteos WHERE evento_id = $1 AND estado IN ('pendiente','seleccionado'))::int AS pendientes,
       (SELECT count(*) FROM sorteos WHERE evento_id = $1 AND estado = 'ausente')::int AS ausentes,
       (SELECT count(*) FROM sorteos WHERE evento_id = $1)::int AS sorteos,
       (SELECT count(*) FROM participantes WHERE evento_id = $1 AND NOT anulado AND posible_duplicado_de IS NOT NULL AND NOT duplicado_revisado)::int AS duplicados`,
    [eventoId],
  ))!;
  const porEstablecimiento = await q<{ nombre: string; total: number }>(
    `SELECT COALESCE(e.nombre, 'Sin establecimiento') AS nombre, count(*)::int AS total
       FROM participantes p LEFT JOIN establecimientos e ON e.id = p.establecimiento_id
      WHERE p.evento_id = $1 AND NOT p.anulado GROUP BY 1 ORDER BY 2 DESC, 1`,
    [eventoId],
  );
  const porDepartamento = await q<{ nombre: string; total: number }>(
    `SELECT COALESCE(d.nombre, 'Sin departamento') AS nombre, count(*)::int AS total
       FROM participantes p LEFT JOIN departamentos d ON d.id = p.departamento_id
      WHERE p.evento_id = $1 AND NOT p.anulado GROUP BY 1 ORDER BY 2 DESC, 1`,
    [eventoId],
  );
  return { ...k, porEstablecimiento, porDepartamento };
}

export async function sorteoActual(eventoId: number) {
  return q1<{
    id: number;
    numero: number;
    estado: string;
    created_at: string;
    participante_id: number;
    nombres: string;
    apellidos: string;
    establecimiento: string | null;
    departamento: string | null;
    codigo_colaborador: string | null;
    total_elegibles: number;
  }>(
    `SELECT s.id, s.numero, s.estado, s.created_at, s.participante_id, s.total_elegibles,
            p.nombres, p.apellidos, p.codigo_colaborador, e.nombre AS establecimiento, d.nombre AS departamento
       FROM eventos ev
       JOIN sorteos s ON s.id = ev.pantalla_sorteo_id
       JOIN participantes p ON p.id = s.participante_id
       LEFT JOIN establecimientos e ON e.id = p.establecimiento_id
       LEFT JOIN departamentos d ON d.id = p.departamento_id
      WHERE ev.id = $1`,
    [eventoId],
  );
}

/** Estado público para la pantalla de proyección (sin datos personales innecesarios). */
export async function estadoPantalla(ev: EventoFila) {
  const tema = temaCompleto(ev.tema);
  const cont = (await q1<{ registrados: number; ganadores: number; elegibles: number }>(
    `SELECT (SELECT count(*) FROM participantes WHERE evento_id = $1 AND NOT anulado)::int AS registrados,
            (SELECT count(*) FROM participantes WHERE evento_id = $1 AND NOT anulado AND elegible)::int AS elegibles,
            (SELECT count(*) FROM sorteos WHERE evento_id = $1 AND estado <> 'ausente')::int AS ganadores`,
    [ev.id],
  ))!;
  const s = await sorteoActual(ev.id);
  const nombres = await q<{ nombres: string; apellidos: string }>(
    `SELECT nombres, apellidos FROM participantes WHERE evento_id = $1 AND NOT anulado ORDER BY random() LIMIT 80`,
    [ev.id],
  );
  return {
    ahora: Date.now(),
    evento: {
      nombre: ev.nombre,
      fecha: ev.fecha,
      ubicacion: ev.ubicacion,
      estado: ev.estado,
      slug: ev.slug,
      logo: ev.logo_media_id ? `/api/media/${ev.logo_media_id}` : null,
      fondo: ev.fondo_media_id ? `/api/media/${ev.fondo_media_id}` : null,
      musica: ev.musica_media_id ? `/api/media/${ev.musica_media_id}` : null,
      tema,
    },
    contadores: cont,
    ganador: s
      ? {
          sorteoId: s.id,
          numero: s.numero,
          nombre: `${s.nombres} ${s.apellidos}`,
          establecimiento: s.establecimiento,
          departamento: tema.mostrarDepartamento ? s.departamento : null,
          creadoMs: new Date(s.created_at).getTime(),
        }
      : null,
    nombresAnimacion: nombres.map((n) => nombreCorto(n.nombres, n.apellidos)),
    actividad: await actividadEnPantalla(ev),
  };
}

/**
 * Actividad que la pantalla muestra en lugar de la rifa. Durante la votación solo se
 * envía el total de votos (las posiciones se mantienen en secreto hasta revelarlas).
 */
async function actividadEnPantalla(ev: EventoFila) {
  if (!ev.pantalla_actividad_id || !ev.pantalla_vista) return null;
  const a = (await listarActividades(ev.id)).find((x) => x.id === ev.pantalla_actividad_id);
  if (!a) return null;
  const resultados = ev.pantalla_vista === 'resultados';
  return {
    id: a.id,
    vista: ev.pantalla_vista,
    desdeMs: ev.pantalla_vista_at ? new Date(ev.pantalla_vista_at).getTime() : 0,
    nombre: a.nombre,
    premio: a.premio,
    descripcion: a.descripcion,
    abierta: a.estado === 'votacion',
    totalVotos: a.total_votos,
    participantes: resultados ? [] : a.opciones.map((o) => ({ nombre: o.nombre, detalle: o.detalle })),
    posiciones: resultados ? posiciones(a.opciones).map(({ id: _, ...p }) => p) : [],
  };
}
export type EstadoPantalla = Awaited<ReturnType<typeof estadoPantalla>>;
