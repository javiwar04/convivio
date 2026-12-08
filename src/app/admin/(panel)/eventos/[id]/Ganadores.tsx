'use client';
import { useCallback, useEffect, useState } from 'react';
import { api, formatoHora } from '@/components/cliente';
import { ESTADOS_SORTEO, Insignia, avisar } from '@/components/ui';

type G = {
  id: number;
  numero: number;
  estado: string;
  created_at: string;
  entregado_at: string | null;
  total_elegibles: number;
  indice: number;
  huella: string;
  realizado_por: string;
  nombres: string;
  apellidos: string;
  codigo_colaborador: string | null;
  establecimiento: string | null;
  departamento: string | null;
};

export default function Ganadores({ eventoId, version, finalizado }: { eventoId: number; version: number; finalizado: boolean }) {
  const [lista, setLista] = useState<G[] | null>(null);
  const [filtro, setFiltro] = useState<'todos' | 'pendiente' | 'entregado' | 'ausente'>('todos');
  const [detalle, setDetalle] = useState<number | null>(null);

  const cargar = useCallback(() => {
    api<{ ganadores: G[] }>(`/api/admin/eventos/${eventoId}/ganadores`).then((d) => setLista(d.ganadores)).catch((e) => avisar(e.message, 'error'));
  }, [eventoId]);
  useEffect(cargar, [cargar, version]);

  async function resolver(g: G, accion: string, confirmar?: string) {
    if (confirmar && !window.confirm(confirmar)) return;
    let motivo: string | undefined;
    if (g.estado === 'entregado') {
      motivo = window.prompt('Motivo de la corrección (queda en la bitácora):') ?? undefined;
      if (!motivo) return;
    }
    try {
      await api(`/api/admin/sorteos/${g.id}`, { method: 'POST', json: { accion, motivo } });
      avisar('Actualizado');
      cargar();
    } catch (e) {
      avisar((e as Error).message, 'error');
    }
  }

  const visibles = lista?.filter((g) => filtro === 'todos' || g.estado === filtro || (filtro === 'pendiente' && g.estado === 'seleccionado')) ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5">
        {(
          [
            ['todos', 'Todos'],
            ['pendiente', 'Pendientes de recoger'],
            ['entregado', 'Entregados'],
            ['ausente', 'Ausentes'],
          ] as const
        ).map(([k, t]) => (
          <button
            key={k}
            onClick={() => setFiltro(k)}
            className={`rounded-full px-3 py-1 text-sm font-medium ring-1 ring-inset ${filtro === k ? 'bg-esm-800 text-white ring-esm-800' : 'bg-white text-neutral-600 ring-neutral-200 hover:bg-neutral-50'}`}
          >
            {t}
          </button>
        ))}
      </div>
      <div className="tarjeta overflow-hidden">
        {!lista ? (
          <p className="p-8 text-center text-neutral-400">Cargando…</p>
        ) : visibles.length === 0 ? (
          <p className="p-8 text-center text-neutral-400">Todavía no hay ganadores{filtro !== 'todos' ? ' en esta categoría' : ''}.</p>
        ) : (
          <ul className="divide-y divide-neutral-100">
            {visibles.map((g) => (
              <li key={g.id} className="px-4 py-3">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-b from-oro-claro to-oro text-sm font-extrabold text-esm-950">
                    {g.numero}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className={`font-semibold ${g.estado === 'ausente' ? 'text-neutral-400 line-through' : 'text-neutral-900'}`}>
                      {g.nombres} {g.apellidos}
                    </p>
                    <p className="text-sm text-neutral-500">
                      {[g.establecimiento, g.departamento].filter(Boolean).join(' · ')} · sorteado {formatoHora(g.created_at, true)}
                      {g.entregado_at && ` · entregado ${formatoHora(g.entregado_at)}`}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Insignia {...ESTADOS_SORTEO[g.estado]} />
                    {!finalizado && (g.estado === 'pendiente' || g.estado === 'seleccionado') && (
                      <button className="btn-primario px-3 py-1.5" onClick={() => resolver(g, 'entregado')}>Entregado</button>
                    )}
                    {!finalizado && g.estado === 'seleccionado' && (
                      <button className="btn-claro px-3 py-1.5" onClick={() => resolver(g, 'pendiente')}>Pendiente</button>
                    )}
                    {!finalizado && (g.estado === 'pendiente' || g.estado === 'seleccionado') && (
                      <button className="btn-fantasma px-3 py-1.5 text-rojo" onClick={() => resolver(g, 'ausente', `¿Marcar a ${g.nombres} ${g.apellidos} como ausente? Se anulará como ganador.`)}>
                        No se presentó
                      </button>
                    )}
                    {!finalizado && g.estado === 'entregado' && (
                      <button className="btn-fantasma px-3 py-1.5" onClick={() => resolver(g, 'pendiente')}>Corregir</button>
                    )}
                    <button className="btn-fantasma px-2 py-1.5 text-xs" onClick={() => setDetalle(detalle === g.id ? null : g.id)}>Auditoría</button>
                  </div>
                </div>
                {detalle === g.id && (
                  <div className="mt-3 rounded-xl bg-neutral-50 p-3 font-mono text-xs leading-relaxed text-neutral-600">
                    Elegido por el servidor con crypto.randomInt: posición {g.indice + 1} de {g.total_elegibles} participantes elegibles (ordenados por ID).
                    <br />
                    Huella SHA-256 de la lista de elegibles: <span className="break-all">{g.huella}</span>
                    <br />
                    Ejecutado por: {g.realizado_por}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
