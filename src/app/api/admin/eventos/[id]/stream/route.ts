import { obtenerAdmin } from '@/lib/auth';
import { json } from '@/lib/api';
import { streamEvento } from '@/lib/realtime';

export const dynamic = 'force-dynamic';

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  if (!(await obtenerAdmin())) return json({ error: 'No autorizado' }, 401);
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id)) return json({ error: 'No encontrado' }, 404);
  return streamEvento(req, id);
}
