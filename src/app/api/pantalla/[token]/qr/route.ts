import { urlBase } from '@/lib/api';
import { eventoPorPantalla } from '@/lib/eventos';
import { qrSvg, urlRegistro } from '@/lib/qr';

export const dynamic = 'force-dynamic';

/** QR que se muestra en la pantalla de proyección durante la inscripción. */
export async function GET(req: Request, ctx: { params: Promise<{ token: string }> }) {
  const ev = await eventoPorPantalla((await ctx.params).token);
  if (!ev) return new Response('No encontrado', { status: 404 });
  const url = urlRegistro(urlBase(req), ev.slug);
  return new Response(await qrSvg(url), {
    headers: { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'no-store', 'X-Registro-Url': url },
  });
}
