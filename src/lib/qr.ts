import 'server-only';
import QRCode from 'qrcode';

export function urlRegistro(base: string, slug: string) {
  return `${base}/r/${slug}`;
}

/** Página donde el público vota en las actividades del evento. */
export function urlVotacion(base: string, slug: string) {
  return `${base}/v/${slug}`;
}

export async function qrSvg(texto: string, oscuro = '#04261E', claro = '#FFFFFF') {
  return QRCode.toString(texto, { type: 'svg', errorCorrectionLevel: 'M', margin: 2, color: { dark: oscuro, light: claro } });
}

export async function qrPng(texto: string, ancho = 1200) {
  return QRCode.toBuffer(texto, { type: 'png', errorCorrectionLevel: 'M', margin: 2, width: ancho });
}
