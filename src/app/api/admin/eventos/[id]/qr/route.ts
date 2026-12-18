import { idNum, rutaAdmin, urlBase } from '@/lib/api';
import { obtenerEvento } from '@/lib/eventos';
import { qrPng, qrSvg, urlRegistro, urlVotacion } from '@/lib/qr';

export const dynamic = 'force-dynamic';

/** Descarga del código QR: ?formato=png|svg  &tipo=votar para el de votación */
export const GET = rutaAdmin<{ id: string }>(async (req, { id }) => {
  const ev = await obtenerEvento(idNum(id));
  const sp = new URL(req.url).searchParams;
  const votar = sp.get('tipo') === 'votar';
  const url = votar ? urlVotacion(urlBase(req), ev.slug) : urlRegistro(urlBase(req), ev.slug);
  const formato = sp.get('formato') === 'svg' ? 'svg' : 'png';
  const descargar = sp.has('descargar');
  const nombre = `QR ${votar ? 'votación' : 'registro'} - ${ev.nombre}`.replace(/[^\p{L}\p{N} ._-]/gu, '').slice(0, 80);
  const disp: Record<string, string> = descargar ? { 'Content-Disposition': `attachment; filename="qr.${formato}"; filename*=UTF-8''${encodeURIComponent(nombre)}.${formato}` } : {};
  if (formato === 'svg')
    return new Response(await qrSvg(url), { headers: { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'no-store', ...disp } });
  return new Response(new Uint8Array(await qrPng(url)), { headers: { 'Content-Type': 'image/png', 'Cache-Control': 'no-store', ...disp } });
});
