'use client';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Marca } from '@/components/Decoracion';
import type { EstadoPantalla } from '@/lib/eventos';
import type { Sonido } from './sonido';

type Act = NonNullable<EstadoPantalla['actividad']>;
type Tema = EstadoPantalla['evento']['tema'];

/** Actividad en la pantalla: el QR para votar, o la revelación de resultados. */
export default function EscenaActividad(p: {
  a: Act;
  tema: Tema;
  logo: string | null;
  token: string;
  slug: string;
  desfase: number;
  sonido: Sonido | null;
  confeti: () => void;
}) {
  return p.a.vista === 'resultados' ? <Resultados {...p} /> : <Votacion {...p} />;
}

// ---------------------------------------------------------------------------
// Votación abierta: QR + participantes + contador de votos en vivo
// ---------------------------------------------------------------------------

function Votacion({ a, logo, token, slug }: { a: Act; logo: string | null; token: string; slug: string }) {
  const [pulso, setPulso] = useState(0);
  const previo = useRef(a.totalVotos);
  useEffect(() => {
    if (a.totalVotos !== previo.current) setPulso((n) => n + 1);
    previo.current = a.totalVotos;
  }, [a.totalVotos]);

  const muchos = a.participantes.length > 8;
  return (
    <div className="grid h-full grid-cols-[1fr_600px] items-center gap-20 px-28">
      <div className="anim-entrar min-w-0">
        <Marca logo={logo} tamaño="lg" izquierda />
        <p className="mt-10 text-[30px] font-bold uppercase tracking-[0.3em] text-oro-claro">{a.abierta ? 'Votación abierta' : 'Votación cerrada'}</p>
        <h1 className="font-display texto-oro mt-3 text-[96px] font-bold leading-[1.02]">{a.nombre}</h1>
        {a.premio && <p className="mt-5 text-[40px] font-semibold text-white">🏆 {a.premio}</p>}
        <div className={`mt-10 grid gap-3 ${muchos ? 'grid-cols-3' : 'grid-cols-2'}`}>
          {a.participantes.slice(0, 15).map((o, i) => (
            <div
              key={i}
              className="anim-entrar truncate rounded-2xl border border-white/15 bg-white/[0.07] px-6 py-3.5 backdrop-blur"
              style={{ animationDelay: `${0.1 + i * 0.05}s` }}
            >
              <span className={`font-semibold text-white ${muchos ? 'text-[26px]' : 'text-[32px]'}`}>{o.nombre}</span>
            </div>
          ))}
        </div>
        {a.participantes.length > 15 && <p className="mt-3 text-[24px] text-white/60">y {a.participantes.length - 15} más…</p>}
      </div>
      <div className="anim-entrar flex flex-col items-center" style={{ animationDelay: '0.15s' }}>
        <div className="rounded-[44px] bg-white p-9 text-center shadow-[0_30px_120px_rgba(0,0,0,0.45)]">
          <img src={`/api/pantalla/${token}/qr?tipo=votar&s=${slug}`} alt="Código QR para votar" className="h-[480px] w-[480px]" />
          <p className="mt-3 text-[28px] font-bold uppercase tracking-[0.25em] text-esm-900">{a.abierta ? 'Escanea y vota' : 'Votación cerrada'}</p>
        </div>
        <div className="mt-10 flex items-center gap-6 rounded-full border border-white/15 bg-white/[0.07] px-10 py-4 backdrop-blur">
          <span key={pulso} className="font-display text-[72px] font-bold leading-none tabular-nums text-oro-claro" style={{ animation: pulso ? 'latido 0.5s ease-out' : undefined }}>
            {a.totalVotos}
          </span>
          <span className="text-[28px] font-semibold uppercase tracking-[0.2em] text-white/75">voto{a.totalVotos === 1 ? '' : 's'}</span>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Resultados: de la última posición a la primera, con suspenso para el ganador
// ---------------------------------------------------------------------------

const INTRO = 3800;
const PASO = 2800;
const SUSPENSO = 3600;
const MAX_FILAS = 8;

type Paso = { indices: number[]; dur: number };

function pasosRevelacion(pos: Act['posiciones']): { pasos: Paso[]; ganadores: number[] } {
  const ganadores = pos.map((x, i) => (x.posicion === 1 ? i : -1)).filter((i) => i >= 0);
  // El resto, de peor a mejor. Solo se muestran las primeras MAX_FILAS posiciones.
  const resto = pos
    .map((_, i) => i)
    .filter((i) => !ganadores.includes(i) && i < MAX_FILAS)
    .reverse();
  const pasos: Paso[] = [];
  // Si hay muchos, los de abajo aparecen juntos; los dos mejores (después del 1.º) uno por uno
  if (resto.length > 2) pasos.push({ indices: resto.slice(0, resto.length - 2), dur: PASO });
  for (const i of resto.slice(Math.max(0, resto.length - 2))) pasos.push({ indices: [i], dur: PASO });
  return { pasos, ganadores };
}

type FaseRes = { etapa: 'intro' | 'lista' | 'suspenso' | 'final'; visibles: Set<number>; t: number };

function Resultados({ a, tema, logo, desfase, sonido, confeti }: { a: Act; tema: Tema; logo: string | null; desfase: number; sonido: Sonido | null; confeti: () => void }) {
  const { pasos, ganadores } = useMemo(() => pasosRevelacion(a.posiciones), [a.posiciones]);
  const tLista = INTRO + pasos.reduce((s, x) => s + x.dur, 0);
  const tFinal = tLista + SUSPENSO;

  const calcular = (t: number): FaseRes => {
    if (t < INTRO) return { etapa: 'intro', visibles: new Set(), t };
    if (t >= tFinal) return { etapa: 'final', visibles: new Set(a.posiciones.map((_, i) => i)), t };
    const visibles = new Set<number>();
    let acc = INTRO;
    for (const p of pasos) {
      if (t < acc) break;
      p.indices.forEach((i) => visibles.add(i));
      acc += p.dur;
    }
    return { etapa: t < tLista ? 'lista' : 'suspenso', visibles, t };
  };

  const [f, setF] = useState<FaseRes>(() => calcular(Date.now() + desfase - a.desdeMs));

  // Línea de tiempo calculada desde la hora del servidor: si se recarga, continúa en el mismo punto
  useLayoutEffect(() => {
    const inicio = a.desdeMs;
    const t0 = Date.now() + desfase - inicio;
    const yaTerminado = t0 >= tFinal + 1500;
    setF(calcular(t0));
    if (yaTerminado) return;
    let ultimoPaso = -1;
    let etapaPrevia = '';
    let ultimoLatido = 0;
    const id = setInterval(() => {
      const t = Date.now() + desfase - inicio;
      const nf = calcular(t);
      setF(nf);
      // Sonidos según el momento
      let acc = INTRO;
      let paso = -1;
      pasos.forEach((p, i) => {
        if (t >= acc) paso = i;
        acc += p.dur;
      });
      if (nf.etapa === 'lista' && paso !== ultimoPaso) {
        ultimoPaso = paso;
        sonido?.cuenta(paso === pasos.length - 1 ? 1 : 2);
      }
      if (nf.etapa !== etapaPrevia) {
        if (nf.etapa === 'suspenso') sonido?.redoble(SUSPENSO / 1000, 0.3);
        if (nf.etapa === 'final' && etapaPrevia) {
          sonido?.platillo();
          sonido?.fanfarria();
          confeti();
        }
        etapaPrevia = nf.etapa;
      }
      if (nf.etapa === 'suspenso' && t - ultimoLatido > 700) {
        ultimoLatido = t;
        sonido?.latido();
      }
      if (nf.etapa === 'final') clearInterval(id);
    }, 100);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [a.desdeMs, a.id]);

  const total = a.totalVotos;
  const maxPct = Math.max(1, ...a.posiciones.map((x) => x.porcentaje));
  const filas = a.posiciones.slice(0, Math.max(MAX_FILAS, ganadores.length));
  const nombresGanadores = ganadores.map((i) => a.posiciones[i]);
  const empate = nombresGanadores.length > 1;

  // ---- Introducción: nombre de la actividad y total de votos contando ----
  if (f.etapa === 'intro') {
    const k = Math.min(1, f.t / (INTRO - 800));
    const contados = Math.round(total * (1 - Math.pow(1 - k, 3)));
    return (
      <div className="flex h-full flex-col items-center justify-center text-center">
        <Marca logo={logo} tamaño="lg" />
        <p className="anim-entrar mt-12 text-[40px] font-bold uppercase tracking-[0.35em] text-oro-claro">Resultados</p>
        <h1 className="font-display texto-oro anim-entrar mt-4 max-w-[1700px] text-[120px] font-bold leading-[1.02]">{a.nombre}</h1>
        {a.premio && <p className="anim-entrar mt-6 text-[44px] font-semibold text-white">🏆 {a.premio}</p>}
        <div className="anim-entrar mt-14 rounded-[40px] border border-white/15 bg-white/[0.07] px-16 py-7 backdrop-blur" style={{ animationDelay: '0.3s' }}>
          <span className="font-display text-[110px] font-bold leading-none tabular-nums text-white">{contados}</span>
          <span className="ml-6 text-[36px] font-semibold uppercase tracking-[0.2em] text-white/70">personas votaron</span>
        </div>
      </div>
    );
  }

  const final = f.etapa === 'final';
  const suspenso = f.etapa === 'suspenso';

  return (
    <div className="relative flex h-full flex-col px-28 pb-16 pt-14">
      {suspenso && (
        <div className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(circle at 50% 30%, transparent 20%, rgba(0,0,0,0.7) 75%)' }} />
      )}
      <div className="relative flex items-center justify-between">
        <div className="min-w-0">
          <p className="text-[26px] font-bold uppercase tracking-[0.3em] text-oro-claro">Resultados</p>
          <h1 className="font-display mt-1 truncate text-[64px] font-bold leading-tight text-white">{a.nombre}</h1>
        </div>
        <div className="shrink-0 rounded-3xl border border-white/15 bg-white/[0.07] px-8 py-4 text-center backdrop-blur">
          <div className="font-display text-[56px] font-bold leading-none tabular-nums text-oro-claro">{total}</div>
          <div className="mt-1 text-[18px] font-semibold uppercase tracking-[0.2em] text-white/60">votos</div>
        </div>
      </div>

      {/* Primer lugar */}
      <div className="relative mt-8 flex h-[250px] items-center justify-center">
        {final ? (
          <div className="anim-entrar relative w-full overflow-hidden rounded-[44px] border-2 border-oro/70 bg-gradient-to-r from-oro/25 via-white/[0.08] to-oro/25 px-14 py-8 text-center shadow-[0_0_140px_rgba(212,175,55,0.45)]">
            <div
              className="absolute left-1/2 top-1/2 h-[1800px] w-[1800px] opacity-25"
              style={{
                background: `repeating-conic-gradient(from 0deg, ${tema.colorAcento}66 0deg 6deg, transparent 6deg 18deg)`,
                maskImage: 'radial-gradient(circle, black 0%, transparent 55%)',
                WebkitMaskImage: 'radial-gradient(circle, black 0%, transparent 55%)',
                animation: 'rayos 40s linear infinite',
              }}
            />
            <p className="relative text-[30px] font-bold uppercase tracking-[0.3em] text-oro-claro">{empate ? '¡Empate en el primer lugar!' : '🏆 Primer lugar'}</p>
            <p className={`font-display relative mt-2 font-extrabold leading-[1.05] text-white ${empate ? 'text-[72px]' : 'text-[104px]'}`}>
              {nombresGanadores.map((g) => g.nombre).join(' · ')}
            </p>
            <p className="relative mt-2 text-[32px] font-semibold text-oro-claro">
              {nombresGanadores[0].votos} voto{nombresGanadores[0].votos === 1 ? '' : 's'} · {nombresGanadores[0].porcentaje} %
            </p>
          </div>
        ) : suspenso ? (
          <div className="text-center">
            <p className="text-[52px] font-semibold uppercase tracking-[0.3em] text-oro-claro">Y el primer lugar es…</p>
            <span className="font-display texto-oro anim-latido mt-2 inline-block text-[140px] font-bold leading-none" style={{ animationDuration: '0.7s' }}>
              ?
            </span>
          </div>
        ) : (
          <div className="flex h-full w-full items-center justify-center rounded-[44px] border-2 border-dashed border-white/20">
            <span className="text-[44px] font-semibold uppercase tracking-[0.3em] text-white/40">🏆 Primer lugar · ???</span>
          </div>
        )}
      </div>

      {/* Tabla de posiciones */}
      <div className="relative mt-8 flex flex-1 flex-col justify-start gap-3">
        {filas.map((x, i) => {
          if (x.posicion === 1) return null;
          const visible = f.visibles.has(i);
          return (
            <div
              key={i}
              className={`flex h-[64px] items-center gap-6 rounded-2xl border px-6 transition-all duration-700 ${
                visible ? 'border-white/15 bg-white/[0.08] opacity-100' : 'border-white/5 bg-white/[0.02] opacity-40'
              }`}
              style={{ transform: visible ? 'none' : 'translateX(-20px)' }}
            >
              <span className={`w-[90px] shrink-0 text-[34px] font-bold tabular-nums ${x.posicion === 2 ? 'text-[#D8DEE6]' : x.posicion === 3 ? 'text-[#E0A36B]' : 'text-white/70'}`}>
                {x.posicion}.º
              </span>
              <span className="w-[560px] shrink-0 truncate text-[34px] font-semibold text-white">{visible ? x.nombre : '· · ·'}</span>
              <div className="relative h-[22px] flex-1 overflow-hidden rounded-full bg-white/10">
                <div
                  className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-[1600ms] ease-out"
                  style={{ width: visible ? `${(x.porcentaje / maxPct) * 100}%` : '0%', background: `linear-gradient(90deg, ${tema.colorPrimario}, ${tema.colorAcento})` }}
                />
              </div>
              <span className="w-[230px] shrink-0 text-right text-[30px] font-semibold tabular-nums text-white/85">
                {visible ? `${x.votos} · ${x.porcentaje} %` : ''}
              </span>
            </div>
          );
        })}
        {a.posiciones.length > filas.length && final && (
          <p className="text-center text-[24px] text-white/50">y {a.posiciones.length - filas.length} participantes más</p>
        )}
      </div>
    </div>
  );
}
