import 'server-only';
import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';

export const COOKIE_ADMIN = 'cvv_admin';
const DURACION_H = 14;

export type Admin = { id: number; usuario: string };

function secreto() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error('SESSION_SECRET no está configurado (mínimo 32 caracteres)');
  return new TextEncoder().encode(s);
}

export async function firmar(payload: Record<string, unknown>, expira: string) {
  return new SignJWT(payload).setProtectedHeader({ alg: 'HS256' }).setIssuedAt().setExpirationTime(expira).sign(secreto());
}

export async function verificar<T>(token: string | undefined): Promise<T | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secreto(), { algorithms: ['HS256'] });
    return payload as T;
  } catch {
    return null;
  }
}

export async function iniciarSesion(admin: Admin) {
  const token = await firmar({ sub: String(admin.id), usuario: admin.usuario, tipo: 'admin' }, `${DURACION_H}h`);
  (await cookies()).set(COOKIE_ADMIN, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production' && process.env.COOKIE_INSECURE !== 'true',
    path: '/',
    maxAge: DURACION_H * 3600,
  });
}

export async function cerrarSesion() {
  (await cookies()).delete(COOKIE_ADMIN);
}

export async function obtenerAdmin(): Promise<Admin | null> {
  const p = await verificar<{ sub: string; usuario: string; tipo: string }>((await cookies()).get(COOKIE_ADMIN)?.value);
  if (!p || p.tipo !== 'admin') return null;
  return { id: Number(p.sub), usuario: p.usuario };
}
