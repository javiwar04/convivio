import { rutaAdmin } from '@/lib/api';
import { pool, q, registrarBitacora } from '@/lib/db';

export const dynamic = 'force-dynamic';

/** Copia de seguridad completa en JSON (sin contraseñas ni archivos multimedia). */
export const GET = rutaAdmin(async (_req, _p, admin) => {
  const tablas = ['establecimientos', 'departamentos', 'colaboradores', 'eventos', 'participantes', 'sorteos', 'bitacora'];
  const datos: Record<string, unknown[]> = {};
  for (const t of tablas) datos[t] = await q(`SELECT * FROM ${t} ORDER BY id`);
  datos.usuarios_admin = await q('SELECT id, usuario, nombre, activo, created_at FROM usuarios_admin ORDER BY id');
  await registrarBitacora(pool, null, admin.usuario, 'respaldo.descargado', {});
  const fecha = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
  return new Response(JSON.stringify({ generado: new Date().toISOString(), version: 1, datos }, null, 1), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="respaldo-convivio-${fecha}.json"`,
      'Cache-Control': 'no-store',
    },
  });
});
