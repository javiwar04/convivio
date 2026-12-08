import { z } from 'zod';
import { ApiError, leerJson, rutaAdmin } from '@/lib/api';
import { pool, q, registrarBitacora } from '@/lib/db';
import { limpiar } from '@/lib/texto';

export const dynamic = 'force-dynamic';

export const GET = rutaAdmin(async () => {
  const [establecimientos, departamentos] = await Promise.all([
    q('SELECT id, nombre, activo, orden FROM establecimientos ORDER BY orden, nombre'),
    q('SELECT id, nombre, activo, orden FROM departamentos ORDER BY orden, nombre'),
  ]);
  return { establecimientos, departamentos };
});

const Cat = z.enum(['establecimientos', 'departamentos']);

export const POST = rutaAdmin(async (req, _p, admin) => {
  const d = await leerJson(req, z.object({ catalogo: Cat, nombre: z.string().trim().min(2).max(80) }));
  const nombre = limpiar(d.nombre);
  const r = await q(
    `INSERT INTO ${d.catalogo} (nombre, orden) VALUES ($1, (SELECT COALESCE(MAX(orden),0)+1 FROM ${d.catalogo})) RETURNING id`,
    [nombre],
  );
  await registrarBitacora(pool, null, admin.usuario, 'catalogo.agregado', { catalogo: d.catalogo, nombre });
  return { id: r[0].id };
});

export const PATCH = rutaAdmin(async (req, _p, admin) => {
  const d = await leerJson(
    req,
    z.object({
      catalogo: Cat,
      id: z.number().int().positive(),
      nombre: z.string().trim().min(2).max(80).optional(),
      activo: z.boolean().optional(),
      orden: z.number().int().optional(),
    }),
  );
  const r = await q(
    `UPDATE ${d.catalogo} SET nombre = COALESCE($2, nombre), activo = COALESCE($3, activo), orden = COALESCE($4, orden)
      WHERE id = $1 RETURNING id`,
    [d.id, d.nombre ? limpiar(d.nombre) : null, d.activo ?? null, d.orden ?? null],
  );
  if (!r.length) throw new ApiError(404, 'No encontrado');
  await registrarBitacora(pool, null, admin.usuario, 'catalogo.editado', d);
  return { ok: true };
});
