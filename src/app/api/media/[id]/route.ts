import { q1 } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id) || id <= 0) return new Response('No encontrado', { status: 404 });
  const m = await q1<{ mime: string; datos: Buffer }>('SELECT mime, datos FROM media WHERE id = $1', [id]);
  if (!m) return new Response('No encontrado', { status: 404 });
  return new Response(new Uint8Array(m.datos), {
    headers: {
      'Content-Type': m.mime,
      'Cache-Control': 'public, max-age=31536000, immutable',
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'",
    },
  });
}
