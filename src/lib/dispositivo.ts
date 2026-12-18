import 'server-only';
import { createHash, randomBytes } from 'node:crypto';
import { cookies } from 'next/headers';

const COOKIE_DISP = 'cvv_dev';

/** Huella anónima del teléfono (cookie): permite un voto por teléfono sin pedir datos. */
export async function dispositivo(crear: boolean) {
  const jar = await cookies();
  let d = jar.get(COOKIE_DISP)?.value;
  if (!d && crear) {
    d = randomBytes(16).toString('base64url');
    jar.set(COOKIE_DISP, d, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 365,
      secure: process.env.NODE_ENV === 'production' && process.env.COOKIE_INSECURE !== 'true',
    });
  }
  return d ?? null;
}

export function hashIp(ip: string) {
  return createHash('sha256').update(`${ip}|${process.env.SESSION_SECRET}`).digest('hex').slice(0, 32);
}
