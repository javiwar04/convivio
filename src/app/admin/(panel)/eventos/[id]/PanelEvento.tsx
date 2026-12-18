'use client';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, formatoHora, idAleatorio, useTiempoReal } from '@/components/cliente';
import { Avisos, Barras, Conexion, ESTADOS_EVENTO, ESTADOS_SORTEO, Indicador, Insignia, Modal, avisar } from '@/components/ui';
import Actividades from './Actividades';
import Bitacora from './Bitacora';
import Configuracion from './Configuracion';
import Ganadores from './Ganadores';
import Participantes from './Participantes';
import type { DatosEvento, Ganador } from './tipos';
import { duracionSorteoMs } from '@/lib/tema';

const PESTANAS = [
  ['sorteo', 'Sorteo'],
  ['actividades', 'Actividades'],
  ['resumen', 'Resumen'],
  ['participantes', 'Participantes'],
  ['ganadores', 'Ganadores'],
  ['configuracion', 'Configuración'],
  ['bitacora', 'Bitácora'],
] as const;
type Pestana = (typeof PESTANAS)[number][0];

export default function PanelEvento({ id }: { id: number }) {
  const [d, setD] = useState<DatosEvento | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Pestana>('sorteo');
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const leer = () => {
      const h = window.location.hash.slice(1) as Pestana;
      if (PESTANAS.some(([k]) => k === h)) setTab(h);
    };
    leer();
    window.addEventListener('hashchange', leer);
    return () => window.removeEventListener('hashchange', leer);
  }, []);
  const cambiarTab = (t: Pestana) => {
    setTab(t);
    history.replaceState(null, '', `#${t}`);
  };

  const cargar = useCallback(async () => {
    try {
      setD(await api<DatosEvento>(`/api/admin/eventos/${id}`));
      setVersion((v) => v + 1);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [id]);

  const conexion = useTiempoReal(`/api/admin/eventos/${id}/stream`, cargar);

  async function estado(nuevo: string, confirmar?: string) {
    if (confirmar && !window.confirm(confirmar)) return;
    try {
      await api(`/api/admin/eventos/${id}/estado`, { method: 'POST', json: { estado: nuevo } });
      avisar(`Estado: ${ESTADOS_EVENTO[nuevo].texto}`);
      cargar();
    } catch (e) {
      avisar((e as Error).message, 'error');
    }
  }

  if (error && !d) return <div className="tarjeta p-10 text-center text-neutral-500">{error}</div>;
  if (!d) return <div className="p-10 text-center text-neutral-400">Cargando…</div>;
  const ev = d.evento;
  const fin = ev.estado === 'finalizado';

  return (
    <>
      <Avisos />
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <Link href="/admin" className="text-sm text-neutral-500 hover:text-esm-700">← Eventos</Link>
          <h1 className="font-display mt-1 text-[26px] font-bold leading-tight text-esm-900 sm:text-3xl">{ev.nombre}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1.5">
            <Insignia {...ESTADOS_EVENTO[ev.estado]} />
            {ev.es_demo && <Insignia texto="Demostración" clase="bg-violet-50 text-violet-700 ring-violet-200" />}
            <Conexion estado={conexion} />
          </div>
          <p className="mt-1.5 text-sm text-neutral-500">
            {[ev.fecha && new Date(ev.fecha + 'T12:00').toLocaleDateString('es-GT', { dateStyle: 'long' }), ev.ubicacion].filter(Boolean).join(' · ')}
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          {ev.estado === 'configurado' && <button className="btn-primario" onClick={() => estado('inscripcion_abierta')}>Abrir inscripciones</button>}
          {ev.estado === 'inscripcion_abierta' && <button className="btn-claro" onClick={() => estado('inscripcion_cerrada')}>Cerrar inscripciones</button>}
          {ev.estado === 'inscripcion_cerrada' && <button className="btn-claro" onClick={() => estado('inscripcion_abierta')}>Reabrir inscripciones</button>}
          {(ev.estado === 'inscripcion_abierta' || ev.estado === 'inscripcion_cerrada') && (
            <button
              className="btn-oro"
              onClick={() => estado('sorteo_activo', ev.estado === 'inscripcion_abierta' ? 'Se cerrarán las inscripciones y comenzará el sorteo. ¿Continuar?' : undefined)}
            >
              Iniciar sorteo
            </button>
          )}
          {ev.estado === 'sorteo_activo' && <button className="btn-claro" onClick={() => estado('inscripcion_cerrada')}>Pausar sorteo</button>}
          <a className="btn-claro" href={d.urls.pantalla} target="_blank" rel="noopener">Abrir pantalla ↗</a>
          {!fin && (
            <button className="btn-peligro" onClick={() => estado('finalizado', 'Al finalizar, el evento queda cerrado y solo se podrá consultar. ¿Finalizar el evento?')}>
              Finalizar
            </button>
          )}
        </div>
      </div>

      {d.urls.esLocal && (
        <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Está usando la aplicación en <b>localhost</b>: el código QR apuntará a esta computadora y los teléfonos no podrán abrirlo. Use la dirección
          pública (HTTPS) o configure <code>PUBLIC_URL</code>.
        </div>
      )}

      {/* Pestañas: en el celular se deslizan de lado y quedan fijas arriba al bajar */}
      <div className="sticky top-14 z-20 -mx-4 mt-5 border-b border-neutral-200 bg-crema/95 px-4 backdrop-blur sm:mx-0 sm:px-0">
        <div className="no-scrollbar flex gap-1 overflow-x-auto py-2">
          {PESTANAS.map(([k, t]) => (
            <button
              key={k}
              onClick={() => {
                cambiarTab(k);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-sm font-semibold transition ${
                tab === k ? 'bg-esm-800 text-white shadow-sm' : 'text-neutral-600 hover:bg-neutral-200/60'
              }`}
            >
              {t}
              {k === 'participantes' && d.resumen.duplicados > 0 && (
                <span className="ml-1.5 rounded-full bg-amber-100 px-1.5 text-[11px] font-bold text-amber-800">{d.resumen.duplicados}</span>
              )}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-5">
        {tab === 'sorteo' && <Sorteo d={d} recargar={cargar} irA={cambiarTab} />}
        {tab === 'actividades' && <Actividades d={d} version={version} recargar={cargar} />}
        {tab === 'resumen' && <ResumenTab d={d} />}
        {tab === 'participantes' && <Participantes eventoId={id} version={version} finalizado={fin} />}
        {tab === 'ganadores' && <Ganadores eventoId={id} version={version} finalizado={fin} />}
        {tab === 'configuracion' && <Configuracion d={d} recargar={cargar} />}
        {tab === 'bitacora' && <Bitacora eventoId={id} version={version} />}
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------

function Sorteo({ d, recargar, irA }: { d: DatosEvento; recargar: () => void; irA: (t: Pestana) => void }) {
  const ev = d.evento;
  const r = d.resumen;
  const [sorteando, setSorteando] = useState(false);
  const [resolviendo, setResolviendo] = useState<string | null>(null);
  const enCurso = useRef(false);
  const actual: Ganador | null = d.ultimo && d.ultimo.estado === 'seleccionado' ? d.ultimo : null;
  const [revelando, setRevelando] = useState(false);

  async function sortear() {
    if (enCurso.current) return;
    enCurso.current = true;
    setSorteando(true);
    try {
      await api(`/api/admin/eventos/${ev.id}/sorteo`, { method: 'POST', json: { solicitudId: idAleatorio() } });
      setRevelando(true);
      setTimeout(() => setRevelando(false), duracionSorteoMs(ev.tema.duracionAnimacion) + 300);
      await recargar();
    } catch (e) {
      avisar((e as Error).message, 'error');
    } finally {
      enCurso.current = false;
      setSorteando(false);
    }
  }

  async function resolver(accion: 'entregado' | 'pendiente' | 'ausente') {
    if (!actual) return;
    if (accion === 'ausente' && !window.confirm(`¿Confirmar que ${actual.nombres} ${actual.apellidos} no está presente? Se anulará como ganador y quedará fuera de los siguientes sorteos.`))
      return;
    setResolviendo(accion);
    try {
      await api(`/api/admin/sorteos/${actual.id}`, { method: 'POST', json: { accion } });
      avisar(accion === 'entregado' ? 'Entrega confirmada' : accion === 'pendiente' ? 'Guardado como pendiente de entrega' : 'Marcado como ausente');
      await recargar();
    } catch (e) {
      avisar((e as Error).message, 'error');
    } finally {
      setResolviendo(null);
    }
  }

  async function quitarDePantalla() {
    await api(`/api/admin/eventos/${ev.id}/pantalla`, { method: 'POST', json: { accion: 'espera' } }).catch((e) => avisar(e.message, 'error'));
    recargar();
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <section className="tarjeta h-fit overflow-hidden">
        <div className="relative bg-gradient-to-br from-esm-900 via-esm-800 to-esm-950 px-6 py-8 text-white sm:px-10 sm:py-10">
          <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-oro/20 blur-3xl" />
          {ev.estado !== 'sorteo_activo' ? (
            <div className="relative">
              <h2 className="font-display text-2xl font-semibold">El sorteo aún no está activo</h2>
              <p className="mt-2 max-w-xl text-white/75">
                {ev.estado === 'finalizado'
                  ? 'Este evento ya finalizó. Puede consultar los ganadores y exportar los reportes.'
                  : 'Cuando todos estén registrados, use «Iniciar sorteo» (arriba). Las inscripciones se cerrarán y podrá sortear ganadores uno por uno.'}
              </p>
              {(ev.estado === 'inscripcion_abierta' || ev.estado === 'inscripcion_cerrada') && (
                <p className="mt-4 text-sm text-oro-claro">{r.registrados} personas registradas hasta ahora.</p>
              )}
            </div>
          ) : actual ? (
            <div className="relative">
              <div className="flex items-center gap-3">
                <span className="rounded-full bg-oro px-3 py-1 text-xs font-bold uppercase tracking-wider text-esm-950">Ganador #{actual.numero}</span>
                {revelando && <span className="text-sm text-white/70">Revelando en la pantalla…</span>}
              </div>
              <p className="font-display mt-4 text-3xl font-bold leading-tight sm:text-5xl">{actual.nombres} {actual.apellidos}</p>
              <p className="mt-2 text-lg text-oro-claro">{[actual.establecimiento, actual.departamento].filter(Boolean).join(' · ')}</p>
              <p className="mt-4 text-xs text-white/50">Elegido al azar entre {actual.total_elegibles} participantes elegibles · {formatoHora(actual.created_at)}</p>
            </div>
          ) : (
            <div className="relative text-center">
              <p className="text-sm font-semibold uppercase tracking-[0.2em] text-oro-claro">Sorteo #{r.sorteos + 1}</p>
              <button
                onClick={sortear}
                disabled={sorteando || r.elegibles === 0}
                className="group mt-5 inline-flex items-center gap-3 rounded-2xl bg-gradient-to-b from-oro-claro to-oro px-10 py-5 text-xl font-extrabold text-esm-950 shadow-[0_10px_40px_rgba(212,175,55,0.45)] transition hover:scale-[1.02] active:scale-[0.99] disabled:opacity-50 sm:text-2xl"
              >
                <span className="text-3xl transition group-hover:rotate-12">🎁</span>
                {sorteando ? 'Sorteando…' : 'Sortear ganador'}
              </button>
              <p className="mt-4 text-sm text-white/70">
                {r.elegibles === 0
                  ? 'No quedan participantes elegibles.'
                  : `${r.elegibles} participantes elegibles · cada uno tiene la misma probabilidad (1 entre ${r.elegibles}).`}
              </p>
            </div>
          )}
        </div>

        {actual && ev.estado === 'sorteo_activo' && (
          <div className="grid gap-3 p-5 sm:grid-cols-3 sm:p-6">
            <button disabled={!!resolviendo} onClick={() => resolver('entregado')} className="btn flex-col items-start rounded-2xl bg-esm-700 px-5 py-4 text-left text-white hover:bg-esm-800">
              <span className="text-base font-bold">✓ Regalo entregado</span>
              <span className="text-xs font-normal text-white/75">Confirma la entrega. No vuelve a participar.</span>
            </button>
            <button disabled={!!resolviendo} onClick={() => resolver('pendiente')} className="btn flex-col items-start rounded-2xl border border-amber-300 bg-amber-50 px-5 py-4 text-left text-amber-900 hover:bg-amber-100">
              <span className="text-base font-bold">⏳ Pendiente de entrega</span>
              <span className="text-xs font-normal text-amber-800/80">Guarda al ganador y continúa con el siguiente sorteo.</span>
            </button>
            <button disabled={!!resolviendo} onClick={() => resolver('ausente')} className="btn flex-col items-start rounded-2xl border border-red-200 bg-white px-5 py-4 text-left text-rojo hover:bg-red-50">
              <span className="text-base font-bold">✕ No está presente</span>
              <span className="text-xs font-normal text-red-700/80">Anula al ganador y permite sortear de nuevo.</span>
            </button>
          </div>
        )}

        {!actual && d.ultimo && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-neutral-100 px-6 py-4 text-sm">
            <div>
              <span className="text-neutral-500">Último: </span>
              <b>#{d.ultimo.numero} {d.ultimo.nombres} {d.ultimo.apellidos}</b> <Insignia {...ESTADOS_SORTEO[d.ultimo.estado]} />
            </div>
            {d.enPantalla && (
              <button className="btn-claro py-1.5" onClick={quitarDePantalla}>
                Quitar ganador de la pantalla
              </button>
            )}
          </div>
        )}
      </section>

      <aside className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <Indicador etiqueta="Registrados" valor={r.registrados} />
          <Indicador etiqueta="Elegibles" valor={r.elegibles} tono="verde" />
          <Indicador etiqueta="Ganadores" valor={r.ganadores} tono="oro" />
          <Indicador etiqueta="Entregados" valor={r.entregados} tono="verde" />
          <Indicador etiqueta="Pendientes" valor={r.pendientes} tono="ambar" />
          <Indicador etiqueta="Ausentes" valor={r.ausentes} tono="rojo" />
        </div>
        {r.pendientes > 0 && (
          <button className="btn-claro w-full" onClick={() => irA('ganadores')}>
            Ver ganadores pendientes de recoger →
          </button>
        )}
        <div className="tarjeta p-4 text-sm">
          <p className="font-semibold text-neutral-800">Pantalla de proyección</p>
          <p className="mt-1 text-neutral-500">Ábrala en la computadora conectada al proyector y presione «Pantalla completa». Se sincroniza sola.</p>
          <a className="btn-primario mt-3 w-full" href={d.urls.pantalla} target="_blank" rel="noopener">Abrir pantalla ↗</a>
        </div>
      </aside>
    </div>
  );
}

// ---------------------------------------------------------------------------

function ResumenTab({ d }: { d: DatosEvento }) {
  const r = d.resumen;
  const [qrGrande, setQrGrande] = useState(false);
  const pct = r.registrados ? Math.round((r.ganadores / r.registrados) * 1000) / 10 : 0;
  const copiar = (t: string) => navigator.clipboard?.writeText(t).then(() => avisar('Enlace copiado'));
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Indicador etiqueta="Participantes registrados" valor={r.registrados} />
        <Indicador etiqueta="Elegibles para el sorteo" valor={r.elegibles} tono="verde" />
        <Indicador etiqueta="Ganadores seleccionados" valor={r.ganadores} tono="oro" nota={`${pct} % de los participantes`} />
        <Indicador etiqueta="Regalos entregados" valor={r.entregados} tono="verde" />
        <Indicador etiqueta="Pendientes de recoger" valor={r.pendientes} tono="ambar" />
        <Indicador etiqueta="Participantes ausentes" valor={r.ausentes} tono="rojo" />
        <Indicador etiqueta="Sorteos realizados" valor={r.sorteos} />
        <Indicador etiqueta="Posibles duplicados" valor={r.duplicados} tono={r.duplicados ? 'ambar' : 'neutro'} nota="por revisar" />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="tarjeta p-5">
          <h3 className="mb-4 font-bold text-neutral-800">Por establecimiento</h3>
          <Barras datos={r.porEstablecimiento} />
        </section>
        <section className="tarjeta p-5">
          <h3 className="mb-4 font-bold text-neutral-800">Por departamento</h3>
          <Barras datos={r.porDepartamento} color="#D4AF37" />
        </section>
        <section className="tarjeta p-5">
          <h3 className="font-bold text-neutral-800">Código QR de registro</h3>
          <button onClick={() => setQrGrande(true)} className="mx-auto mt-3 block rounded-xl border border-neutral-100 p-2 hover:shadow">
            <img src={`/api/admin/eventos/${d.evento.id}/qr?formato=svg`} alt="QR" className="h-44 w-44" />
          </button>
          <p className="mt-2 break-all text-center text-xs text-neutral-500">{d.urls.registro}</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <a className="btn-claro py-2" href={`/api/admin/eventos/${d.evento.id}/qr?formato=png&descargar`}>PNG</a>
            <a className="btn-claro py-2" href={`/api/admin/eventos/${d.evento.id}/qr?formato=svg&descargar`}>SVG</a>
            <button className="btn-claro py-2" onClick={() => copiar(d.urls.registro)}>Copiar enlace</button>
            <a className="btn-claro py-2" href={`/admin/reporte/${d.evento.id}?qr=1`} target="_blank" rel="noopener">Imprimir</a>
          </div>
        </section>
      </div>

      <section className="tarjeta flex flex-wrap items-center justify-between gap-4 p-5">
        <div>
          <h3 className="font-bold text-neutral-800">Reportes</h3>
          <p className="text-sm text-neutral-500">Asistentes, ganadores, ausentes, no ganadores, estadísticas y bitácora.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a className="btn-primario" href={`/api/admin/eventos/${d.evento.id}/exportar`}>Descargar Excel</a>
          <a className="btn-claro" href={`/admin/reporte/${d.evento.id}`} target="_blank" rel="noopener">Versión PDF / imprimir</a>
        </div>
      </section>

      <Modal abierto={qrGrande} onCerrar={() => setQrGrande(false)} titulo="Código QR de registro" ancho="max-w-xl">
        <img src={`/api/admin/eventos/${d.evento.id}/qr?formato=svg`} alt="QR" className="mx-auto w-full max-w-md" />
        <p className="mt-2 break-all text-center text-sm text-neutral-500">{d.urls.registro}</p>
      </Modal>
    </div>
  );
}
