import 'server-only';
import { ApiError } from './api';
import { q, q1, type Db } from './db';

export type EstadoActividad = 'preparacion' | 'votacion' | 'cerrada';

export type Opcion = { id: number; nombre: string; detalle: string; votos: number };
export type Actividad = {
  id: number;
  evento_id: number;
  nombre: string;
  descripcion: string;
  premio: string;
  estado: EstadoActividad;
  orden: number;
  votacion_at: string | null;
  cierre_at: string | null;
  total_votos: number;
  opciones: Opcion[];
};

export type Posicion = Opcion & { posicion: number; porcentaje: number };

/** Actividades del evento con sus participantes y el conteo de votos. */
export async function listarActividades(eventoId: number, db?: Db): Promise<Actividad[]> {
  const acts = await q<Omit<Actividad, 'opciones' | 'total_votos'>>(
    `SELECT id, evento_id, nombre, descripcion, premio, estado, orden, votacion_at, cierre_at
       FROM actividades WHERE evento_id = $1 ORDER BY orden, id`,
    [eventoId],
    db,
  );
  if (!acts.length) return [];
  const ops = await q<Opcion & { actividad_id: number }>(
    `SELECT o.id, o.actividad_id, o.nombre, o.detalle,
            (SELECT count(*) FROM votos v WHERE v.opcion_id = o.id)::int AS votos
       FROM actividad_opciones o
      WHERE o.actividad_id = ANY($1::int[])
      ORDER BY o.orden, o.id`,
    [acts.map((a) => a.id)],
    db,
  );
  return acts.map((a) => {
    const opciones = ops.filter((o) => o.actividad_id === a.id).map(({ actividad_id: _, ...o }) => o);
    return { ...a, opciones, total_votos: opciones.reduce((s, o) => s + o.votos, 0) };
  });
}

export async function obtenerActividad(id: number, db?: Db) {
  const a = await q1<{ id: number; evento_id: number; nombre: string; estado: EstadoActividad; evento_estado: string }>(
    `SELECT a.id, a.evento_id, a.nombre, a.estado, e.estado AS evento_estado
       FROM actividades a JOIN eventos e ON e.id = a.evento_id WHERE a.id = $1`,
    [id],
    db,
  );
  if (!a) throw new ApiError(404, 'Actividad no encontrada');
  return a;
}

/**
 * Tabla de posiciones: más votos primero. Los empates comparten lugar (1, 1, 3…);
 * a igualdad de votos se ordena por nombre para que el resultado sea siempre el mismo.
 */
export function posiciones(opciones: Opcion[]): Posicion[] {
  const total = opciones.reduce((s, o) => s + o.votos, 0);
  const orden = [...opciones].sort((a, b) => b.votos - a.votos || a.nombre.localeCompare(b.nombre, 'es'));
  let lugar = 0;
  return orden.map((o, i) => {
    if (i === 0 || o.votos !== orden[i - 1].votos) lugar = i + 1;
    return { ...o, posicion: lugar, porcentaje: total ? Math.round((o.votos / total) * 1000) / 10 : 0 };
  });
}
