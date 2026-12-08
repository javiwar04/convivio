'use client';
import { useEffect, useState } from 'react';
import { api } from '@/components/cliente';
import { Avisos, avisar } from '@/components/ui';

type Op = { id: number; nombre: string; activo: boolean; orden: number };
type Cat = 'establecimientos' | 'departamentos';

export default function Catalogos() {
  const [d, setD] = useState<Record<Cat, Op[]> | null>(null);
  const cargar = () => api('/api/admin/catalogos').then(setD).catch((e) => avisar(e.message, 'error'));
  useEffect(() => {
    cargar();
  }, []);
  return (
    <>
      <Avisos />
      <h1 className="font-display text-3xl font-bold text-esm-900">Catálogos</h1>
      <p className="mt-1 text-sm text-neutral-500">Opciones de las listas desplegables del registro. Desactive una opción para ocultarla sin perder el historial.</p>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        {d && (['establecimientos', 'departamentos'] as Cat[]).map((c) => <Lista key={c} cat={c} items={d[c]} recargar={cargar} />)}
      </div>
    </>
  );
}

function Lista({ cat, items, recargar }: { cat: Cat; items: Op[]; recargar: () => void }) {
  const [nuevo, setNuevo] = useState('');
  const [editando, setEditando] = useState<number | null>(null);
  const [texto, setTexto] = useState('');

  async function llamar(metodo: 'POST' | 'PATCH', json: Record<string, unknown>) {
    try {
      await api('/api/admin/catalogos', { method: metodo, json: { catalogo: cat, ...json } });
      recargar();
      return true;
    } catch (e) {
      avisar((e as Error).message, 'error');
      return false;
    }
  }

  return (
    <section className="tarjeta overflow-hidden">
      <h2 className="border-b border-neutral-100 px-5 py-3 font-bold capitalize text-neutral-800">{cat}</h2>
      <ul className="divide-y divide-neutral-100">
        {items.map((i, idx) => (
          <li key={i.id} className="flex items-center gap-2 px-5 py-2.5">
            {editando === i.id ? (
              <form
                className="flex flex-1 gap-2"
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (await llamar('PATCH', { id: i.id, nombre: texto })) setEditando(null);
                }}
              >
                <input className="campo py-1.5" value={texto} onChange={(e) => setTexto(e.target.value)} autoFocus />
                <button className="btn-primario py-1.5">Guardar</button>
                <button type="button" className="btn-fantasma py-1.5" onClick={() => setEditando(null)}>✕</button>
              </form>
            ) : (
              <>
                <span className={`flex-1 ${i.activo ? 'text-neutral-900' : 'text-neutral-400 line-through'}`}>{i.nombre}</span>
                <button className="btn-fantasma px-2 py-1" disabled={idx === 0} onClick={() => llamar('PATCH', { id: i.id, orden: items[idx - 1].orden - 1 })} aria-label="Subir">↑</button>
                <button className="btn-fantasma px-2.5 py-1" onClick={() => { setEditando(i.id); setTexto(i.nombre); }}>Editar</button>
                <button className={`btn-fantasma px-2.5 py-1 ${i.activo ? 'text-rojo' : 'text-esm-700'}`} onClick={() => llamar('PATCH', { id: i.id, activo: !i.activo })}>
                  {i.activo ? 'Desactivar' : 'Activar'}
                </button>
              </>
            )}
          </li>
        ))}
      </ul>
      <form
        className="flex gap-2 border-t border-neutral-100 bg-neutral-50 px-5 py-3"
        onSubmit={async (e) => {
          e.preventDefault();
          if (await llamar('POST', { nombre: nuevo })) setNuevo('');
        }}
      >
        <input className="campo py-2" placeholder="Agregar…" value={nuevo} onChange={(e) => setNuevo(e.target.value)} required minLength={2} />
        <button className="btn-primario">Agregar</button>
      </form>
    </section>
  );
}
