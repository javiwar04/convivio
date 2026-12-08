'use client';
import { api } from '@/components/cliente';

export function BotonSalir() {
  return (
    <button
      className="rounded-lg border border-white/15 px-3 py-1.5 text-white/80 hover:bg-white/10 hover:text-white"
      onClick={async () => {
        await api('/api/auth/logout', { method: 'POST' }).catch(() => {});
        window.location.href = '/admin/login';
      }}
    >
      Salir
    </button>
  );
}
