import { json } from '@/lib/api';
import { eventoPorPantalla } from '@/lib/eventos';
import { streamEvento } from '@/lib/realtime';

export const dynamic = 'force-dynamic';

export async function GET(req: Request, ctx: { params: Promise<{ token: string }> }) {
  const ev = await eventoPorPantalla((await ctx.params).token);
  if (!ev) return json({ error: 'Pantalla no encontrada' }, 404);
  return streamEvento(req, ev.id);
}
