import { z } from 'zod';
import { idNum, leerJson, rutaAdmin } from '@/lib/api';
import { cambiarEstado, ESTADOS } from '@/lib/eventos';

export const POST = rutaAdmin<{ id: string }>(async (req, { id }, admin) => {
  const { estado } = await leerJson(req, z.object({ estado: z.enum(ESTADOS) }));
  return cambiarEstado(idNum(id), estado, admin.usuario);
});
