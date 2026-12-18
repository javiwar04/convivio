import { urlBase } from '@/lib/api';
import { eventoPorPantalla } from '@/lib/eventos';
import { qrSvg, urlRegistro, urlVotacion } from '@/lib/qr';

export const dynamic = 'force-dynamic';

/** QR que se muestra en la pantalla de proyección (registro, o ?tipo=votar para votar). */
export async function GET(req: Request, ctx: { params: Promise<{ token: string }> }) {
  const ev = await eventoPorPantalla((await ctx.params).token);
  if (!ev) return new Response('No encontrado', { status: 404 });
  const votar = new URL(req.url).searchParams.get('tipo') === 'votar';
  const url = votar ? urlVotacion(urlBase(req), ev.slug) : urlRegistro(urlBase(req), ev.slug);
  return new Response(await qrSvg(url), {
    headers: { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'no-store', 'X-Registro-Url': url },
  });
}
