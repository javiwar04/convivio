import { z } from 'zod';
import { ApiError, idNum, leerJson, rutaAdmin } from '@/lib/api';
import { obtenerActividad } from '@/lib/actividades';
import { notificar, q1, registrarBitacora, tx } from '@/lib/db';
import { limpiar } from '@/lib/texto';

export const dynamic = 'force-dynamic';

/** Agrega participantes a la actividad (uno o varios, p. ej. pegando una lista). */
export const POST = rutaAdmin<{ id: string }>(async (req, { id }, admin) => {
  const actId = idNum(id);
  const d = await leerJson(
    req,
    z.object({
      nombres: z.array(z.string().max(120)).min(1).max(100),
      detalle: z.string().trim().max(120).optional().default(''),
    }),
  );
  const nombres = d.nombres.map(limpiar).filter(Boolean);
  if (!nombres.length) throw new ApiError(400, 'Escriba el nombre del participante');
  return tx(async (c) => {
    const a = await obtenerActividad(actId, c);
    if (a.evento_estado === 'finalizado') throw new ApiError(409, 'El evento ya finalizó.');
    if (a.estado === 'cerrada') throw new ApiError(409, 'La votación ya se cerró. Reiníciela para cambiar los participantes.');
    let orden = (await q1<{ n: number }>('SELECT COALESCE(max(orden), 0)::int AS n FROM actividad_opciones WHERE actividad_id = $1', [actId], c))!.n;
    for (const n of nombres)
      await c.query('INSERT INTO actividad_opciones (actividad_id, nombre, detalle, orden) VALUES ($1,$2,$3,$4)', [actId, n, limpiar(d.detalle), ++orden]);
    await registrarBitacora(c, a.evento_id, admin.usuario, 'actividad.participantes_agregados', { actividadId: actId, nombres });
    await notificar(a.evento_id, 'actividades', c);
    return { ok: true, agregados: nombres.length };
  });
});
