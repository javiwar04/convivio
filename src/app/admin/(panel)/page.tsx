'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api } from '@/components/cliente';
import { Avisos, ESTADOS_EVENTO, Insignia, Modal, avisar } from '@/components/ui';

type Ev = {
  id: number;
  nombre: string;
  fecha: string | null;
  ubicacion: string;
  estado: string;
  es_demo: boolean;
  participantes: number;
  ganadores: number;
};

export default function Eventos() {
  const [eventos, setEventos] = useState<Ev[] | null>(null);
  const [nuevo, setNuevo] = useState(false);
  const [f, setF] = useState({ nombre: '', fecha: '', ubicacion: '' });
  const [ocupado, setOcupado] = useState(false);
  const [borrar, setBorrar] = useState<Ev | null>(null);

  const cargar = () => api<{ eventos: Ev[] }>('/api/admin/eventos').then((d) => setEventos(d.eventos)).catch((e) => avisar(e.message, 'error'));
  useEffect(() => {
    cargar();
  }, []);

  async function crear(e: React.FormEvent) {
    e.preventDefault();
    setOcupado(true);
    try {
      const r = await api('/api/admin/eventos', { method: 'POST', json: f });
      window.location.href = `/admin/eventos/${r.id}`;
    } catch (err) {
      avisar((err as Error).message, 'error');
      setOcupado(false);
    }
  }

  async function demo() {
    setOcupado(true);
    try {
      const r = await api('/api/admin/demo', { method: 'POST' });
      window.location.href = `/admin/eventos/${r.id}`;
    } catch (err) {
      avisar((err as Error).message, 'error');
      setOcupado(false);
    }
  }

  const reales = eventos?.filter((e) => !e.es_demo) ?? [];
  const demos = eventos?.filter((e) => e.es_demo) ?? [];

  return (
    <>
      <Avisos />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-esm-900">Eventos</h1>
          <p className="mt-1 text-sm text-neutral-500">Cada convivio tiene su propio QR, participantes y ganadores.</p>
        </div>
        <div className="flex gap-2">
          <button className="btn-claro" onClick={demo} disabled={ocupado}>Crear evento de demostración</button>
          <button className="btn-primario" onClick={() => setNuevo(true)}>+ Nuevo evento</button>
        </div>
      </div>

      {!eventos && <div className="mt-10 text-center text-neutral-400">Cargando…</div>}
      {eventos && reales.length === 0 && (
        <div className="tarjeta mt-6 flex flex-col items-center px-6 py-14 text-center">
          <p className="font-display text-xl font-semibold text-esm-900">Aún no hay eventos</p>
          <p className="mt-1 max-w-md text-sm text-neutral-500">Cree el primer convivio, o pruebe el sistema con un evento de demostración con datos ficticios.</p>
          <button className="btn-primario mt-5" onClick={() => setNuevo(true)}>Crear evento</button>
        </div>
      )}
      <Lista eventos={reales} onEliminar={setBorrar} />
      {demos.length > 0 && (
        <>
          <h2 className="mt-10 text-sm font-bold uppercase tracking-wider text-neutral-400">Demostraciones (datos ficticios)</h2>
          <Lista eventos={demos} onEliminar={setBorrar} />
        </>
      )}

      <ModalEliminar
        ev={borrar}
        onCerrar={() => setBorrar(null)}
        onEliminado={() => {
          setBorrar(null);
          cargar();
        }}
      />

      <Modal abierto={nuevo} onCerrar={() => setNuevo(false)} titulo="Nuevo evento">
        <form onSubmit={crear} className="space-y-4">
          <div>
            <label className="etiqueta">Nombre del evento</label>
            <input className="campo" value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} placeholder="Convivio Navideño 2026" required autoFocus />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="etiqueta">Fecha</label>
              <input type="date" className="campo" value={f.fecha} onChange={(e) => setF({ ...f, fecha: e.target.value })} />
            </div>
            <div>
              <label className="etiqueta">Ubicación</label>
              <input className="campo" value={f.ubicacion} onChange={(e) => setF({ ...f, ubicacion: e.target.value })} placeholder="Salón Itzá" />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn-fantasma" onClick={() => setNuevo(false)}>Cancelar</button>
            <button className="btn-primario" disabled={ocupado}>Crear evento</button>
          </div>
        </form>
      </Modal>
    </>
  );
}

