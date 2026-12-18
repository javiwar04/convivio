import { z } from 'zod';
import { ApiError, idNum, leerJson, rutaAdmin } from '@/lib/api';
import { notificar, q1, registrarBitacora, tx } from '@/lib/db';

/**
 * Controla qué muestra la pantalla de proyección:
 *  - espera: retira al ganador actual de la pantalla
 *  - rifa: deja de mostrar actividades y vuelve a la rifa
 *  - votacion: muestra el QR para votar en una actividad (abre la votación si hace falta)
 *  - resultados: cierra la votación y revela las posiciones con animación
 */
export const POST = rutaAdmin<{ id: string }>(async (req, { id }, admin) => {
  const eventoId = idNum(id);
  const d = await leerJson(
    req,
    z.object({ accion: z.enum(['espera', 'refrescar', 'rifa', 'votacion', 'resultados']), actividadId: z.number().int().positive().optional() }),
  );
  return tx(async (c) => {
    if (d.accion === 'espera') {
      await c.query('UPDATE eventos SET pantalla_sorteo_id = NULL, updated_at = now() WHERE id = $1', [eventoId]);
      await registrarBitacora(c, eventoId, admin.usuario, 'pantalla.espera', {});
    } else if (d.accion === 'rifa') {
      await c.query('UPDATE eventos SET pantalla_actividad_id = NULL, pantalla_vista = NULL, updated_at = now() WHERE id = $1', [eventoId]);
      await registrarBitacora(c, eventoId, admin.usuario, 'pantalla.rifa', {});
    } else if (d.accion === 'votacion' || d.accion === 'resultados') {
      if (!d.actividadId) throw new ApiError(400, 'Falta la actividad');
      const a = await q1<{ id: number; nombre: string; estado: string; opciones: number; evento_estado: string }>(
        `SELECT a.id, a.nombre, a.estado, e.estado AS evento_estado,
                (SELECT count(*) FROM actividad_opciones o WHERE o.actividad_id = a.id)::int AS opciones
           FROM actividades a JOIN eventos e ON e.id = a.evento_id
          WHERE a.id = $1 AND a.evento_id = $2 FOR UPDATE OF a`,
        [d.actividadId, eventoId],
        c,
      );
      if (!a) throw new ApiError(404, 'Actividad no encontrada');
      if (a.evento_estado === 'finalizado') throw new ApiError(409, 'El evento ya finalizó.');
      if (a.opciones < 2) throw new ApiError(400, 'La actividad necesita al menos 2 participantes.');
      if (d.accion === 'votacion') {
        if (a.estado === 'cerrada') throw new ApiError(409, 'La votación de esta actividad ya se cerró.');
        if (a.estado === 'preparacion')
          await c.query(`UPDATE actividades SET estado = 'votacion', votacion_at = now(), updated_at = now() WHERE id = $1`, [a.id]);
      } else {
        const { rows } = await c.query('SELECT count(*)::int AS n FROM votos WHERE actividad_id = $1', [a.id]);
        if (rows[0].n === 0) throw new ApiError(400, 'Esta actividad todavía no tiene votos.');
        if (a.estado !== 'cerrada')
          await c.query(`UPDATE actividades SET estado = 'cerrada', cierre_at = now(), updated_at = now() WHERE id = $1`, [a.id]);
      }
      await c.query(
        'UPDATE eventos SET pantalla_actividad_id = $2, pantalla_vista = $3, pantalla_vista_at = now(), updated_at = now() WHERE id = $1',
        [eventoId, a.id, d.accion],
      );
      await registrarBitacora(c, eventoId, admin.usuario, `pantalla.${d.accion}`, { actividadId: a.id, nombre: a.nombre });
    }
    await notificar(eventoId, 'pantalla', c);
    return { ok: true };
  });
});
