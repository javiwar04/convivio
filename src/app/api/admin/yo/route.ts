import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { ApiError, leerJson, rutaAdmin } from '@/lib/api';
import { pool, q, q1, registrarBitacora } from '@/lib/db';

export const dynamic = 'force-dynamic';

export const GET = rutaAdmin(async (_req, _p, admin) => ({
  usuario: admin.usuario,
  usuarios: await q('SELECT id, usuario, nombre, activo FROM usuarios_admin ORDER BY id'),
}));

/** Cambiar la contraseña propia o crear otro usuario administrador. */
export const POST = rutaAdmin(async (req, _p, admin) => {
  const d = await leerJson(
    req,
    z.discriminatedUnion('accion', [
      z.object({ accion: z.literal('cambiar_password'), actual: z.string(), nueva: z.string().min(10, 'Mínimo 10 caracteres').max(200) }),
      z.object({
        accion: z.literal('crear_usuario'),
        usuario: z.string().trim().min(3).max(40).regex(/^[a-zA-Z0-9._-]+$/, 'Solo letras, números, punto y guion'),
        nombre: z.string().max(80).optional(),
        password: z.string().min(10, 'Mínimo 10 caracteres').max(200),
      }),
      z.object({ accion: z.literal('activar'), id: z.number().int(), activo: z.boolean() }),
    ]),
  );
  if (d.accion === 'cambiar_password') {
    const u = (await q1<{ password_hash: string }>('SELECT password_hash FROM usuarios_admin WHERE id = $1', [admin.id]))!;
    if (!(await bcrypt.compare(d.actual, u.password_hash))) throw new ApiError(400, 'La contraseña actual no es correcta');
    await q('UPDATE usuarios_admin SET password_hash = $2 WHERE id = $1', [admin.id, await bcrypt.hash(d.nueva, 12)]);
    await registrarBitacora(pool, null, admin.usuario, 'usuario.password_cambiada', {});
  } else if (d.accion === 'crear_usuario') {
    await q('INSERT INTO usuarios_admin (usuario, nombre, password_hash) VALUES ($1,$2,$3)', [d.usuario, d.nombre ?? '', await bcrypt.hash(d.password, 12)]);
    await registrarBitacora(pool, null, admin.usuario, 'usuario.creado', { usuario: d.usuario });
  } else {
    if (d.id === admin.id && !d.activo) throw new ApiError(400, 'No puede desactivarse a sí mismo');
    await q('UPDATE usuarios_admin SET activo = $2 WHERE id = $1', [d.id, d.activo]);
    await registrarBitacora(pool, null, admin.usuario, d.activo ? 'usuario.activado' : 'usuario.desactivado', { id: d.id });
  }
  return { ok: true };
});
