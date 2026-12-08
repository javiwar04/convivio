'use client';
import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { api } from '@/components/cliente';
import { FondoFestivo, Marca } from '@/components/Decoracion';

function Formulario() {
  const params = useSearchParams();
  const [usuario, setUsuario] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);

  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setCargando(true);
    try {
      await api('/api/auth/login', { method: 'POST', json: { usuario, password } });
      const volver = params.get('volver');
      window.location.href = volver && volver.startsWith('/admin') ? volver : '/admin';
    } catch (err) {
      setError((err as Error).message);
      setCargando(false);
    }
  }

  return (
    <form onSubmit={entrar} className="anim-entrar w-full max-w-sm space-y-4 rounded-3xl bg-white p-8 shadow-2xl">
      <div className="text-center">
        <h1 className="font-display text-2xl font-bold text-esm-900">Panel de administración</h1>
        <p className="mt-1 text-sm text-neutral-500">Rifas digitales del convivio</p>
      </div>
      <div>
        <label className="etiqueta" htmlFor="u">Usuario</label>
        <input id="u" className="campo" autoComplete="username" value={usuario} onChange={(e) => setUsuario(e.target.value)} required autoFocus />
      </div>
      <div>
        <label className="etiqueta" htmlFor="p">Contraseña</label>
        <input id="p" type="password" className="campo" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
      </div>
      {error && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-rojo">{error}</p>}
      <button className="btn-primario w-full py-3" disabled={cargando}>
        {cargando ? 'Entrando…' : 'Entrar'}
      </button>
    </form>
  );
}

export default function Login() {
  return (
    <main className="relative flex min-h-dvh flex-col items-center justify-center gap-8 overflow-hidden px-5">
      <FondoFestivo particulas={20} />
      <div className="relative">
        <Marca tamaño="lg" />
      </div>
      <div className="relative flex w-full justify-center">
        <Suspense>
          <Formulario />
        </Suspense>
      </div>
    </main>
  );
}
