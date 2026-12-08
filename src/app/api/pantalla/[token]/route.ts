import { ApiError, rutaPublica } from '@/lib/api';
import { estadoPantalla, eventoPorPantalla } from '@/lib/eventos';

export const dynamic = 'force-dynamic';

export const GET = rutaPublica<{ token: string }>(async (_req, { token }) => {
  const ev = await eventoPorPantalla(token);
  if (!ev) throw new ApiError(404, 'Pantalla no encontrada');
  return estadoPantalla(ev);
});
