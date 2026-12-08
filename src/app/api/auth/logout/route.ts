import { rutaPublica } from '@/lib/api';
import { cerrarSesion } from '@/lib/auth';

export const POST = rutaPublica(async () => {
  await cerrarSesion();
  return { ok: true };
});
