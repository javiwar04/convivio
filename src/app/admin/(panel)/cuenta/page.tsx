'use client';
import { useEffect, useState } from 'react';
import { api } from '@/components/cliente';
import { Avisos, avisar } from '@/components/ui';

type U = { id: number; usuario: string; nombre: string; activo: boolean };

export default function Cuenta() {
  const [yo, setYo] = useState<{ usuario: string; usuarios: U[] } | null>(null);
  const [pw, setPw] = useState({ actual: '', nueva: '' });
  const [nu, setNu] = useState({ usuario: '', nombre: '', password: '' });
  const cargar = () => api('/api/admin/yo').then(setYo).catch(() => {});
  useEffect(() => {
    cargar();
  }, []);

  async function enviar(json: Record<string, unknown>, ok: string, limpiar: () => void) {
    try {
      await api('/api/admin/yo', { method: 'POST', json });
      avisar(ok);
      limpiar();
      cargar();
    } catch (e) {
      avisar((e as Error).message, 'error');
    }
  }

  return (
    <>
      <Avisos />
      <h1 className="font-display text-3xl font-bold text-esm-900">Cuenta y respaldos</h1>
      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <form
          className="tarjeta space-y-4 p-5"
          onSubmit={(e) => {
            e.preventDefault();
            enviar({ accion: 'cambiar_password', ...pw }, 'Contraseña actualizada', () => setPw({ actual: '', nueva: '' }));
          }}
        >
          <h2 className="font-bold text-neutral-800">Cambiar mi contraseña</h2>
          <p className="text-sm text-neutral-500">Usuario: <b>{yo?.usuario}</b></p>
          <input className="campo" type="password" placeholder="Contraseña actual" autoComplete="current-password" value={pw.actual} onChange={(e) => setPw({ ...pw, actual: e.target.value })} required />
          <input className="campo" type="password" placeholder="Nueva contraseña (mín. 10 caracteres)" autoComplete="new-password" minLength={10} value={pw.nueva} onChange={(e) => setPw({ ...pw, nueva: e.target.value })} required />
          <button className="btn-primario w-full">Cambiar contraseña</button>
        </form>

        <section className="tarjeta space-y-4 p-5">
          <h2 className="font-bold text-neutral-800">Administradores</h2>
          <ul className="divide-y divide-neutral-100 text-sm">
            {yo?.usuarios.map((u) => (
              <li key={u.id} className="flex items-center justify-between py-2">
                <span className={u.activo ? '' : 'text-neutral-400 line-through'}>{u.usuario} {u.nombre && <span className="text-neutral-400">· {u.nombre}</span>}</span>
                {u.usuario !== yo.usuario && (
                  <button className="btn-fantasma px-2 py-1 text-xs" onClick={() => enviar({ accion: 'activar', id: u.id, activo: !u.activo }, 'Actualizado', () => {})}>
                    {u.activo ? 'Desactivar' : 'Activar'}
                  </button>
                )}
              </li>
            ))}
          </ul>
          <form
            className="space-y-2 border-t border-neutral-100 pt-4"
            onSubmit={(e) => {
              e.preventDefault();
              enviar({ accion: 'crear_usuario', ...nu }, 'Usuario creado', () => setNu({ usuario: '', nombre: '', password: '' }));
            }}
          >
            <p className="text-sm font-semibold text-neutral-700">Agregar administrador</p>
            <input className="campo" placeholder="Usuario" value={nu.usuario} onChange={(e) => setNu({ ...nu, usuario: e.target.value })} required />
            <input className="campo" placeholder="Nombre (opcional)" value={nu.nombre} onChange={(e) => setNu({ ...nu, nombre: e.target.value })} />
            <input className="campo" type="password" placeholder="Contraseña (mín. 10)" autoComplete="new-password" minLength={10} value={nu.password} onChange={(e) => setNu({ ...nu, password: e.target.value })} required />
            <button className="btn-claro w-full">Crear usuario</button>
          </form>
        </section>

        <section className="tarjeta space-y-3 p-5">
          <h2 className="font-bold text-neutral-800">Copia de seguridad</h2>
          <p className="text-sm text-neutral-500">
            Descarga todos los eventos, participantes, ganadores, catálogos y bitácora en un archivo JSON. Guárdelo después de cada convivio.
          </p>
          <a className="btn-primario w-full" href="/api/admin/respaldo">Descargar respaldo completo</a>
          <p className="text-xs text-neutral-400">Para respaldos automáticos de la base de datos, active los respaldos de su proveedor de PostgreSQL (ver instrucciones de despliegue).</p>
        </section>
      </div>
    </>
  );
}
