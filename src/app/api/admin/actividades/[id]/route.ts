import { z } from 'zod';
import { ApiError, idNum, leerJson, rutaAdmin } from '@/lib/api';
import { obtenerActividad } from '@/lib/actividades';
import { notificar, registrarBitacora, tx } from '@/lib/db';
import { limpiar } from '@/lib/texto';

export const dynamic = 'force-dynamic';

const Cambio = z.discriminatedUnion('accion', [
  z.object({
    accion: z.literal('editar'),
    nombre: z.string().trim().min(1, 'Escriba el nombre de la actividad').max(120),
    premio: z.string().trim().max(160).default(''),
    descripcion: z.string().trim().max(400).default(''),
  }),
  z.object({ accion: z.literal('abrir') }),
  z.object({ accion: z.literal('cerrar') }),
  z.object({ accion: z.literal('reiniciar') }),
]);

/** Editar la actividad o controlar su votación: abrir, cerrar o reiniciar (borra los votos). */
export const PATCH = rutaAdmin<{ id: string }>(async (req, { id }, admin) => {
  const actId = idNum(id);
  const d = await leerJson(req, Cambio);
  return tx(async (c) => {
    await c.query('SELECT id FROM actividades WHERE id = $1 FOR UPDATE', [actId]);
    const a = await obtenerActividad(actId, c);
    if (a.evento_estado === 'finalizado') throw new ApiError(409, 'El evento ya finalizó.');
    if (d.accion === 'editar') {
      await c.query('UPDATE actividades SET nombre = $2, premio = $3, descripcion = $4, updated_at = now() WHERE id = $1', [
        actId,
        limpiar(d.nombre),
        limpiar(d.premio),
        limpiar(d.descripcion),
      ]);
    } else if (d.accion === 'abrir') {
      const { rows } = await c.query('SELECT count(*)::int AS n FROM actividad_opciones WHERE actividad_id = $1', [actId]);
      if (rows[0].n < 2) throw new ApiError(400, 'Agregue al menos 2 participantes antes de abrir la votación.');
      await c.query(`UPDATE actividades SET estado = 'votacion', votacion_at = COALESCE(votacion_at, now()), cierre_at = NULL, updated_at = now() WHERE id = $1`, [actId]);
    } else if (d.accion === 'cerrar') {
      if (a.estado !== 'votacion') throw new ApiError(409, 'La votación no está abierta.');
      await c.query(`UPDATE actividades SET estado = 'cerrada', cierre_at = now(), updated_at = now() WHERE id = $1`, [actId]);
    } else {
      await c.query('DELETE FROM votos WHERE actividad_id = $1', [actId]);
      await c.query(`UPDATE actividades SET estado = 'preparacion', votacion_at = NULL, cierre_at = NULL, updated_at = now() WHERE id = $1`, [actId]);
      // Si sus resultados estaban en pantalla, la pantalla vuelve a la rifa
      await c.query('UPDATE eventos SET pantalla_actividad_id = NULL, pantalla_vista = NULL WHERE pantalla_actividad_id = $1', [actId]);
    }
    await registrarBitacora(c, a.evento_id, admin.usuario, `actividad.${d.accion}`, { actividadId: actId, nombre: a.nombre });
    await notificar(a.evento_id, 'actividades', c);
    return { ok: true };
  });
});

export const DELETE = rutaAdmin<{ id: string }>(async (_req, { id }, admin) => {
  const actId = idNum(id);
  return tx(async (c) => {
    const a = await obtenerActividad(actId, c);
    if (a.evento_estado === 'finalizado') throw new ApiError(409, 'El evento ya finalizó.');
    const { rows } = await c.query('SELECT count(*)::int AS n FROM votos WHERE actividad_id = $1', [actId]);
    await c.query('DELETE FROM actividades WHERE id = $1', [actId]);
    await registrarBitacora(c, a.evento_id, admin.usuario, 'actividad.eliminada', { actividadId: actId, nombre: a.nombre, votos: rows[0].n });
    await notificar(a.evento_id, 'actividades', c);
    return { ok: true };
  });
});