function Lista({ eventos, onEliminar }: { eventos: Ev[]; onEliminar: (e: Ev) => void }) {
  if (!eventos.length) return null;
  return (
    <div className="mt-4 grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
      {eventos.map((e) => (
        <div key={e.id} className="tarjeta group relative flex flex-col transition hover:-translate-y-0.5 hover:shadow-lg">
          <Link href={`/admin/eventos/${e.id}`} className="flex-1 p-4 sm:p-5">
            <div className="flex items-start justify-between gap-3">
              <h3 className="font-display text-lg font-semibold leading-snug text-esm-900 group-hover:text-esm-700">{e.nombre}</h3>
              <Insignia {...ESTADOS_EVENTO[e.estado]} />
            </div>
            <p className="mt-1 text-sm text-neutral-500">
              {[e.fecha && new Date(e.fecha + 'T12:00').toLocaleDateString('es-GT', { dateStyle: 'medium' }), e.ubicacion].filter(Boolean).join(' · ') || 'Sin fecha'}
            </p>
            <div className="mt-3 flex gap-6 text-sm">
              <div><span className="font-bold tabular-nums text-neutral-900">{e.participantes}</span> <span className="text-neutral-500">participantes</span></div>
              <div><span className="font-bold tabular-nums text-neutral-900">{e.ganadores}</span> <span className="text-neutral-500">ganadores</span></div>
            </div>
          </Link>
          <div className="flex border-t border-neutral-100">
            <Link href={`/admin/eventos/${e.id}`} className="flex-1 py-2.5 text-center text-sm font-semibold text-esm-700 hover:bg-esm-50">
              Abrir
            </Link>
            <button onClick={() => onEliminar(e)} className="flex-1 border-l border-neutral-100 py-2.5 text-sm font-semibold text-rojo hover:bg-red-50">
              Eliminar
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

/** Eliminar un evento: en los reales hay que escribir el nombre para confirmar (no se puede deshacer). */
function ModalEliminar({ ev, onCerrar, onEliminado }: { ev: Ev | null; onCerrar: () => void; onEliminado: () => void }) {
  const [texto, setTexto] = useState('');
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => setTexto(''), [ev]);
  if (!ev) return null;
  const activo = ev.estado === 'inscripcion_abierta' || ev.estado === 'sorteo_activo';
  const coincide = ev.es_demo || texto.trim() === ev.nombre.trim();

  async function eliminar() {
    if (!ev) return;
    setOcupado(true);
    try {
      await api(`/api/admin/eventos/${ev.id}`, { method: 'DELETE', json: { confirmar: texto.trim() } });
      avisar('Evento eliminado');
      onEliminado();
    } catch (e) {
      avisar((e as Error).message, 'error');
    } finally {
      setOcupado(false);
    }
  }

  return (
    <Modal abierto onCerrar={onCerrar} titulo="Eliminar evento">
      <p className="text-sm text-neutral-600">
        Se borrará <b>{ev.nombre}</b> con sus {ev.participantes} participantes, {ev.ganadores} ganadores, actividades y votos.{' '}
        <b className="text-rojo">No se puede deshacer.</b> Si necesita los datos, descargue antes el reporte en Excel.
      </p>
      {activo ? (
        <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Este evento tiene {ev.estado === 'sorteo_activo' ? 'el sorteo activo' : 'las inscripciones abiertas'}. Ciérrelo o finalícelo antes de eliminarlo.
        </p>
      ) : (
        !ev.es_demo && (
          <div className="mt-4">
            <label className="etiqueta">Para confirmar, escriba el nombre del evento</label>
            <input className="campo" value={texto} onChange={(e) => setTexto(e.target.value)} placeholder={ev.nombre} autoFocus />
          </div>
        )
      )}
      <div className="mt-5 flex justify-end gap-2">
        <button className="btn-fantasma" onClick={onCerrar}>
          Cancelar
        </button>
        <button className="btn bg-rojo text-white hover:brightness-110" disabled={activo || !coincide || ocupado} onClick={eliminar}>
          {ocupado ? 'Eliminando…' : 'Eliminar para siempre'}
        </button>
      </div>
    </Modal>
  );
}
