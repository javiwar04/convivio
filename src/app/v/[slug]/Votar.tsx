'use client';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/components/cliente';
import { CajaRegalo, FondoFestivo, Marca } from '@/components/Decoracion';

type Opcion = { id: number; nombre: string; detalle: string };
type Actividad = { id: number; nombre: string; premio: string; descripcion: string; abierta: boolean; miVoto: number | null; opciones: Opcion[] };
type Info = {
  evento: {
    nombre: string;
    logo: string | null;
    tema: { colorPrimario: string; colorFondo: string; colorAcento: string; colorDetalle: string; decoracion: 'navidad' | 'elegante' | 'ninguna' };
  };
  actividades: Actividad[];
};

export default function Votar({ slug }: { slug: string }) {
  const [info, setInfo] = useState<Info | null>(null);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(
    () =>
      api<Info>(`/api/votar/${slug}`)
        .then((d) => {
          setInfo(d);
          setError(null);
        })
        .catch((e) => setError(e.message)),
    [slug],
  );

  // La votación se abre y se cierra desde el panel: revisar cada pocos segundos
  useEffect(() => {
    cargar();
    const t = setInterval(() => document.visibilityState === 'visible' && cargar(), 5000);
    const vis = () => document.visibilityState === 'visible' && cargar();
    document.addEventListener('visibilitychange', vis);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', vis);
    };
  }, [cargar]);

  const tema = info?.evento.tema;
  const abiertas = info?.actividades.filter((a) => a.abierta) ?? [];
  const cerradas = info?.actividades.filter((a) => !a.abierta) ?? [];

  return (
    <main className="relative min-h-dvh overflow-hidden text-white">
      <FondoFestivo
        fondo={tema?.colorFondo}
        primario={tema?.colorPrimario}
        acento={tema?.colorAcento}
        detalle={tema?.colorDetalle}
        decoracion={tema?.decoracion ?? 'navidad'}
        particulas={14}
      />
      <div className="relative mx-auto flex min-h-dvh w-full max-w-md flex-col px-4 pb-8 pt-[max(1.5rem,env(safe-area-inset-top))]">
        <header className="flex flex-col items-center text-center">
          <Marca logo={info?.evento.logo} tamaño="sm" />
          <p className="mt-4 text-xs font-bold uppercase tracking-[0.25em] text-oro-claro">Votación</p>
          {info && <h1 className="font-display mt-1 text-2xl font-bold leading-tight">{info.evento.nombre}</h1>}
        </header>

        <div className="mt-6 flex-1 space-y-5">
          {!info && !error && <div className="mx-auto mt-16 h-10 w-10 animate-spin rounded-full border-4 border-white/20 border-t-oro" />}
          {error && !info && (
            <Aviso titulo="No pudimos abrir la votación" texto={error}>
              <button className="btn-oro mt-4" onClick={cargar}>
                Reintentar
              </button>
            </Aviso>
          )}
          {info && abiertas.length === 0 && (
            <Aviso
              titulo={cerradas.length ? 'No hay votaciones abiertas' : 'La votación aún no empieza'}
              texto="Cuando se abra una votación aparecerá aquí sola. No cierres esta página."
            />
          )}
          {abiertas.map((a) => (
            <Tarjeta key={a.id} slug={slug} a={a} onVotado={cargar} />
          ))}
          {cerradas.length > 0 && (
            <section className="rounded-3xl border border-white/10 bg-white/[0.06] p-4 backdrop-blur-md">
              <h2 className="text-xs font-bold uppercase tracking-[0.2em] text-white/60">Votaciones cerradas</h2>
              <ul className="mt-2 divide-y divide-white/10">
                {cerradas.map((a) => (
                  <li key={a.id} className="flex items-center justify-between gap-3 py-2.5">
                    <span className="min-w-0 truncate font-semibold">{a.nombre}</span>
                    <span className="shrink-0 text-xs text-white/60">{a.miVoto ? '✓ Votaste' : 'Cerrada'}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-xs text-white/50">Los resultados se anuncian en la pantalla principal.</p>
            </section>
          )}
        </div>
        <p className="pt-8 text-center text-[11px] text-white/40">Un voto por teléfono en cada actividad. Tu voto es anónimo.</p>
      </div>
    </main>
  );
}

function Aviso({ titulo, texto, children }: { titulo: string; texto: string; children?: React.ReactNode }) {
  return (
    <div className="anim-entrar rounded-3xl border border-white/15 bg-white/10 p-7 text-center backdrop-blur-md">
      <CajaRegalo className="anim-balanceo mx-auto h-16 w-16" />
      <h2 className="font-display mt-4 text-xl font-semibold">{titulo}</h2>
      <p className="mt-2 text-sm text-white/75">{texto}</p>
      {children}
    </div>
  );
}

function Tarjeta({ slug, a, onVotado }: { slug: string; a: Actividad; onVotado: () => void }) {
  const [elegida, setElegida] = useState<number | null>(a.miVoto);
  const [cambiando, setCambiando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const votado = a.miVoto !== null && !cambiando;
  const nombreVoto = a.opciones.find((o) => o.id === a.miVoto)?.nombre;

  async function votar() {
    if (!elegida) return;
    setEnviando(true);
    setError(null);
    try {
      await api(`/api/votar/${slug}`, { method: 'POST', json: { actividadId: a.id, opcionId: elegida } });
      setCambiando(false);
      navigator.vibrate?.(60);
      onVotado();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <section className="anim-entrar overflow-hidden rounded-3xl bg-white text-neutral-900 shadow-2xl">
      <div className="bg-gradient-to-br from-esm-900 to-esm-950 px-5 pb-4 pt-5 text-white">
        <h2 className="font-display text-[22px] font-bold leading-tight">{a.nombre}</h2>
        {a.premio && (
          <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-oro/20 px-3 py-1 text-xs font-semibold text-oro-claro">🏆 {a.premio}</p>
        )}
        {a.descripcion && <p className="mt-2 text-sm text-white/75">{a.descripcion}</p>}
      </div>

      {votado ? (
        <div className="p-6 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-esm-50 text-2xl text-esm-700">✓</div>
          <p className="mt-3 text-sm text-neutral-500">Tu voto fue para</p>
          <p className="font-display mt-0.5 text-2xl font-bold text-esm-900">{nombreVoto}</p>
          <p className="mt-3 text-sm text-neutral-500">¡Gracias! Mira los resultados en la pantalla.</p>
          <button
            className="mt-4 text-sm font-semibold text-esm-700 underline underline-offset-4"
            onClick={() => {
              setElegida(a.miVoto);
              setCambiando(true);
            }}
          >
            Cambiar mi voto
          </button>
        </div>
      ) : (
        <div className="p-4">
          <p className="px-1 pb-3 text-sm font-semibold text-neutral-600">Toca a quien quieres darle tu voto:</p>
          <div role="radiogroup" className="space-y-2.5">
            {a.opciones.map((o, i) => {
              const sel = elegida === o.id;
              return (
                <button
                  key={o.id}
                  role="radio"
                  aria-checked={sel}
                  onClick={() => setElegida(o.id)}
                  className={`flex w-full items-center gap-3 rounded-2xl border-2 px-4 py-3.5 text-left transition active:scale-[0.99] ${
                    sel ? 'border-esm-600 bg-esm-50 shadow-[0_0_0_4px_rgba(19,130,98,0.12)]' : 'border-neutral-200 bg-white'
                  }`}
                >
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold ${sel ? 'bg-esm-700 text-white' : 'bg-neutral-100 text-neutral-500'}`}
                  >
                    {sel ? '✓' : i + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[17px] font-semibold leading-snug">{o.nombre}</span>
                    {o.detalle && <span className="block truncate text-sm text-neutral-500">{o.detalle}</span>}
                  </span>
                </button>
              );
            })}
          </div>
          {error && <p role="alert" className="mt-3 rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-rojo">{error}</p>}
          <div className="sticky bottom-3 mt-4">
            <button onClick={votar} disabled={!elegida || enviando} className="btn-oro w-full py-4 text-base shadow-lg">
              {enviando ? 'Enviando…' : elegida ? `Votar por ${a.opciones.find((o) => o.id === elegida)?.nombre}` : 'Elige una opción'}
            </button>
            {cambiando && (
              <button className="btn-fantasma mt-1 w-full" onClick={() => setCambiando(false)}>
                Cancelar
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
