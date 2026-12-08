'use client';
import { useEffect, useState } from 'react';
import { api } from '@/components/cliente';
import { avisar } from '@/components/ui';
import { TEMAS_PREDEFINIDOS, type Tema } from '@/lib/tema';
import type { DatosEvento } from './tipos';

async function subir(archivo: File, tipo: 'imagen' | 'audio') {
  const fd = new FormData();
  fd.append('archivo', archivo);
  fd.append('tipo', tipo);
  const r = await fetch('/api/admin/media', { method: 'POST', body: fd });
  const d = await r.json();
  if (!r.ok) throw new Error(d.error ?? 'No se pudo subir el archivo');
  return d.id as number;
}

export default function Configuracion({ d, recargar }: { d: DatosEvento; recargar: () => void }) {
  const ev = d.evento;
  const fin = ev.estado === 'finalizado';
  const [g, setG] = useState({ nombre: ev.nombre, fecha: ev.fecha ?? '', ubicacion: ev.ubicacion, modo_registro: ev.modo_registro });
  const [t, setT] = useState<Tema>(ev.tema);
  const [media, setMedia] = useState({ logo: ev.logo_media_id, fondo: ev.fondo_media_id, musica: ev.musica_media_id });
  const [guardando, setGuardando] = useState(false);
  const [subiendo, setSubiendo] = useState<string | null>(null);

  useEffect(() => {
    setG({ nombre: ev.nombre, fecha: ev.fecha ?? '', ubicacion: ev.ubicacion, modo_registro: ev.modo_registro });
    setT(ev.tema);
    setMedia({ logo: ev.logo_media_id, fondo: ev.fondo_media_id, musica: ev.musica_media_id });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ev.id]);

  const setTema = <K extends keyof Tema>(k: K, v: Tema[K]) => setT((x) => ({ ...x, [k]: v }));

  async function guardar() {
    setGuardando(true);
    try {
      await api(`/api/admin/eventos/${ev.id}`, {
        method: 'PATCH',
        json: { ...g, fecha: g.fecha || null, tema: t, logo_media_id: media.logo, fondo_media_id: media.fondo, musica_media_id: media.musica },
      });
      avisar('Configuración guardada. La pantalla y el registro ya muestran los cambios.');
      recargar();
    } catch (e) {
      avisar((e as Error).message, 'error');
    } finally {
      setGuardando(false);
    }
  }

  async function cargarArchivo(k: 'logo' | 'fondo' | 'musica', f: File | undefined) {
    if (!f) return;
    setSubiendo(k);
    try {
      const id = await subir(f, k === 'musica' ? 'audio' : 'imagen');
      setMedia((m) => ({ ...m, [k]: id }));
      avisar('Archivo cargado. Presione «Guardar cambios».');
    } catch (e) {
      avisar((e as Error).message, 'error');
    } finally {
      setSubiendo(null);
    }
  }

  async function eliminarDemo() {
    if (!window.confirm('¿Eliminar este evento de demostración y todos sus datos ficticios?')) return;
    try {
      await api(`/api/admin/eventos/${ev.id}`, { method: 'DELETE' });
      window.location.href = '/admin';
    } catch (e) {
      avisar((e as Error).message, 'error');
    }
  }

  const [confirmacion, setConfirmacion] = useState('');
  const [eliminando, setEliminando] = useState(false);
  const enCurso = ev.estado === 'inscripcion_abierta' || ev.estado === 'sorteo_activo';
  const nombreCoincide = confirmacion.trim() === ev.nombre.trim();

  async function eliminarReal() {
    if (!nombreCoincide) return;
    if (!window.confirm(`¿Eliminar definitivamente «${ev.nombre}»? Se borrarán sus participantes, ganadores y bitácora. No se puede deshacer.`)) return;
    setEliminando(true);
    try {
      await api(`/api/admin/eventos/${ev.id}`, { method: 'DELETE', json: { confirmar: confirmacion } });
      window.location.href = '/admin';
    } catch (e) {
      avisar((e as Error).message, 'error');
      setEliminando(false);
    }
  }

  return (
    <>
    <fieldset disabled={fin} className="space-y-6">
      {fin && <p className="rounded-xl bg-neutral-100 px-4 py-3 text-sm text-neutral-600">El evento finalizó: la configuración es de solo lectura.</p>}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="tarjeta space-y-4 p-5">
          <h3 className="font-bold text-neutral-800">Datos del evento</h3>
          <div>
            <label className="etiqueta">Nombre</label>
            <input className="campo" value={g.nombre} onChange={(e) => setG({ ...g, nombre: e.target.value })} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="etiqueta">Fecha</label>
              <input type="date" className="campo" value={g.fecha} onChange={(e) => setG({ ...g, fecha: e.target.value })} />
            </div>
            <div>
              <label className="etiqueta">Ubicación</label>
              <input className="campo" value={g.ubicacion} onChange={(e) => setG({ ...g, ubicacion: e.target.value })} />
            </div>
          </div>
          <div>
            <label className="etiqueta">Modalidad de registro</label>
            <select className="campo" value={g.modo_registro} onChange={(e) => setG({ ...g, modo_registro: e.target.value as 'libre' | 'validado' })}>
              <option value="libre">Registro libre (formulario)</option>
              <option value="validado">Registro validado (código del listado de colaboradores)</option>
            </select>
            {g.modo_registro === 'validado' && (
              <p className="mt-1.5 text-xs text-neutral-500">Importe primero el listado en «Colaboradores». Quien no tenga código puede ser registrado manualmente.</p>
            )}
          </div>
        </section>

        <section className="tarjeta space-y-4 p-5">
          <h3 className="font-bold text-neutral-800">Apariencia</h3>
          <div>
            <label className="etiqueta">Estilo predefinido</label>
            <select
              className="campo"
              defaultValue=""
              onChange={(e) => {
                const p = TEMAS_PREDEFINIDOS[e.target.value];
                if (p) setT((x) => ({ ...x, ...p.tema }));
              }}
            >
              <option value="">Elegir para aplicar…</option>
              {Object.entries(TEMAS_PREDEFINIDOS).map(([k, v]) => <option key={k} value={k}>{v.nombre}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {(
              [
                ['colorPrimario', 'Principal'],
                ['colorFondo', 'Fondo'],
                ['colorAcento', 'Acento'],
                ['colorDetalle', 'Detalles'],
              ] as const
            ).map(([k, l]) => (
              <label key={k} className="block">
                <span className="etiqueta">{l}</span>
                <span className="flex items-center gap-2 rounded-xl border border-neutral-300 p-1.5">
                  <input type="color" value={t[k]} onChange={(e) => setTema(k, e.target.value)} className="h-8 w-10 cursor-pointer rounded border-0 bg-transparent" />
                  <span className="font-mono text-xs text-neutral-500">{t[k]}</span>
                </span>
              </label>
            ))}
          </div>
          <div>
            <label className="etiqueta">Decoración</label>
            <select className="campo" value={t.decoracion} onChange={(e) => setTema('decoracion', e.target.value as Tema['decoracion'])}>
              <option value="navidad">Navideña (partículas doradas y nieve)</option>
              <option value="elegante">Elegante (solo partículas doradas)</option>
              <option value="ninguna">Sin animación de fondo</option>
            </select>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <ArchivoImagen etiqueta="Logo" id={media.logo} subiendo={subiendo === 'logo'} onArchivo={(f) => cargarArchivo('logo', f)} onQuitar={() => setMedia({ ...media, logo: null })} />
            <ArchivoImagen etiqueta="Imagen de fondo (pantalla)" id={media.fondo} subiendo={subiendo === 'fondo'} onArchivo={(f) => cargarArchivo('fondo', f)} onQuitar={() => setMedia({ ...media, fondo: null })} />
          </div>
          <p className="text-xs text-neutral-500">Sin logo propio se muestra el logo de Hoteles de Petén (en blanco sobre el fondo). Si sube otro, use un PNG con fondo transparente.</p>
        </section>

        <section className="tarjeta space-y-4 p-5">
          <h3 className="font-bold text-neutral-800">Mensajes</h3>
          <Texto etiqueta="Título al anunciar al ganador" valor={t.tituloGanador} onChange={(v) => setTema('tituloGanador', v)} max={60} />
          <Texto etiqueta="Mensaje al ganador" valor={t.mensajeGanador} onChange={(v) => setTema('mensajeGanador', v)} max={120} />
          <Texto etiqueta="Mensaje en la pantalla de espera" valor={t.mensajeEspera} onChange={(v) => setTema('mensajeEspera', v)} max={120} />
          <Texto etiqueta="Título de confirmación de registro" valor={t.tituloConfirmacion} onChange={(v) => setTema('tituloConfirmacion', v)} max={60} />
          <div>
            <label className="etiqueta">Mensaje de confirmación de registro</label>
            <textarea className="campo min-h-24" maxLength={240} value={t.mensajeConfirmacion} onChange={(e) => setTema('mensajeConfirmacion', e.target.value)} />
          </div>
          <label className="flex items-center gap-3 text-sm">
            <input type="checkbox" className="h-4 w-4 accent-esm-700" checked={t.mostrarDepartamento} onChange={(e) => setTema('mostrarDepartamento', e.target.checked)} />
            Mostrar también el departamento del ganador en la pantalla
          </label>
        </section>

        <section className="tarjeta space-y-4 p-5">
          <h3 className="font-bold text-neutral-800">Sonido y animación</h3>
          <label className="flex items-center gap-3 text-sm">
            <input type="checkbox" className="h-4 w-4 accent-esm-700" checked={t.sonido} onChange={(e) => setTema('sonido', e.target.checked)} />
            Efectos de sonido (cuenta regresiva, redoble y fanfarria)
          </label>
          <label className="flex items-center gap-3 text-sm">
            <input type="checkbox" className="h-4 w-4 accent-esm-700" checked={t.musica} onChange={(e) => setTema('musica', e.target.checked)} />
            Música de fondo en la pantalla
          </label>
          {t.musica && (
            <div className="rounded-xl border border-neutral-200 p-3 text-sm">
              {media.musica ? (
                <div className="flex flex-wrap items-center gap-3">
                  <audio controls src={`/api/media/${media.musica}`} className="h-9" />
                  <button type="button" className="btn-fantasma text-rojo" onClick={() => setMedia({ ...media, musica: null })}>Quitar</button>
                </div>
              ) : (
                <label className="btn-claro cursor-pointer">
                  {subiendo === 'musica' ? 'Subiendo…' : 'Subir archivo de música (MP3)'}
                  <input type="file" accept="audio/*" className="sr-only" onChange={(e) => cargarArchivo('musica', e.target.files?.[0])} />
                </label>
              )}
              <p className="mt-2 text-xs text-neutral-500">Use solo música con permiso de uso. Se baja automáticamente durante el sorteo.</p>
            </div>
          )}
          <div>
            <label className="etiqueta">Volumen: {Math.round(t.volumen * 100)} %</label>
            <input type="range" min={0} max={1} step={0.05} value={t.volumen} onChange={(e) => setTema('volumen', Number(e.target.value))} className="w-full accent-esm-700" />
          </div>
          <div>
            <label className="etiqueta">Duración de la animación del sorteo: {t.duracionAnimacion} s</label>
            <input type="range" min={6} max={30} step={1} value={t.duracionAnimacion} onChange={(e) => setTema('duracionAnimacion', Number(e.target.value))} className="w-full accent-esm-700" />
          </div>
          <p className="text-xs text-neutral-500">
            En la pantalla de proyección presione una vez «Activar sonido»: los navegadores no permiten reproducir audio sin un clic.
          </p>
        </section>
      </div>

      <div className="sticky bottom-4 z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-neutral-200 bg-white/90 p-3 shadow-lg backdrop-blur">
        {ev.es_demo ? (
          <button type="button" className="btn-peligro" onClick={eliminarDemo} disabled={false}>Eliminar evento de demostración</button>
        ) : (
          <span className="text-sm text-neutral-500">Los cambios se reflejan al instante en la pantalla y en el registro.</span>
        )}
        <button type="button" className="btn-primario px-6" onClick={guardar} disabled={guardando || fin}>
          {guardando ? 'Guardando…' : 'Guardar cambios'}
        </button>
      </div>
    </fieldset>

    {!ev.es_demo && (
      <section className="mt-8 rounded-2xl border-2 border-rojo/30 bg-white p-5">
        <h3 className="font-semibold text-rojo">Eliminar evento</h3>
        <p className="mt-1 text-sm text-neutral-600">
          Borra el evento con todos sus participantes, ganadores y bitácora. No se puede deshacer: si quiere conservar el
          historial, descargue antes el Excel o el PDF desde <b>Resumen</b>.
        </p>
        {enCurso ? (
          <p className="mt-3 rounded-xl bg-neutral-100 px-4 py-3 text-sm text-neutral-600">
            No se puede eliminar mientras las inscripciones estén abiertas o el sorteo esté en curso.
          </p>
        ) : (
          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1">
              <label className="etiqueta">
                Para confirmar, escriba el nombre del evento: <b className="select-all">{ev.nombre}</b>
              </label>
              <input className="campo" value={confirmacion} onChange={(e) => setConfirmacion(e.target.value)} autoComplete="off" />
            </div>
            <button type="button" className="btn-peligro" onClick={eliminarReal} disabled={!nombreCoincide || eliminando}>
              {eliminando ? 'Eliminando…' : 'Eliminar evento'}
            </button>
          </div>
        )}
      </section>
    )}
    </>
  );
}

function Texto({ etiqueta, valor, onChange, max }: { etiqueta: string; valor: string; onChange: (v: string) => void; max: number }) {
  return (
    <div>
      <label className="etiqueta">{etiqueta}</label>
      <input className="campo" value={valor} maxLength={max} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

function ArchivoImagen({ etiqueta, id, subiendo, onArchivo, onQuitar }: { etiqueta: string; id: number | null; subiendo: boolean; onArchivo: (f: File | undefined) => void; onQuitar: () => void }) {
  return (
    <div>
      <span className="etiqueta">{etiqueta}</span>
      <div className="flex h-28 items-center justify-center overflow-hidden rounded-xl border border-dashed border-neutral-300 bg-[repeating-conic-gradient(#f5f5f5_0_25%,#fff_0_50%)] bg-[length:16px_16px]">
        {id ? <img src={`/api/media/${id}`} alt="" className="max-h-full max-w-full object-contain" /> : <span className="text-xs text-neutral-400">Sin imagen</span>}
      </div>
      <div className="mt-2 flex gap-2">
        <label className="btn-claro flex-1 cursor-pointer py-1.5">
          {subiendo ? 'Subiendo…' : id ? 'Cambiar' : 'Subir'}
          <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="sr-only" onChange={(e) => onArchivo(e.target.files?.[0])} />
        </label>
        {id && <button type="button" className="btn-fantasma py-1.5 text-rojo" onClick={onQuitar}>Quitar</button>}
      </div>
    </div>
  );
}
