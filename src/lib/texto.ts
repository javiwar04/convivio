// Utilidades de texto compartidas por servidor y navegador.

const PARTICULAS = new Set(['de', 'del', 'la', 'las', 'los', 'y', 'e', 'da', 'di', 'van', 'von']);

/** Quita caracteres de control y espacios repetidos. */
export function limpiar(s: string): string {
  return (s ?? '')
    .normalize('NFC')
    .replace(/[\u0000-\u001f\u007f<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** "maría  JOSÉ de la cruz" → "María José de la Cruz" */
export function nombrePropio(s: string): string {
  return limpiar(s)
    .toLocaleLowerCase('es')
    .split(' ')
    .map((w, i) =>
      i > 0 && PARTICULAS.has(w)
        ? w
        : w
            .split('-')
            .map((p) => p.charAt(0).toLocaleUpperCase('es') + p.slice(1))
            .join('-'),
    )
    .join(' ');
}

/** Clave para comparar nombres: minúsculas, sin tildes ni signos. */
export function claveNombre(s: string): string {
  return limpiar(s)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9 ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizarCodigo(s: string | null | undefined): string | null {
  const c = limpiar(s ?? '')
    .toUpperCase()
    .replace(/\s+/g, '');
  return c ? c : null;
}

export function iniciales(nombres: string, apellidos = ''): string {
  const a = limpiar(nombres).charAt(0);
  const b = limpiar(apellidos).charAt(0) || limpiar(nombres).split(' ')[1]?.charAt(0) || '';
  return (a + b).toLocaleUpperCase('es');
}

/** Nombre corto para la pantalla: primer nombre + primer apellido. */
export function nombreCorto(nombres: string, apellidos: string): string {
  const n = limpiar(nombres).split(' ')[0] ?? '';
  const ap = limpiar(apellidos).split(' ');
  const a = PARTICULAS.has((ap[0] ?? '').toLowerCase()) ? ap.slice(0, 2).join(' ') : ap[0] ?? '';
  return `${n} ${a}`.trim();
}
