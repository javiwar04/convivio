import 'server-only';
import { NextResponse } from 'next/server';
import { ZodError, type ZodType } from 'zod';
import { obtenerAdmin, type Admin } from './auth';
import { q1 } from './db';

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}

function manejarError(e: unknown) {
  if (e instanceof ApiError) return json({ error: e.message }, e.status);
  if (e instanceof ZodError) {
    const i = e.issues[0];
    return json({ error: i?.message || 'Datos inválidos', campo: i?.path?.join('.') }, 400);
  }
  const pg = e as { code?: string; constraint?: string };
  if (pg?.code === '23505') return json({ error: 'El registro ya existe', restriccion: pg.constraint }, 409);
  console.error(e);
  return json({ error: 'Error interno del servidor' }, 500);
}

/** Verifica que las peticiones que modifican datos vengan de la propia aplicación (anti-CSRF). */
function origenValido(req: Request) {
  const origin = req.headers.get('origin');
  if (!origin) return true; // peticiones del mismo origen sin cabecera (navegadores antiguos) o scripts
  try {
    const o = new URL(origin);
    const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host');
    return o.host === host;
  } catch {
    return false;
  }
}

type Ctx<P> = { params: Promise<P> };

export function rutaPublica<P = Record<string, string>>(fn: (req: Request, params: P) => Promise<unknown>) {
  return async (req: Request, ctx: Ctx<P>) => {
    try {
      const r = await fn(req, await ctx.params);
      return r instanceof Response ? r : json(r ?? { ok: true });
    } catch (e) {
      return manejarError(e);
    }
  };
}

export function rutaAdmin<P = Record<string, string>>(fn: (req: Request, params: P, admin: Admin) => Promise<unknown>) {
  return async (req: Request, ctx: Ctx<P>) => {
    try {
      const admin = await obtenerAdmin();
      if (!admin) return json({ error: 'Sesión no válida. Inicie sesión nuevamente.' }, 401);
      const activo = await q1('SELECT 1 FROM usuarios_admin WHERE id = $1 AND activo', [admin.id]);
      if (!activo) return json({ error: 'Usuario deshabilitado' }, 401);
      if (req.method !== 'GET' && !origenValido(req)) return json({ error: 'Origen no permitido' }, 403);
      const r = await fn(req, await ctx.params, admin);
      return r instanceof Response ? r : json(r ?? { ok: true });
    } catch (e) {
      return manejarError(e);
    }
  };
}

export async function leerJson<T>(req: Request, schema: ZodType<T>): Promise<T> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    throw new ApiError(400, 'Cuerpo de la petición inválido');
  }
  return schema.parse(body);
}

export function idNum(v: string): number {
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) throw new ApiError(404, 'No encontrado');
  return n;
}

export function ipCliente(req: Request) {
  return (req.headers.get('x-forwarded-for')?.split(',')[0] ?? req.headers.get('x-real-ip') ?? 'local').trim();
}

/** URL base pública (para los códigos QR). */
export function urlBase(req: Request) {
  const env = process.env.PUBLIC_URL?.replace(/\/$/, '');
  if (env) return env;
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? 'localhost:3000';
  const proto = req.headers.get('x-forwarded-proto') ?? (host.startsWith('localhost') ? 'http' : 'https');
  return `${proto}://${host}`;
}
