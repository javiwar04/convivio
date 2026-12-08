'use client';
import { useEffect, useState } from 'react';

export const ESTADOS_EVENTO: Record<string, { texto: string; clase: string }> = {
  configurado: { texto: 'Configurado', clase: 'bg-neutral-100 text-neutral-700 ring-neutral-200' },
  inscripcion_abierta: { texto: 'Inscripción abierta', clase: 'bg-emerald-50 text-emerald-800 ring-emerald-200' },
  inscripcion_cerrada: { texto: 'Inscripción cerrada', clase: 'bg-amber-50 text-amber-800 ring-amber-200' },
  sorteo_activo: { texto: 'Sorteo activo', clase: 'bg-oro/15 text-oro-oscuro ring-oro/40' },
  finalizado: { texto: 'Finalizado', clase: 'bg-neutral-800 text-white ring-neutral-800' },
};

export const ESTADOS_SORTEO: Record<string, { texto: string; clase: string }> = {
  seleccionado: { texto: 'Por confirmar', clase: 'bg-oro/15 text-oro-oscuro ring-oro/40' },
  pendiente: { texto: 'Pendiente de entrega', clase: 'bg-amber-50 text-amber-800 ring-amber-200' },
  entregado: { texto: 'Regalo entregado', clase: 'bg-emerald-50 text-emerald-800 ring-emerald-200' },
  ausente: { texto: 'No estaba presente', clase: 'bg-red-50 text-rojo ring-red-200' },
};

export function Insignia({ texto, clase }: { texto: string; clase: string }) {
  return <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${clase}`}>{texto}</span>;
}

export function Indicador({ valor, etiqueta, nota, tono = 'neutro' }: { valor: number | string; etiqueta: string; nota?: string; tono?: 'neutro' | 'oro' | 'verde' | 'ambar' | 'rojo' }) {
  const color = { neutro: 'text-neutral-900', oro: 'text-oro-oscuro', verde: 'text-esm-700', ambar: 'text-amber-700', rojo: 'text-rojo' }[tono];
  return (
    <div className="tarjeta px-4 py-3.5">
      <div className="text-[13px] font-medium text-neutral-500">{etiqueta}</div>
      <div className={`mt-1 text-3xl font-bold tabular-nums ${color}`}>{valor}</div>
      {nota && <div className="mt-0.5 text-xs text-neutral-400">{nota}</div>}
    </div>
  );
}

export function Modal({ abierto, onCerrar, titulo, children, ancho = 'max-w-lg' }: { abierto: boolean; onCerrar: () => void; titulo: string; children: React.ReactNode; ancho?: string }) {
  useEffect(() => {
    if (!abierto) return;
    const f = (e: KeyboardEvent) => e.key === 'Escape' && onCerrar();
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, [abierto, onCerrar]);
  if (!abierto) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={onCerrar}>
      <div role="dialog" aria-modal className={`anim-entrar max-h-[92dvh] w-full ${ancho} overflow-y-auto rounded-t-3xl bg-white p-6 shadow-2xl sm:rounded-3xl`} onMouseDown={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-start justify-between gap-4">
          <h2 className="text-lg font-bold text-neutral-900">{titulo}</h2>
          <button onClick={onCerrar} className="-mr-2 -mt-1 rounded-lg p-2 text-neutral-400 hover:bg-neutral-100" aria-label="Cerrar">✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

type Toast = { id: number; texto: string; tipo: 'ok' | 'error' };
let empujar: ((t: Omit<Toast, 'id'>) => void) | null = null;
export function avisar(texto: string, tipo: 'ok' | 'error' = 'ok') {
  empujar?.({ texto, tipo });
}
export function Avisos() {
  const [lista, setLista] = useState<Toast[]>([]);
  useEffect(() => {
    empujar = (t) => {
      const id = Date.now() + Math.random();
      setLista((l) => [...l, { ...t, id }]);
      setTimeout(() => setLista((l) => l.filter((x) => x.id !== id)), t.tipo === 'error' ? 6000 : 3000);
    };
    return () => {
      empujar = null;
    };
  }, []);
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex flex-col items-center gap-2 px-4">
      {lista.map((t) => (
        <div key={t.id} className={`anim-entrar pointer-events-auto max-w-md rounded-xl px-4 py-3 text-sm font-semibold shadow-lg ${t.tipo === 'ok' ? 'bg-esm-900 text-white' : 'bg-rojo text-white'}`}>
          {t.texto}
        </div>
      ))}
    </div>
  );
}

export function Barras({ datos, color = '#0F6B52' }: { datos: { nombre: string; total: number }[]; color?: string }) {
  const max = Math.max(1, ...datos.map((d) => d.total));
  if (!datos.length) return <p className="py-6 text-center text-sm text-neutral-400">Sin registros todavía</p>;
  return (
    <ul className="space-y-2.5">
      {datos.map((d) => (
        <li key={d.nombre}>
          <div className="mb-1 flex justify-between gap-3 text-sm">
            <span className="truncate text-neutral-700">{d.nombre}</span>
            <span className="font-semibold tabular-nums text-neutral-900">{d.total}</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-neutral-100">
            <div className="h-full rounded-full transition-[width] duration-700" style={{ width: `${(d.total / max) * 100}%`, background: color }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function Conexion({ estado }: { estado: 'conectando' | 'en-linea' | 'reconectando' }) {
  const m = {
    conectando: ['bg-neutral-300', 'Conectando'],
    'en-linea': ['bg-emerald-500', 'En vivo'],
    reconectando: ['bg-amber-500 animate-pulse', 'Reconectando…'],
  }[estado];
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-500">
      <span className={`h-2 w-2 rounded-full ${m[0]}`} /> {m[1]}
    </span>
  );
}
