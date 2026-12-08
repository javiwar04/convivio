'use client';
import { useCallback, useEffect, useState } from 'react';
import { api, formatoHora } from '@/components/cliente';
import { ESTADOS_SORTEO, Insignia, Modal, avisar } from '@/components/ui';

type P = {
  id: number;
  nombres: string;
  apellidos: string;
  codigo_colaborador: string | null;
  establecimiento_id: number | null;
  departamento_id: number | null;
  establecimiento: string | null;
  departamento: string | null;
  origen: string;
  elegible: boolean;
  anulado: boolean;
  posible_duplicado_de: number | null;
  duplicado_revisado: boolean;
  duplicado_nombre: string | null;
  duplicado_establecimiento: string | null;
  created_at: string;
  sorteo_numero: number | null;
  sorteo_estado: string | null;
  fue_ausente: boolean;
};
type Op = { id: number; nombre: string; activo: boolean };

const FILTROS = [
  ['todos', 'Todos'],
  ['elegibles', 'Elegibles'],
  ['ganadores', 'Ganadores'],
  ['ausentes', 'Ausentes'],
  ['duplicados', 'Posibles duplicados'],
  ['anulados', 'Eliminados'],
] as const;

export default function Participantes({ eventoId, version, finalizado }: { eventoId: number; version: number; finalizado: boolean }) {
  const [lista, setLista] = useState<P[] | null>(null);
  const [buscar, setBuscar] = useState('');
  const [est, setEst] = useState('');
  const [dep, setDep] = useState('');
  const [filtro, setFiltro] = useState<string>('todos');
  const [cats, setCats] = useState<{ establecimientos: Op[]; departamentos: Op[] }>({ establecimientos: [], departamentos: [] });
  const [editar, setEditar] = useState<P | 'nuevo' | null>(null);

  useEffect(() => {
    api('/api/admin/catalogos').then(setCats).catch(() => {});
  }, []);

  const cargar = useCallback(() => {
    const p = new URLSearchParams({ q: buscar, establecimiento: est, departamento: dep, filtro });
    api<{ participantes: P[] }>(`/api/admin/eventos/${eventoId}/participantes?${p}`)
      .then((d) => setLista(d.participantes))
      .catch((e) => avisar(e.message, 'error'));
  }, [eventoId, buscar, est, dep, filtro]);

  useEffect(() => {
    const t = setTimeout(cargar, 200);
    return () => clearTimeout(t);
  }, [cargar, version]);

  async function accion(p: P, accion: string, confirmar?: string) {
    if (confirmar && !window.confirm(confirmar)) return;
    try {
      await api(`/api/admin/participantes/${p.id}`, { method: 'PATCH', json: { accion } });
      avisar('Listo');
      cargar();
    } catch (e) {
      avisar((e as Error).message, 'error');
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <input className="campo lg:max-w-xs" placeholder="Buscar por nombre o código…" value={buscar} onChange={(e) => setBuscar(e.target.value)} />
        <select className="campo lg:max-w-56" value={est} onChange={(e) => setEst(e.target.value)}>
          <option value="">Todos los establecimientos</option>
          {cats.establecimientos.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
        </select>
        <select className="campo lg:max-w-52" value={dep} onChange={(e) => setDep(e.target.value)}>
          <option value="">Todos los departamentos</option>
          {cats.departamentos.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
        </select>
        {!finalizado && (
          <button className="btn-primario lg:ml-auto" onClick={() => setEditar('nuevo')}>+ Agregar participante</button>
        )}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {FILTROS.map(([k, t]) => (
          <button
            key={k}
            onClick={() => setFiltro(k)}
            className={`rounded-full px-3 py-1 text-sm font-medium ring-1 ring-inset ${filtro === k ? 'bg-esm-800 text-white ring-esm-800' : 'bg-white text-neutral-600 ring-neutral-200 hover:bg-neutral-50'}`}
          >
            {t}
          </button>
        ))}
        {lista && <span className="ml-auto self-center text-sm text-neutral-500">{lista.length} resultado{lista.length === 1 ? '' : 's'}</span>}
      </div>
      {filtro === 'duplicados' && (
        <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Estos registros tienen el mismo nombre que otro participante. Un nombre igual <b>no siempre</b> es la misma persona: revise el establecimiento y
          el departamento. Si es la misma persona, elimine el registro repetido; si no, márquelo como «No es duplicado».
        </p>
      )}

      <div className="tarjeta overflow-hidden">
        {!lista ? (
          <p className="p-8 text-center text-neutral-400">Cargando…</p>
        ) : lista.length === 0 ? (
          <p className="p-8 text-center text-neutral-400">No hay participantes con estos filtros.</p>
        ) : (
          <ul className="divide-y divide-neutral-100">
            {lista.map((p) => (
              <li key={p.id} className={`flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:gap-4 ${p.anulado ? 'opacity-60' : ''}`}>
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-esm-50 text-xs font-bold text-esm-800">
                    {(p.nombres[0] ?? '') + (p.apellidos[0] ?? '')}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-neutral-900">
                      {p.nombres} {p.apellidos}
                      {p.codigo_colaborador && <span className="ml-2 font-mono text-xs font-normal text-neutral-400">{p.codigo_colaborador}</span>}
                    </p>
                    <p className="truncate text-sm text-neutral-500">
                      {[p.establecimiento, p.departamento].filter(Boolean).join(' · ') || '—'} · {formatoHora(p.created_at)}
                      {p.origen === 'manual' && ' · manual'}
                    </p>
                    {p.posible_duplicado_de && !p.duplicado_revisado && !p.anulado && (
                      <p className="mt-0.5 text-xs font-medium text-amber-700">
                        Posible duplicado de: {p.duplicado_nombre} {p.duplicado_establecimiento ? `(${p.duplicado_establecimiento})` : ''}
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 sm:justify-end">
                  {p.sorteo_estado && <Insignia texto={`#${p.sorteo_numero} · ${ESTADOS_SORTEO[p.sorteo_estado].texto}`} clase={ESTADOS_SORTEO[p.sorteo_estado].clase} />}
                  {p.fue_ausente && !p.sorteo_estado && <Insignia {...ESTADOS_SORTEO.ausente} />}
                  {p.anulado && <Insignia texto="Eliminado" clase="bg-neutral-100 text-neutral-600 ring-neutral-200" />}
                  {!finalizado && (
                    <>
                      {!p.anulado && <button className="btn-fantasma px-2.5 py-1" onClick={() => setEditar(p)}>Editar</button>}
                      {p.posible_duplicado_de && !p.duplicado_revisado && !p.anulado && (
                        <button className="btn-fantasma px-2.5 py-1" onClick={() => accion(p, 'no_duplicado')}>No es duplicado</button>
                      )}
                      {p.fue_ausente && !p.elegible && !p.sorteo_estado && (
                        <button className="btn-fantasma px-2.5 py-1" onClick={() => accion(p, 'reintegrar', `¿Volver a incluir a ${p.nombres} ${p.apellidos} en los siguientes sorteos?`)}>
                          Reintegrar
                        </button>
                      )}
                      {!p.anulado && !p.sorteo_estado && (
                        <button className="btn-fantasma px-2.5 py-1 text-rojo" onClick={() => accion(p, 'anular', `¿Eliminar el registro de ${p.nombres} ${p.apellidos}? Quedará anotado en la bitácora.`)}>
                          Eliminar
                        </button>
                      )}
                      {p.anulado && <button className="btn-fantasma px-2.5 py-1" onClick={() => accion(p, 'restaurar')}>Restaurar</button>}
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <FormParticipante
        abierto={!!editar}
        p={editar === 'nuevo' ? null : editar}
        eventoId={eventoId}
        cats={cats}
        onCerrar={() => setEditar(null)}
        onGuardado={() => {
          setEditar(null);
          cargar();
        }}
      />
    </div>
  );
}

function FormParticipante({
  abierto,
  p,
  eventoId,
  cats,
  onCerrar,
  onGuardado,
}: {
  abierto: boolean;
  p: P | null;
  eventoId: number;
  cats: { establecimientos: Op[]; departamentos: Op[] };
  onCerrar: () => void;
  onGuardado: () => void;
}) {
  const [f, setF] = useState({ nombres: '', apellidos: '', establecimientoId: '', departamentoId: '', codigo: '' });
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => {
    if (abierto)
      setF(
        p
          ? { nombres: p.nombres, apellidos: p.apellidos, establecimientoId: String(p.establecimiento_id ?? ''), departamentoId: String(p.departamento_id ?? ''), codigo: p.codigo_colaborador ?? '' }
          : { nombres: '', apellidos: '', establecimientoId: '', departamentoId: '', codigo: '' },
      );
  }, [abierto, p]);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setOcupado(true);
    try {
      if (p) {
        await api(`/api/admin/participantes/${p.id}`, {
          method: 'PATCH',
          json: { accion: 'editar', nombres: f.nombres, apellidos: f.apellidos, establecimientoId: Number(f.establecimientoId) || null, departamentoId: Number(f.departamentoId) || null, codigo: f.codigo || null },
        });
        avisar('Participante actualizado');
      } else {
        const r = await api(`/api/admin/eventos/${eventoId}/participantes`, { method: 'POST', json: f });
        avisar(r.posibleDuplicado ? 'Registrado (hay otro participante con el mismo nombre: revíselo)' : 'Participante registrado', r.posibleDuplicado ? 'error' : 'ok');
      }
      onGuardado();
    } catch (err) {
      avisar((err as Error).message, 'error');
    } finally {
      setOcupado(false);
    }
  }

  return (
    <Modal abierto={abierto} onCerrar={onCerrar} titulo={p ? 'Editar participante' : 'Agregar participante (sin celular)'}>
      <form onSubmit={guardar} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="etiqueta">Nombres</label>
            <input className="campo" value={f.nombres} onChange={(e) => setF({ ...f, nombres: e.target.value })} required autoFocus />
          </div>
          <div>
            <label className="etiqueta">Apellidos</label>
            <input className="campo" value={f.apellidos} onChange={(e) => setF({ ...f, apellidos: e.target.value })} required />
          </div>
        </div>
        <div>
          <label className="etiqueta">Establecimiento</label>
          <select className="campo" value={f.establecimientoId} onChange={(e) => setF({ ...f, establecimientoId: e.target.value })} required>
            <option value="">Seleccione…</option>
            {cats.establecimientos.filter((c) => c.activo || String(c.id) === f.establecimientoId).map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </select>
        </div>
        <div>
          <label className="etiqueta">Departamento</label>
          <select className="campo" value={f.departamentoId} onChange={(e) => setF({ ...f, departamentoId: e.target.value })} required>
            <option value="">Seleccione…</option>
            {cats.departamentos.filter((c) => c.activo || String(c.id) === f.departamentoId).map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </select>
        </div>
        <div>
          <label className="etiqueta">Código de colaborador <span className="font-normal text-neutral-400">(opcional)</span></label>
          <input className="campo" value={f.codigo} onChange={(e) => setF({ ...f, codigo: e.target.value })} />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className="btn-fantasma" onClick={onCerrar}>Cancelar</button>
          <button className="btn-primario" disabled={ocupado}>{p ? 'Guardar cambios' : 'Registrar'}</button>
        </div>
      </form>
    </Modal>
  );
}
