import { z } from 'zod';
import { idNum, leerJson, rutaAdmin } from '@/lib/api';
import { realizarSorteo } from '@/lib/sorteo';

export const POST = rutaAdmin<{ id: string }>(async (req, { id }, admin) => {
  const { solicitudId } = await leerJson(req, z.object({ solicitudId: z.string().min(8).max(64) }));
  return realizarSorteo(idNum(id), admin.usuario, solicitudId);
});
