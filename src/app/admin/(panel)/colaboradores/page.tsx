'use client';
import { useEffect, useState } from 'react';
import { api } from '@/components/cliente';
import { Avisos, avisar } from '@/components/ui';

type C = { id: number; codigo: string; nombres: string; apellidos: string; activo: boolean; establecimiento: string | null; departamento: string | null };
type Resultado = {
  nuevos: number;
  actualizados: number;
  desactivados: number;
  errores: string[];
  totalErrores: number;
  establecimientosNoReconocidos: string[];
  departamentosNoReconocidos: string[];
};

export default function Colaboradores() {
  const [lista, setLista] = useState<C[] | null>(null);
  const [total, setTotal] = useState(0);
  const [buscar, setBuscar] = useState('');
  const [archivo, setArchivo] = useState<File | null>(null);
  const [reemplazar, setReemplazar] = useState(false);
  const [subiendo, setSubiendo] = useState(false);
  const [res, setRes] = useState<Resultado | null>(null);

  const cargar = () =>
    api<{ colaboradores: C[]; total: number }>(`/api/admin/colaboradores?q=${encodeURIComponent(buscar)}`)
      .then((d) => {
        setLista(d.colaboradores);
        setTotal(d.total);
      })
      .catch((e) => avisar(e.message, 'error'));
  useEffect(() => {
    const t = setTimeout(cargar, 200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buscar]);

  async function importar(e: React.FormEvent) {
    e.preventDefault();
    if (!archivo) return;
    setSubiendo(true);
    setRes(null);
    try {
      const fd = new FormData();
      fd.append('archivo', archivo);
      fd.append('modo', reemplazar ? 'reemplazar' : 'agregar');
      const r = await fetch('/api/admin/colaboradores', { method: 'POST', body: fd });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      setRes(d);
      avisar('Importación completada');
      cargar();
    } catch (err) {
      avisar((err as Error).message, 'error');
    } finally {
      setSubiendo(false);
    }
  }

  return (
    <>
      <Avisos />
      <h1 className="font-display text-3xl font-bold text-esm-900">Colaboradores</h1>
      <p className="mt-1 text-sm text-neutral-500">
        Listado para el <b>registro validado</b>: cada persona se registra con su código y el sistema completa sus datos. {total} colaboradores activos.
      </p>

      <div className="mt-6 grid gap-6 lg:grid-cols-[380px_1fr]">
        <form onSubmit={importar} className="tarjeta h-fit space-y-4 p-5">
          <h2 className="font-bold text-neutral-800">Importar desde Excel</h2>
          <p className="text-sm text-neutral-500">
            Columnas: <b>Código</b>, <b>Nombres</b>, <b>Apellidos</b> (o «Nombre completo»), <b>Establecimiento</b>, <b>Departamento</b>. Si un código ya existe, se
            actualizan sus datos.
          </p>
          <a className="btn-claro w-full" href="/api/admin/colaboradores/plantilla">Descargar plantilla</a>
          <label className="block cursor-pointer rounded-xl border-2 border-dashed border-neutral-300 p-5 text-center text-sm hover:border-esm-600">
            {archivo ? <b>{archivo.name}</b> : 'Seleccionar archivo .xlsx'}
            <input type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="sr-only" onChange={(e) => setArchivo(e.target.files?.[0] ?? null)} />
          </label>
          <label className="flex items-start gap-3 text-sm">
            <input type="checkbox" className="mt-0.5 h-4 w-4 accent-esm-700" checked={reemplazar} onChange={(e) => setReemplazar(e.target.checked)} />
            <span>Reemplazar listado: desactivar a quienes no estén en este archivo</span>
          </label>
          <button className="btn-primario w-full" disabled={!archivo || subiendo}>{subiendo ? 'Importando…' : 'Importar'}</button>
          {res && (
            <div className="space-y-2 rounded-xl bg-esm-50 p-3 text-sm text-esm-900">
              <p>
                <b>{res.nuevos}</b> nuevos · <b>{res.actualizados}</b> actualizados{res.desactivados ? <> · <b>{res.desactivados}</b> desactivados</> : null}
              </p>
              {res.totalErrores > 0 && (
                <div className="text-rojo">
                  <p className="font-semibold">{res.totalErrores} filas con problemas:</p>
                  <ul className="list-inside list-disc text-xs">{res.errores.map((e) => <li key={e}>{e}</li>)}</ul>
                </div>
              )}
              {(res.establecimientosNoReconocidos.length > 0 || res.departamentosNoReconocidos.length > 0) && (
                <p className="text-xs text-amber-800">
                  No reconocidos (se pedirán al registrarse):{' '}
                  {[...res.establecimientosNoReconocidos, ...res.departamentosNoReconocidos].join(', ')}. Puede agregarlos en «Catálogos» e importar de nuevo.
                </p>
              )}
            </div>
          )}
        </form>

        <section className="tarjeta overflow-hidden">
          <div className="border-b border-neutral-100 p-3">
            <input className="campo" placeholder="Buscar por nombre o código…" value={buscar} onChange={(e) => setBuscar(e.target.value)} />
          </div>
          {!lista ? (
            <p className="p-8 text-center text-neutral-400">Cargando…</p>
          ) : lista.length === 0 ? (
            <p className="p-8 text-center text-neutral-400">No hay colaboradores importados.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-neutral-50 text-left text-xs uppercase tracking-wider text-neutral-500">
                  <tr>
                    <th className="px-4 py-2">Código</th>
                    <th className="px-4 py-2">Nombre</th>
                    <th className="px-4 py-2">Establecimiento</th>
                    <th className="px-4 py-2">Departamento</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {lista.map((c) => (
                    <tr key={c.id} className={c.activo ? '' : 'text-neutral-400'}>
                      <td className="px-4 py-2 font-mono">{c.codigo}</td>
                      <td className="px-4 py-2 font-medium">{c.nombres} {c.apellidos}{!c.activo && ' (inactivo)'}</td>
                      <td className="px-4 py-2">{c.establecimiento ?? '—'}</td>
                      <td className="px-4 py-2">{c.departamento ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </>
  );
}
