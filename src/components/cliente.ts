'use client';
import { useCallback, useEffect, useRef, useState } from 'react';

export class ErrorApi extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

/** fetch con JSON y mensajes de error en español. */
export async function api<T = any>(url: string, opciones: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, ...init } = opciones;
  let r: Response;
  try {
    r = await fetch(url, {
      ...init,
      headers: { ...(json !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(init.headers ?? {}) },
      body: json !== undefined ? JSON.stringify(json) : init.body,
      cache: 'no-store',
    });
  } catch {
    throw new ErrorApi('Sin conexión a internet. Intente de nuevo.', 0);
  }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    if (r.status === 401 && url.startsWith('/api/admin') && typeof window !== 'undefined') {
      window.location.href = `/admin/login?volver=${encodeURIComponent(window.location.pathname)}`;
    }
    throw new ErrorApi(data.error ?? `Error ${r.status}`, r.status);
  }
  return data as T;
}

export type EstadoConexion = 'conectando' | 'en-linea' | 'reconectando';

/**
 * Se suscribe a los avisos en tiempo real (SSE) y llama a `recargar` cada vez que algo cambia.
 * - EventSource se reconecta solo si se cae internet.
 * - Además, cada `respaldoMs` se recarga el estado por si se perdió algún aviso.
 * - Al volver a la pestaña o recuperar la red, se recarga de inmediato.
 */
export function useTiempoReal(url: string | null, recargar: () => void, respaldoMs = 20_000) {
  const [estado, setEstado] = useState<EstadoConexion>('conectando');
  const ref = useRef(recargar);
  ref.current = recargar;
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);

  const programar = useCallback(() => {
    if (temporizador.current) return;
    temporizador.current = setTimeout(() => {
      temporizador.current = null;
      ref.current();
    }, 250);
  }, []);

  useEffect(() => {
    if (!url) return;
    let es: EventSource | null = null;
    let cerrado = false;
    let reintento: ReturnType<typeof setTimeout> | null = null;

    const abrir = () => {
      if (cerrado) return;
      es = new EventSource(url);
      es.addEventListener('hola', () => {
        setEstado('en-linea');
        ref.current();
      });
      es.addEventListener('cambio', programar);
      es.onerror = () => {
        setEstado('reconectando');
        // Si el navegador abandonó la conexión (p. ej. 401/404), volver a intentar manualmente.
        if (es && es.readyState === EventSource.CLOSED) {
          es.close();
          reintento = setTimeout(abrir, 3000);
        }
      };
    };
    abrir();

    const respaldo = setInterval(() => ref.current(), respaldoMs);
    const alVolver = () => {
      if (document.visibilityState === 'visible') ref.current();
    };
    const enLinea = () => {
      ref.current();
      if (es?.readyState === EventSource.CLOSED) abrir();
    };
    document.addEventListener('visibilitychange', alVolver);
    window.addEventListener('online', enLinea);
    return () => {
      cerrado = true;
      es?.close();
      if (reintento) clearTimeout(reintento);
      clearInterval(respaldo);
      document.removeEventListener('visibilitychange', alVolver);
      window.removeEventListener('online', enLinea);
    };
  }, [url, respaldoMs, programar]);

  return estado;
}

export function formatoHora(d: string | Date | null | undefined, conFecha = false) {
  if (!d) return '';
  return new Date(d).toLocaleString('es-GT', conFecha ? { dateStyle: 'short', timeStyle: 'short' } : { timeStyle: 'short' });
}

/** Identificador aleatorio (funciona también fuera de HTTPS, donde crypto.randomUUID no existe). */
export function idAleatorio() {
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
}
