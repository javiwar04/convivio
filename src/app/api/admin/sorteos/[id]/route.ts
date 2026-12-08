import { z } from 'zod';
import { idNum, leerJson, rutaAdmin } from '@/lib/api';
import { resolverSorteo } from '@/lib/sorteo';

export const POST = rutaAdmin<{ id: string }>(async (req, { id }, admin) => {
  const { accion, motivo } = await leerJson(
    req,
    z.object({ accion: z.enum(['entregado', 'pendiente', 'ausente']), motivo: z.string().max(200).optional() }),
  );
  return resolverSorteo(idNum(id), accion, admin.usuario, motivo);
});
