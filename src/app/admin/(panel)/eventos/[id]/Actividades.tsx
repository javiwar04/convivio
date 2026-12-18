'use client';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/components/cliente';
import { Insignia, Modal, avisar } from '@/components/ui';
import type { DatosEvento } from './tipos';

type Opcion = { id: number; nombre: string; detalle: string; votos: number };
type Actividad = {
  id: number;
  nombre: string;
  descripcion: string;
  premio: string;
  estado: 'preparacion' | 'votacion' | 'cerrada';
  total_votos: number;
  opciones: Opcion[];
};

const ESTADOS: Record<Actividad['estado'], { texto: string; clase: string }> = {
  preparacion: { texto: 'En preparación', clase: 'bg-neutral-100 text-neutral-700 ring-neutral-200' },
  votacion: { texto: 'Votación abierta', clase: 'bg-emerald-50 text-emerald-800 ring-emerald-200' },
  cerrada: { texto: 'Votación cerrada', clase: 'bg-amber-50 text-amber-800 ring-amber-200' },
};

export default function Actividades({ d, version, recargar }: { d: DatosEvento; version: number; recargar: () => void }) {
  const ev = d.evento;
  const fin = ev.estado === 'finalizado';
  const [lista, setLista] = useState<Actividad[] | null>(null);
  const [editar, setEditar] = useState<Actividad | 'nueva' | null>(null);
  const [qr, setQr] = useState(false);

  const cargar = useCallback(() => {
    api<{ actividades: Actividad[] }>(`/api/admin/eventos/${ev.id}/actividades`)
      .then((r) => setLista(r.actividades))
      .catch((e) => avisar(e.message, 'error'));
  }, [ev.id]);

  useEffect(() => {
    cargar();
  }, [cargar, version]);

  const copiar = () => navigator.clipboard?.writeText(d.urls.votacion).then(() => avisar('Enlace copiado'));

  async function volverARifa() {
    try {
      await api(`/api/admin/eventos/${ev.id}/pantalla`, { method: 'POST', json: { accion: 'rifa' } });
      avisar('La pantalla volvió a la rifa');
      recargar();
    } catch (e) {
      avisar((e as Error).message, 'error');
    }
  }

  const enPantalla = ev.pantalla_vista ? lista?.find((a) => a.id === ev.pantalla_actividad_id) : null;

  return (
    <div className="space-y-4">
      {enPantalla && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-oro/40 bg-oro/10 px-4 py-3">
          <p className="text-sm text-neutral-800">
            📺 La pantalla muestra {ev.pantalla_vista === 'resultados' ? 'los resultados' : 'la votación'} de <b>{enPantalla.nombre}</b>
          </p>
          <button className="btn-claro py-1.5" onClick={volverARifa}>
            Volver a la rifa
          </button>
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold text-neutral-900">Actividades con premio</h2>
          <p className="text-sm text-neutral-500">Agregue a los participantes y deje que el público vote con su celular.</p>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex">
          <button className="btn-claro" onClick={() => setQr(true)}>
            QR para votar
          </button>
          {!fin && (
            <button className="btn-primario" onClick={() => setEditar('nueva')}>
              + Nueva actividad
            </button>
          )}
        </div>
      </div>

      {!lista ? (
        <p className="tarjeta p-8 text-center text-neutral-400">Cargando…</p>
      ) : lista.length === 0 ? (
        <div className="tarjeta flex flex-col items-center px-6 py-12 text-center">
          <span className="text-4xl">🏆</span>
          <p className="font-display mt-3 text-xl font-semibold text-esm-900">Aún no hay actividades</p>
          <p className="mt-1 max-w-sm text-sm text-neutral-500">
            Por ejemplo: «Mejor disfraz», «Concurso de baile» o «Mejor decoración». Cada una tiene sus participantes y su propia votación.
          </p>
          {!fin && (
            <button className="btn-primario mt-5" onClick={() => setEditar('nueva')}>
              Crear la primera actividad
            </button>
          )}
        </div>
      ) : (
        lista.map((a) => (
          <TarjetaActividad
            key={a.id}
            a={a}
            eventoId={ev.id}
            fin={fin}
            enPantalla={ev.pantalla_actividad_id === a.id ? ev.pantalla_vista : null}
            onEditar={() => setEditar(a)}
            onCambio={() => {
              cargar();
              recargar();
            }}
          />
        ))
      )}

      <FormActividad
        abierto={!!editar}
        a={editar === 'nueva' ? null : editar}
        eventoId={ev.id}
        onCerrar={() => setEditar(null)}
        onGuardado={() => {
          setEditar(null);
          cargar();
        }}
      />

      <Modal abierto={qr} onCerrar={() => setQr(false)} titulo="Código QR para votar" ancho="max-w-md">
        <p className="text-sm text-neutral-500">
          Es el mismo código para todas las actividades: en el celular aparece la votación que esté abierta en ese momento. También se muestra en la
          pantalla con «Mostrar en pantalla».
        </p>
        <img src={`/api/admin/eventos/${ev.id}/qr?formato=svg&tipo=votar`} alt="QR para votar" className="mx-auto mt-3 w-full max-w-xs" />
        <p className="mt-2 break-all text-center text-xs text-neutral-500">{d.urls.votacion}</p>
        <div className="mt-4 grid grid-cols-3 gap-2">
          <button className="btn-claro py-2" onClick={copiar}>
            Copiar
          </button>
          <a className="btn-claro py-2" href={`/api/admin/eventos/${ev.id}/qr?formato=png&tipo=votar&descargar`}>
            PNG
          </a>
          <a className="btn-claro py-2" href={d.urls.votacion} target="_blank" rel="noopener">
            Abrir ↗
          </a>
        </div>
      </Modal>
    </div>
  );
}

function TarjetaActividad({
  a,
  eventoId,
  fin,
  enPantalla,
  onEditar,
  onCambio,
}: {
  a: Actividad;
  eventoId: number;
  fin: boolean;
  enPantalla: 'votacion' | 'resultados' | null;
  onEditar: () => void;
  onCambio: () => void;
}) {
  const [nuevo, setNuevo] = useState('');
  const [detalle, setDetalle] = useState('');
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [verVotos, setVerVotos] = useState(false);
  const [editOp, setEditOp] = useState<Opcion | null>(null);
  const editable = !fin && a.estado !== 'cerrada';
  const maxVotos = Math.max(1, ...a.opciones.map((o) => o.votos));

  async function hacer(clave: string, fn: () => Promise<unknown>, ok?: string, confirmar?: string) {
    if (confirmar && !window.confirm(confirmar)) return;
    setOcupado(clave);
    try {
      await fn();
      if (ok) avisar(ok);
      onCambio();
    } catch (e) {
      avisar((e as Error).message, 'error');
    } finally {
      setOcupado(null);
    }
  }
  const accion = (accion: string) => api(`/api/admin/actividades/${a.id}`, { method: 'PATCH', json: { accion } });
  const pantalla = (accion: 'votacion' | 'resultados') =>
    api(`/api/admin/eventos/${eventoId}/pantalla`, { method: 'POST', json: { accion, actividadId: a.id } });

  async function agregar(e: React.FormEvent) {
    e.preventDefault();
    // Se pueden pegar varios nombres, uno por línea
    const nombres = nuevo.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    if (!nombres.length) return;
    await hacer('agregar', () => api(`/api/admin/actividades/${a.id}/opciones`, { method: 'POST', json: { nombres, detalle } }));
    setNuevo('');
    setDetalle('');
  }

  return (
    <section className={`tarjeta overflow-hidden ${enPantalla ? 'ring-2 ring-oro' : ''}`}>
      <div className="flex items-start gap-3 border-b border-neutral-100 p-4 sm:p-5">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-display text-xl font-bold leading-tight text-esm-900">{a.nombre}</h3>
            <Insignia {...ESTADOS[a.estado]} />
            {enPantalla && <Insignia texto="📺 En pantalla" clase="bg-oro/15 text-oro-oscuro ring-oro/40" />}
          </div>
          {a.premio && <p className="mt-1 text-sm font-semibold text-oro-oscuro">🏆 {a.premio}</p>}
          {a.descripcion && <p className="mt-1 text-sm text-neutral-500">{a.descripcion}</p>}
        </div>
        <div className="shrink-0 text-right">
          <div className="text-2xl font-bold tabular-nums text-neutral-900">{a.total_votos}</div>
          <div className="text-xs text-neutral-500">voto{a.total_votos === 1 ? '' : 's'}</div>
        </div>
      </div>

      {/* Participantes */}
      <div className="p-4 sm:p-5">
        <div className="mb-2 flex items-center justify-between">
          <p className="text-sm font-semibold text-neutral-700">Participantes ({a.opciones.length})</p>
          {a.total_votos > 0 && (
            <button className="text-sm font-semibold text-esm-700" onClick={() => setVerVotos((v) => !v)}>
              {verVotos ? 'Ocultar votos' : 'Ver votos'}
            </button>
          )}
        </div>
        {a.opciones.length === 0 ? (
          <p className="rounded-xl bg-neutral-50 px-4 py-3 text-sm text-neutral-500">Agregue al menos 2 participantes para poder votar.</p>
        ) : (
          <ul className="divide-y divide-neutral-100 rounded-xl border border-neutral-100">
            {a.opciones.map((o) => (
              <li key={o.id} className="relative flex items-center gap-3 px-3 py-2.5">
                {verVotos && (
                  <span className="absolute inset-y-0 left-0 rounded-l-xl bg-esm-50" style={{ width: `${(o.votos / maxVotos) * 100}%` }} aria-hidden />
                )}
                <div className="relative min-w-0 flex-1">
                  <p className="truncate font-semibold text-neutral-900">{o.nombre}</p>
                  {o.detalle && <p className="truncate text-xs text-neutral-500">{o.detalle}</p>}
                </div>
                {verVotos && <span className="relative text-sm font-bold tabular-nums text-esm-800">{o.votos}</span>}
                {editable && (
                  <div className="relative flex shrink-0">
                    <button className="btn-fantasma px-2 py-1 text-xs" onClick={() => setEditOp(o)}>
                      Editar
                    </button>
                    <button
                      className="btn-fantasma px-2 py-1 text-xs text-rojo"
                      onClick={() =>
                        hacer(
                          `del${o.id}`,
                          () => api(`/api/admin/opciones/${o.id}`, { method: 'DELETE' }),
                          'Participante quitado',
                          `¿Quitar a «${o.nombre}» de la actividad?${o.votos ? ` Se perderán sus ${o.votos} voto(s).` : ''}`,
                        )
                      }
                    >
                      Quitar
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}

        {editable && (
          <form onSubmit={agregar} className="mt-3 space-y-2">
            <div className="flex gap-2">
              <textarea
                rows={1}
                className="campo min-h-[46px] resize-none overflow-hidden py-2.5"
                placeholder="Nombre del participante"
                value={nuevo}
                onChange={(e) => setNuevo(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey && !nuevo.includes('\n')) {
                    e.preventDefault();
                    (e.currentTarget.form as HTMLFormElement).requestSubmit();
                  }
                }}
                onPaste={(e) => {
                  // Al pegar una lista, se respetan los saltos de línea
                  const t = e.clipboardData.getData('text');
                  if (t.includes('\n')) {
                    e.preventDefault();
                    setNuevo(t.trim());
                  }
                }}
              />
              <button className="btn-primario shrink-0" disabled={!nuevo.trim() || ocupado === 'agregar'}>
                Agregar
              </button>
            </div>
            <input className="campo py-2 text-sm" placeholder="Detalle opcional (área, hotel, canción…)" value={detalle} onChange={(e) => setDetalle(e.target.value)} />
            {nuevo.includes('\n') && <p className="text-xs text-neutral-500">Se agregarán {nuevo.split('\n').filter((s) => s.trim()).length} participantes.</p>}
          </form>
        )}
      </div>

      {/* Controles de votación */}
      {!fin && (
        <div className="grid gap-2 border-t border-neutral-100 bg-neutral-50/70 p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-4">
          {a.estado !== 'cerrada' && (
            <button
              className="btn-primario"
              disabled={!!ocupado || a.opciones.length < 2}
              onClick={() => hacer('qr', () => pantalla('votacion'), 'La pantalla muestra el QR para votar')}
            >
              📲 Mostrar votación en pantalla
            </button>
          )}
          {a.estado === 'preparacion' && (
            <button className="btn-claro" disabled={!!ocupado || a.opciones.length < 2} onClick={() => hacer('abrir', () => accion('abrir'), 'Votación abierta')}>
              Abrir votación (sin pantalla)
            </button>
          )}
          {a.estado === 'votacion' && (
            <button className="btn-claro" disabled={!!ocupado} onClick={() => hacer('cerrar', () => accion('cerrar'), 'Votación cerrada', `¿Cerrar la votación de «${a.nombre}»? Ya nadie podrá votar.`)}>
              Cerrar votación
            </button>
          )}
          {a.estado !== 'preparacion' && (
            <button
              className="btn-oro"
              disabled={!!ocupado || a.total_votos === 0}
              onClick={() =>
                hacer(
                  'res',
                  () => pantalla('resultados'),
                  'Revelando resultados en la pantalla',
                  a.estado === 'votacion' ? `Se cerrará la votación de «${a.nombre}» y se revelarán los resultados en la pantalla. ¿Continuar?` : undefined,
                )
              }
            >
              🎬 {enPantalla === 'resultados' ? 'Repetir resultados' : 'Revelar resultados'}
            </button>
          )}
          {a.estado === 'cerrada' && (
            <button className="btn-claro" disabled={!!ocupado} onClick={() => hacer('reabrir', () => accion('abrir'), 'Votación reabierta')}>
              Reabrir votación
            </button>
          )}
          <div className="flex gap-2 sm:col-span-2 lg:col-span-4">
            <button className="btn-fantasma flex-1 text-sm" onClick={onEditar}>
              Editar
            </button>
            {a.total_votos > 0 && (
              <button
                className="btn-fantasma flex-1 text-sm"
                disabled={!!ocupado}
                onClick={() =>
                  hacer('reiniciar', () => accion('reiniciar'), 'Votos borrados', `¿Borrar los ${a.total_votos} votos de «${a.nombre}» y empezar de nuevo?`)
                }
              >
                Reiniciar votos
              </button>
            )}
            <button
              className="btn-fantasma flex-1 text-sm text-rojo"
              disabled={!!ocupado}
              onClick={() =>
                hacer(
                  'eliminar',
                  () => api(`/api/admin/actividades/${a.id}`, { method: 'DELETE' }),
                  'Actividad eliminada',
                  `¿Eliminar la actividad «${a.nombre}»${a.total_votos ? ` y sus ${a.total_votos} votos` : ''}? No se puede deshacer.`,
                )
              }
            >
              Eliminar
            </button>
          </div>
        </div>
      )}

      <FormOpcion
        o={editOp}
        onCerrar={() => setEditOp(null)}
        onGuardado={() => {
          setEditOp(null);
          onCambio();
        }}
      />
    </section>
  );
}

function FormActividad({ abierto, a, eventoId, onCerrar, onGuardado }: { abierto: boolean; a: Actividad | null; eventoId: number; onCerrar: () => void; onGuardado: () => void }) {
  const [f, setF] = useState({ nombre: '', premio: '', descripcion: '', participantes: '' });
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => {
    if (abierto) setF(a ? { nombre: a.nombre, premio: a.premio, descripcion: a.descripcion, participantes: '' } : { nombre: '', premio: '', descripcion: '', participantes: '' });
  }, [abierto, a]);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setOcupado(true);
    try {
      if (a) {
        await api(`/api/admin/actividades/${a.id}`, { method: 'PATCH', json: { accion: 'editar', nombre: f.nombre, premio: f.premio, descripcion: f.descripcion } });
        avisar('Actividad actualizada');
      } else {
        const participantes = f.participantes.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
        await api(`/api/admin/eventos/${eventoId}/actividades`, { method: 'POST', json: { nombre: f.nombre, premio: f.premio, descripcion: f.descripcion, participantes } });
        avisar('Actividad creada');
      }
      onGuardado();
    } catch (err) {
      avisar((err as Error).message, 'error');
    } finally {
      setOcupado(false);
    }
  }

  return (
    <Modal abierto={abierto} onCerrar={onCerrar} titulo={a ? 'Editar actividad' : 'Nueva actividad'}>
      <form onSubmit={guardar} className="space-y-4">
        <div>
          <label className="etiqueta">Nombre de la actividad</label>
          <input className="campo" value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} placeholder="Ej. Mejor disfraz navideño" required maxLength={120} autoFocus />
        </div>
        <div>
          <label className="etiqueta">
            Premio <span className="font-normal text-neutral-400">(opcional)</span>
          </label>
          <input className="campo" value={f.premio} onChange={(e) => setF({ ...f, premio: e.target.value })} placeholder="Ej. Cena para dos" maxLength={160} />
        </div>
        <div>
          <label className="etiqueta">
            Descripción <span className="font-normal text-neutral-400">(opcional)</span>
          </label>
          <input className="campo" value={f.descripcion} onChange={(e) => setF({ ...f, descripcion: e.target.value })} placeholder="Ej. Vota por el disfraz más creativo" maxLength={400} />
        </div>
        {!a && (
          <div>
            <label className="etiqueta">
              Participantes <span className="font-normal text-neutral-400">(uno por línea; también puede agregarlos después)</span>
            </label>
            <textarea
              className="campo min-h-32"
              value={f.participantes}
              onChange={(e) => setF({ ...f, participantes: e.target.value })}
              placeholder={'Equipo Recepción\nEquipo Cocina\nEquipo Ama de llaves'}
            />
          </div>
        )}
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className="btn-fantasma" onClick={onCerrar}>
            Cancelar
          </button>
          <button className="btn-primario" disabled={ocupado}>
            {a ? 'Guardar cambios' : 'Crear actividad'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function FormOpcion({ o, onCerrar, onGuardado }: { o: Opcion | null; onCerrar: () => void; onGuardado: () => void }) {
  const [f, setF] = useState({ nombre: '', detalle: '' });
  useEffect(() => {
    if (o) setF({ nombre: o.nombre, detalle: o.detalle });
  }, [o]);
  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (!o) return;
    try {
      await api(`/api/admin/opciones/${o.id}`, { method: 'PATCH', json: f });
      avisar('Participante actualizado');
      onGuardado();
    } catch (err) {
      avisar((err as Error).message, 'error');
    }
  }
  return (
    <Modal abierto={!!o} onCerrar={onCerrar} titulo="Editar participante">
      <form onSubmit={guardar} className="space-y-4">
        <div>
          <label className="etiqueta">Nombre</label>
          <input className="campo" value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} required maxLength={120} autoFocus />
        </div>
        <div>
          <label className="etiqueta">
            Detalle <span className="font-normal text-neutral-400">(opcional)</span>
          </label>
          <input className="campo" value={f.detalle} onChange={(e) => setF({ ...f, detalle: e.target.value })} maxLength={120} />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className="btn-fantasma" onClick={onCerrar}>
            Cancelar
          </button>
          <button className="btn-primario">Guardar</button>
        </div>
      </form>
    </Modal>
  );
}
