import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { ApiError, ipCliente, leerJson, rutaPublica } from '@/lib/api';
import { iniciarSesion } from '@/lib/auth';
import { q1, registrarBitacora, pool } from '@/lib/db';

export const dynamic = 'force-dynamic';

const intentos = new Map<string, { n: number; desde: number }>();
// Hash ficticio para que un usuario inexistente tarde lo mismo que uno real (no revela qué usuarios existen).
const HASH_FALSO = bcrypt.hashSync('usuario-inexistente', 12);

export const POST = rutaPublica(async (req) => {
  const ip = ipCliente(req);
  const a = intentos.get(ip);
  const ahora = Date.now();
  if (a && ahora - a.desde < 10 * 60_000 && a.n >= 8)
    throw new ApiError(429, 'Demasiados intentos fallidos. Espere 10 minutos.');

  const { usuario, password } = await leerJson(
    req,
    z.object({ usuario: z.string().min(1).max(60), password: z.string().min(1).max(200) }),
  );
  const u = await q1<{ id: number; usuario: string; password_hash: string }>(
    'SELECT id, usuario, password_hash FROM usuarios_admin WHERE lower(usuario) = lower($1) AND activo',
    [usuario.trim()],
  );
  const ok = await bcrypt.compare(password, u?.password_hash ?? HASH_FALSO);
  if (!u || !ok) {
    const prev = a && ahora - a.desde < 10 * 60_000 ? a : { n: 0, desde: ahora };
    intentos.set(ip, { n: prev.n + 1, desde: prev.desde });
    throw new ApiError(401, 'Usuario o contraseña incorrectos');
  }
  intentos.delete(ip);
  await iniciarSesion({ id: u.id, usuario: u.usuario });
  await registrarBitacora(pool, null, u.usuario, 'sesion.inicio', {});
  return { ok: true };
});
