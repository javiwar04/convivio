import { z } from 'zod';
import { ApiError, ipCliente, leerJson, rutaPublica } from '@/lib/api';
import { listarActividades } from '@/lib/actividades';
import { notificar, q, q1, tx } from '@/lib/db';
import { dispositivo, hashIp } from '@/lib/dispositivo';
import { eventoPorSlug } from '@/lib/eventos';
import { temaCompleto } from '@/lib/tema';

export const dynamic = 'force-dynamic';

async function cargar(slug: string) {
  const ev = await eventoPorSlug(slug);
  if (!ev) throw new ApiError(404, 'Este código QR no corresponde a ningún evento.');
  return ev;
}

/** Actividades del evento para votar. Nunca revela cuántos votos lleva cada participante. */
export const GET = rutaPublica<{ slug: string }>(async (_req, { slug }) => {
  const ev = await cargar(slug);
  const disp = await dispositivo(true);
  const acts = (await listarActividades(ev.id)).filter((a) => a.estado !== 'preparacion' && a.opciones.length > 0);
  const mios = disp
    ? await q<{ actividad_id: number; opcion_id: number }>(
        'SELECT actividad_id, opcion_id FROM votos WHERE dispositivo = $1 AND actividad_id = ANY($2::int[])',
        [disp, acts.map((a) => a.id)],
      )
    : [];
  const tema = temaCompleto(ev.tema);
  return {
    evento: {
      nombre: ev.nombre,
      logo: ev.logo_media_id ? `/api/media/${ev.logo_media_id}` : null,
      tema: {
        colorPrimario: tema.colorPrimario,
        colorFondo: tema.colorFondo,
        colorAcento: tema.colorAcento,
        colorDetalle: tema.colorDetalle,
        decoracion: tema.decoracion,
      },
    },
    actividades: acts.map((a) => ({
      id: a.id,
      nombre: a.nombre,
      premio: a.premio,
      descripcion: a.descripcion,
      abierta: a.estado === 'votacion' && ev.estado !== 'finalizado',
      miVoto: mios.find((m) => m.actividad_id === a.id)?.opcion_id ?? null,
      opciones: a.opciones.map((o) => ({ id: o.id, nombre: o.nombre, detalle: o.detalle })),
    })),
  };
});

export const POST = rutaPublica<{ slug: string }>(async (req, { slug }) => {
  const ev = await cargar(slug);
  const ipHash = hashIp(ipCliente(req));

  // Limitación por IP (todo el salón comparte el wifi: límite generoso)
  await q('INSERT INTO intentos_registro (ip_hash) VALUES ($1)', [ipHash]);
  const intentos = (await q1<{ n: number }>(
    "SELECT count(*)::int AS n FROM intentos_registro WHERE ip_hash = $1 AND created_at > now() - interval '5 minutes'",
    [ipHash],
  ))!.n;
  if (intentos > 200) throw new ApiError(429, 'Demasiados intentos. Espere un momento e intente de nuevo.');

  const d = await leerJson(req, z.object({ actividadId: z.number().int().positive(), opcionId: z.number().int().positive() }));
  const disp = await dispositivo(true);
  if (!disp) throw new ApiError(400, 'Active las cookies de su navegador para poder votar.');

  return tx(async (c) => {
    const a = await q1<{ id: number; estado: string }>(
      'SELECT id, estado FROM actividades WHERE id = $1 AND evento_id = $2',
      [d.actividadId, ev.id],
      c,
    );
    if (!a) throw new ApiError(404, 'Actividad no encontrada');
    if (a.estado !== 'votacion' || ev.estado === 'finalizado') throw new ApiError(409, 'La votación de esta actividad está cerrada.');
    const o = await q1('SELECT 1 FROM actividad_opciones WHERE id = $1 AND actividad_id = $2', [d.opcionId, a.id], c);
    if (!o) throw new ApiError(404, 'Participante no encontrado');
    // Un voto por teléfono: si ya votó, se cambia su voto
    const r = await q1<{ nuevo: boolean }>(
      `INSERT INTO votos (actividad_id, opcion_id, dispositivo, ip_hash) VALUES ($1,$2,$3,$4)
       ON CONFLICT (actividad_id, dispositivo) DO UPDATE SET opcion_id = EXCLUDED.opcion_id, ip_hash = EXCLUDED.ip_hash, updated_at = now()
       RETURNING (xmax = 0) AS nuevo`,
      [a.id, d.opcionId, disp, ipHash],
      c,
    );
    await notificar(ev.id, 'voto', c);
    return { ok: true, cambio: !r!.nuevo };
  });
});
