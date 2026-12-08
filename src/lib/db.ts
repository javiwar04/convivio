import 'server-only';
import { Pool, type PoolClient, type QueryResultRow } from 'pg';

type G = typeof globalThis & { __cvvPool?: Pool };
const g = globalThis as G;

export function sslConfig() {
  return process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: false } : undefined;
}

export const pool: Pool =
  g.__cvvPool ??
  (g.__cvvPool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: sslConfig(),
    max: Number(process.env.DATABASE_POOL ?? 10),
    idleTimeoutMillis: 30_000,
  }));

export type Db = Pool | PoolClient;

export async function q<T extends QueryResultRow = Record<string, any>>(
  text: string,
  params: unknown[] = [],
  db: Db = pool,
): Promise<T[]> {
  const r = await db.query<T>(text, params as any[]);
  return r.rows;
}

export async function q1<T extends QueryResultRow = Record<string, any>>(
  text: string,
  params: unknown[] = [],
  db: Db = pool,
): Promise<T | undefined> {
  return (await q<T>(text, params, db))[0];
}

/** Ejecuta fn dentro de una transacción. Si algo falla, se revierte todo. */
export async function tx<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const r = await fn(c);
    await c.query('COMMIT');
    return r;
  } catch (e) {
    await c.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}

/**
 * Avisa a todas las pantallas/paneles conectados que el evento cambió.
 * Dentro de una transacción, el aviso se entrega solo al confirmar (COMMIT).
 */
export async function notificar(eventoId: number, tipo: string, db: Db = pool) {
  await db.query('SELECT pg_notify($1, $2)', ['convivio', JSON.stringify({ eventoId, tipo })]);
}

export async function registrarBitacora(
  db: Db,
  eventoId: number | null,
  usuario: string,
  accion: string,
  detalle: Record<string, unknown> = {},
) {
  await db.query('INSERT INTO bitacora (evento_id, usuario, accion, detalle) VALUES ($1,$2,$3,$4)', [
    eventoId,
    usuario,
    accion,
    JSON.stringify(detalle),
  ]);
}
