import { z } from 'zod';
import { idNum, leerJson, rutaAdmin } from '@/lib/api';
import { notificar, registrarBitacora, tx } from '@/lib/db';

/** Controla qué muestra la pantalla de proyección: "espera" retira al ganador actual de la pantalla. */
export const POST = rutaAdmin<{ id: string }>(async (req, { id }, admin) => {
  const eventoId = idNum(id);
  const { accion } = await leerJson(req, z.object({ accion: z.enum(['espera', 'refrescar']) }));
  return tx(async (c) => {
    if (accion === 'espera') {
      await c.query('UPDATE eventos SET pantalla_sorteo_id = NULL, updated_at = now() WHERE id = $1', [eventoId]);
      await registrarBitacora(c, eventoId, admin.usuario, 'pantalla.espera', {});
    }
    await notificar(eventoId, 'pantalla', c);
    return { ok: true };
  });
});
