import { z } from 'zod';
import { leerJson, rutaAdmin } from '@/lib/api';
import { q } from '@/lib/db';
import { crearEvento } from '@/lib/eventos';

export const dynamic = 'force-dynamic';

export const GET = rutaAdmin(async () => {
  const eventos = await q(
    `SELECT e.id, e.nombre, to_char(e.fecha, 'YYYY-MM-DD') AS fecha, e.ubicacion, e.estado, e.es_demo, e.modo_registro, e.created_at,
            (SELECT count(*) FROM participantes p WHERE p.evento_id = e.id AND NOT p.anulado)::int AS participantes,
            (SELECT count(*) FROM sorteos s WHERE s.evento_id = e.id AND s.estado <> 'ausente')::int AS ganadores
       FROM eventos e ORDER BY e.es_demo, COALESCE(e.fecha, e.created_at::date) DESC, e.id DESC`,
  );
  return { eventos };
});

export const POST = rutaAdmin(async (req, _p, admin) => {
  const d = await leerJson(
    req,
    z.object({
      nombre: z.string().trim().min(3, 'Escriba el nombre del evento').max(120),
      fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable().or(z.literal('')),
      ubicacion: z.string().max(160).optional(),
      modo_registro: z.enum(['libre', 'validado']).optional(),
    }),
  );
  const id = await crearEvento({ ...d, fecha: d.fecha || null }, admin.usuario);
  return { id };
});
