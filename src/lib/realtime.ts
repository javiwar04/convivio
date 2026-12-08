import 'server-only';
import { EventEmitter } from 'node:events';
import { Client } from 'pg';
import { sslConfig } from './db';

/**
 * Sincronización en tiempo real.
 * Cada cambio hace `pg_notify('convivio', ...)`. Este módulo mantiene UNA conexión
 * escuchando ese canal y reparte los avisos a todas las conexiones SSE abiertas.
 * Funciona aunque haya varias instancias del servidor, porque el aviso pasa por PostgreSQL.
 */
type Aviso = { eventoId: number | '*'; tipo: string };
type G = typeof globalThis & { __cvvBus?: EventEmitter };
const g = globalThis as G;

function conectar(bus: EventEmitter, intento = 0) {
  const c = new Client({ connectionString: process.env.DATABASE_URL, ssl: sslConfig() });
  let caido = false;
  const reintentar = () => {
    if (caido) return;
    caido = true;
    c.end().catch(() => {});
    const espera = Math.min(15_000, 500 * 2 ** intento);
    setTimeout(() => conectar(bus, intento + 1), espera);
  };
  c.on('notification', (m) => {
    try {
      bus.emit('aviso', JSON.parse(m.payload ?? '{}') as Aviso);
    } catch {}
  });
  c.on('error', reintentar);
  c.on('end', reintentar);
  c.connect()
    .then(() => c.query('LISTEN convivio'))
    .then(() => {
      intento = 0;
      // Tras reconectar, pedir a todos que recarguen su estado por si se perdió algún aviso.
      bus.emit('aviso', { eventoId: '*', tipo: 'reconectado' } satisfies Aviso);
    })
    .catch(reintentar);
}

export function bus(): EventEmitter {
  if (!g.__cvvBus) {
    const b = new EventEmitter();
    b.setMaxListeners(0);
    g.__cvvBus = b;
    conectar(b);
  }
  return g.__cvvBus;
}

/** Respuesta Server-Sent Events para un evento. */
export function streamEvento(req: Request, eventoId: number) {
  const enc = new TextEncoder();
  let limpiar = () => {};
  const stream = new ReadableStream({
    start(ctrl) {
      const enviar = (txt: string) => {
        try {
          ctrl.enqueue(enc.encode(txt));
        } catch {
          limpiar();
        }
      };
      enviar(`retry: 2000\nevent: hola\ndata: ${JSON.stringify({ t: Date.now() })}\n\n`);
      const onAviso = (a: Aviso) => {
        if (a.eventoId === eventoId || a.eventoId === '*') enviar(`event: cambio\ndata: ${JSON.stringify(a)}\n\n`);
      };
      const b = bus();
      b.on('aviso', onAviso);
      const latido = setInterval(() => enviar(`: ping ${Date.now()}\n\n`), 15_000);
      limpiar = () => {
        clearInterval(latido);
        b.off('aviso', onAviso);
        try {
          ctrl.close();
        } catch {}
      };
      req.signal.addEventListener('abort', () => limpiar());
    },
    cancel() {
      limpiar();
    },
  });
  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
