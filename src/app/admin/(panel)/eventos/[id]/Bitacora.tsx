'use client';
import { useEffect, useState } from 'react';
import { api, formatoHora } from '@/components/cliente';

type B = { id: number; created_at: string; usuario: string; accion: string; detalle: Record<string, unknown> };

const ACCIONES: Record<string, string> = {
  'evento.creado': 'Evento creado',
  'evento.estado': 'Cambio de estado',
  'evento.configuracion': 'Configuración modificada',
  'sorteo.realizado': 'Sorteo realizado',
  'sorteo.entregado': 'Regalo entregado',
  'sorteo.pendiente': 'Marcado pendiente de entrega',
  'sorteo.ausente': 'Ganador ausente (anulado)',
  'participante.agregado': 'Participante agregado manualmente',
  'participante.editado': 'Participante editado',
  'participante.anulado': 'Registro eliminado',
  'participante.restaurado': 'Registro restaurado',
  'participante.duplicado_descartado': 'Marcado como no duplicado',
  'participante.reintegrado': 'Ausente reintegrado al sorteo',
  'pantalla.espera': 'Pantalla en espera',
  'reporte.excel': 'Reporte Excel descargado',
  'demo.participantes': 'Participantes ficticios creados',
};

export default function Bitacora({ eventoId, version }: { eventoId: number; version: number }) {
  const [lista, setLista] = useState<B[] | null>(null);
  useEffect(() => {
    api<{ bitacora: B[] }>(`/api/admin/eventos/${eventoId}/bitacora`).then((d) => setLista(d.bitacora)).catch(() => {});
  }, [eventoId, version]);
  return (
    <div className="tarjeta overflow-hidden">
      <p className="border-b border-neutral-100 px-4 py-3 text-sm text-neutral-500">
        Registro permanente de todas las acciones administrativas. No se puede modificar desde la aplicación.
      </p>
      {!lista ? (
        <p className="p-8 text-center text-neutral-400">Cargando…</p>
      ) : (
        <ul className="divide-y divide-neutral-100 text-sm">
          {lista.map((b) => (
            <li key={b.id} className="flex flex-col gap-1 px-4 py-2.5 sm:flex-row sm:gap-4">
              <span className="w-36 shrink-0 tabular-nums text-neutral-400">{formatoHora(b.created_at, true)}</span>
              <span className="w-24 shrink-0 font-medium text-neutral-600">{b.usuario}</span>
              <span className="font-semibold text-neutral-800">{ACCIONES[b.accion] ?? b.accion}</span>
              <span className="min-w-0 truncate text-neutral-500">{resumen(b)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function resumen(b: B) {
  const d = b.detalle ?? {};
  if (b.accion === 'evento.estado') return `${d.de} → ${d.a}`;
  if (b.accion === 'sorteo.realizado') return `#${d.numero} · entre ${d.totalElegibles} elegibles`;
  if (b.accion.startsWith('sorteo.')) return `#${d.numero}${d.motivo ? ` · ${d.motivo}` : ''}`;
  if (d.nombre) return String(d.nombre);
  return '';
}
