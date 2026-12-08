import { idNum, rutaAdmin, urlBase } from '@/lib/api';
import { obtenerEvento } from '@/lib/eventos';
import { qrPng, qrSvg, urlRegistro } from '@/lib/qr';

export const dynamic = 'force-dynamic';

/** Descarga del código QR del registro: ?formato=png|svg */
export const GET = rutaAdmin<{ id: string }>(async (req, { id }) => {
  const ev = await obtenerEvento(idNum(id));
  const url = urlRegistro(urlBase(req), ev.slug);
  const formato = new URL(req.url).searchParams.get('formato') === 'svg' ? 'svg' : 'png';
  const descargar = new URL(req.url).searchParams.has('descargar');
  const nombre = `QR - ${ev.nombre}`.replace(/[^\p{L}\p{N} ._-]/gu, '').slice(0, 80);
  const disp: Record<string, string> = descargar ? { 'Content-Disposition': `attachment; filename="qr.${formato}"; filename*=UTF-8''${encodeURIComponent(nombre)}.${formato}` } : {};
  if (formato === 'svg')
    return new Response(await qrSvg(url), { headers: { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'no-store', ...disp } });
  return new Response(new Uint8Array(await qrPng(url)), { headers: { 'Content-Type': 'image/png', 'Cache-Control': 'no-store', ...disp } });
});
