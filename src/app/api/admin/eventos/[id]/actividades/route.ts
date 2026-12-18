import { z } from 'zod';
import { ApiError, idNum, leerJson, rutaAdmin } from '@/lib/api';
import { listarActividades } from '@/lib/actividades';
import { notificar, q1, registrarBitacora, tx } from '@/lib/db';
import { obtenerEvento } from '@/lib/eventos';
import { limpiar } from '@/lib/texto';

export const dynamic = 'force-dynamic';

export const GET = rutaAdmin<{ id: string }>(async (_req, { id }) => {
  const eventoId = idNum(id);
  await obtenerEvento(eventoId);
  return { actividades: await listarActividades(eventoId) };
});

const Nueva = z.object({
  nombre: z.string().trim().min(1, 'Escriba el nombre de la actividad').max(120),
  premio: z.string().trim().max(160).optional().default(''),
  descripcion: z.string().trim().max(400).optional().default(''),
  participantes: z.array(z.string().trim().max(120)).max(100).optional().default([]),
});

export const POST = rutaAdmin<{ id: string }>(async (req, { id }, admin) => {
  const eventoId = idNum(id);
  const d = await leerJson(req, Nueva);
  return tx(async (c) => {
    const ev = await obtenerEvento(eventoId, c);
    if (ev.estado === 'finalizado') throw new ApiError(409, 'El evento ya finalizó.');
    const orden = (await q1<{ n: number }>('SELECT COALESCE(max(orden), 0)::int + 1 AS n FROM actividades WHERE evento_id = $1', [eventoId], c))!.n;
    const a = (await q1<{ id: number }>(
      'INSERT INTO actividades (evento_id, nombre, premio, descripcion, orden) VALUES ($1,$2,$3,$4,$5) RETURNING id',
      [eventoId, limpiar(d.nombre), limpiar(d.premio), limpiar(d.descripcion), orden],
      c,
    ))!;
    const nombres = d.participantes.map(limpiar).filter(Boolean);
    for (const [i, n] of nombres.entries())
      await c.query('INSERT INTO actividad_opciones (actividad_id, nombre, orden) VALUES ($1,$2,$3)', [a.id, n, i + 1]);
    await registrarBitacora(c, eventoId, admin.usuario, 'actividad.creada', { actividadId: a.id, nombre: d.nombre, participantes: nombres.length });
    await notificar(eventoId, 'actividades', c);
    return { id: a.id };
  });
});
