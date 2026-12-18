import { z } from 'zod';
import { ApiError, idNum, leerJson, rutaAdmin } from '@/lib/api';
import { obtenerActividad } from '@/lib/actividades';
import { notificar, q1, registrarBitacora, tx } from '@/lib/db';
import { limpiar } from '@/lib/texto';

export const dynamic = 'force-dynamic';

async function cargar(opId: number, c: Parameters<typeof obtenerActividad>[1]) {
  const o = await q1<{ id: number; actividad_id: number; nombre: string }>('SELECT id, actividad_id, nombre FROM actividad_opciones WHERE id = $1', [opId], c);
  if (!o) throw new ApiError(404, 'Participante no encontrado');
  const a = await obtenerActividad(o.actividad_id, c);
  if (a.evento_estado === 'finalizado') throw new ApiError(409, 'El evento ya finalizó.');
  if (a.estado === 'cerrada') throw new ApiError(409, 'La votación ya se cerró. Reiníciela para cambiar los participantes.');
  return { o, a };
}

export const PATCH = rutaAdmin<{ id: string }>(async (req, { id }, admin) => {
  const d = await leerJson(req, z.object({ nombre: z.string().trim().min(1, 'Escriba el nombre').max(120), detalle: z.string().trim().max(120).default('') }));
  return tx(async (c) => {
    const { o, a } = await cargar(idNum(id), c);
    await c.query('UPDATE actividad_opciones SET nombre = $2, detalle = $3 WHERE id = $1', [o.id, limpiar(d.nombre), limpiar(d.detalle)]);
    await registrarBitacora(c, a.evento_id, admin.usuario, 'actividad.participante_editado', { actividadId: a.id, antes: o.nombre, despues: d.nombre });
    await notificar(a.evento_id, 'actividades', c);
    return { ok: true };
  });
});

export const DELETE = rutaAdmin<{ id: string }>(async (_req, { id }, admin) => {
  return tx(async (c) => {
    const { o, a } = await cargar(idNum(id), c);
    const { rows } = await c.query('SELECT count(*)::int AS n FROM votos WHERE opcion_id = $1', [o.id]);
    await c.query('DELETE FROM actividad_opciones WHERE id = $1', [o.id]);
    await registrarBitacora(c, a.evento_id, admin.usuario, 'actividad.participante_eliminado', { actividadId: a.id, nombre: o.nombre, votos: rows[0].n });
    await notificar(a.evento_id, 'actividades', c);
    return { ok: true };
  });
});
