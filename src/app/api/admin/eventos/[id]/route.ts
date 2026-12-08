import { z } from 'zod';
import { ApiError, idNum, leerJson, rutaAdmin, urlBase } from '@/lib/api';
import { notificar, q1, registrarBitacora, tx } from '@/lib/db';
import { obtenerEvento, resumenEvento, sorteoActual } from '@/lib/eventos';
import { urlRegistro } from '@/lib/qr';
import { TemaSchema, temaCompleto } from '@/lib/tema';

export const dynamic = 'force-dynamic';

export const GET = rutaAdmin<{ id: string }>(async (req, { id }) => {
  const ev = await obtenerEvento(idNum(id));
  const [resumen, actual, seleccionado] = await Promise.all([
    resumenEvento(ev.id),
    sorteoActual(ev.id),
    q1(
      `SELECT s.id, s.numero, s.estado, s.created_at, s.total_elegibles, p.nombres, p.apellidos, p.codigo_colaborador,
              e.nombre AS establecimiento, d.nombre AS departamento
         FROM sorteos s JOIN participantes p ON p.id = s.participante_id
         LEFT JOIN establecimientos e ON e.id = p.establecimiento_id
         LEFT JOIN departamentos d ON d.id = p.departamento_id
        WHERE s.evento_id = $1 ORDER BY s.numero DESC LIMIT 1`,
      [ev.id],
    ),
  ]);
  const base = urlBase(req);
  return {
    evento: { ...ev, tema: temaCompleto(ev.tema) },
    urls: {
      registro: urlRegistro(base, ev.slug),
      pantalla: `${base}/pantalla/${ev.pantalla_token}`,
      esLocal: /localhost|127\.0\.0\.1|\[::1\]/.test(base),
    },
    resumen,
    enPantalla: actual ?? null,
    ultimo: seleccionado ?? null,
  };
});

const Patch = z.object({
  nombre: z.string().trim().min(3).max(120).optional(),
  fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional().or(z.literal('')),
  ubicacion: z.string().max(160).optional(),
  modo_registro: z.enum(['libre', 'validado']).optional(),
  tema: TemaSchema.partial().optional(),
  logo_media_id: z.number().int().positive().nullable().optional(),
  fondo_media_id: z.number().int().positive().nullable().optional(),
  musica_media_id: z.number().int().positive().nullable().optional(),
});

export const PATCH = rutaAdmin<{ id: string }>(async (req, { id }, admin) => {
  const eventoId = idNum(id);
  const d = await leerJson(req, Patch);
  return tx(async (c) => {
    const ev = await obtenerEvento(eventoId, c);
    if (ev.estado === 'finalizado') throw new ApiError(409, 'El evento ya finalizó y no puede modificarse.');
    const tema = d.tema ? { ...temaCompleto(ev.tema), ...d.tema } : temaCompleto(ev.tema);
    await c.query(
      `UPDATE eventos SET
         nombre = COALESCE($2, nombre),
         fecha = CASE WHEN $3::boolean THEN $4::date ELSE fecha END,
         ubicacion = COALESCE($5, ubicacion),
         modo_registro = COALESCE($6, modo_registro),
         tema = $7,
         logo_media_id = CASE WHEN $8::boolean THEN $9::int ELSE logo_media_id END,
         fondo_media_id = CASE WHEN $10::boolean THEN $11::int ELSE fondo_media_id END,
         musica_media_id = CASE WHEN $12::boolean THEN $13::int ELSE musica_media_id END,
         updated_at = now()
       WHERE id = $1`,
      [
        eventoId,
        d.nombre ?? null,
        d.fecha !== undefined,
        d.fecha || null,
        d.ubicacion ?? null,
        d.modo_registro ?? null,
        JSON.stringify(tema),
        d.logo_media_id !== undefined,
        d.logo_media_id ?? null,
        d.fondo_media_id !== undefined,
        d.fondo_media_id ?? null,
        d.musica_media_id !== undefined,
        d.musica_media_id ?? null,
      ],
    );
    await registrarBitacora(c, eventoId, admin.usuario, 'evento.configuracion', { cambios: Object.keys(d) });
    await notificar(eventoId, 'config', c);
    return { ok: true };
  });
});

/** Solo los eventos de demostración pueden eliminarse; los reales se conservan como historial. */
export const DELETE = rutaAdmin<{ id: string }>(async (_req, { id }, admin) => {
  const ev = await obtenerEvento(idNum(id));
  if (!ev.es_demo) throw new ApiError(409, 'Los eventos reales no se eliminan: se conservan como historial. Puede finalizarlo.');
  return tx(async (c) => {
    await c.query('DELETE FROM eventos WHERE id = $1', [ev.id]);
    await registrarBitacora(c, null, admin.usuario, 'evento.demo_eliminado', { eventoId: ev.id, nombre: ev.nombre });
    return { ok: true };
  });
});
