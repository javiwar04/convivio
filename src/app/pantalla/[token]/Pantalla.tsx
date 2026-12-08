'use client';
import confetti from 'canvas-confetti';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { api, useTiempoReal } from '@/components/cliente';
import { CajaRegalo, FondoFestivo, Marca } from '@/components/Decoracion';
import type { EstadoPantalla } from '@/lib/eventos';
import { Sonido } from './sonido';

type Fase = 'espera' | 'cuenta' | 'girando' | 'ganador';
const ANCHO = 1920;
const ALTO = 1080;
const PASO_CUENTA = 650; // ms por número de la cuenta regresiva

export default function Pantalla({ token }: { token: string }) {
  const [d, setD] = useState<EstadoPantalla | null>(null);
  const [error, setError] = useState<string | null>(null);
  const desfase = useRef(0); // diferencia entre el reloj del servidor y el del navegador
  const [escala, setEscala] = useState(1);
  const [fase, setFase] = useState<Fase>('espera');
  const [cuenta, setCuenta] = useState(3);
  const [nombreGiro, setNombreGiro] = useState('');
  const mostradoId = useRef<number | null>(null);
  const animando = useRef(false);
  const sonido = useRef<Sonido | null>(null);
  const [audioListo, setAudioListo] = useState(false);
  const [controles, setControles] = useState(true);
  const musica = useRef<HTMLAudioElement | null>(null);

  const cargar = useCallback(async () => {
    try {
      const t0 = Date.now();
      const r = await api<EstadoPantalla>(`/api/pantalla/${token}`);
      desfase.current = r.ahora - (t0 + Date.now()) / 2;
      setD(r);
      setError(null);
    } catch (e) {
      if ((e as { status?: number }).status === 404) setError('Pantalla no encontrada');
    }
  }, [token]);

  const conexion = useTiempoReal(`/api/pantalla/${token}/stream`, cargar, 15_000);

  // Escalar el escenario 16:9 para que llene cualquier televisor o proyector
  useLayoutEffect(() => {
    const f = () => setEscala(Math.min(window.innerWidth / ANCHO, window.innerHeight / ALTO));
    f();
    window.addEventListener('resize', f);
    return () => window.removeEventListener('resize', f);
  }, []);

  // Ocultar botones flotantes cuando no se mueve el ratón
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const mover = () => {
      setControles(true);
      clearTimeout(t);
      t = setTimeout(() => setControles(false), 3500);
    };
    mover();
    window.addEventListener('mousemove', mover);
    window.addEventListener('touchstart', mover);
    return () => {
      clearTimeout(t);
      window.removeEventListener('mousemove', mover);
      window.removeEventListener('touchstart', mover);
    };
  }, []);

  useEffect(() => {
    sonido.current = new Sonido();
  }, []);

  const tema = d?.evento.tema;
  useEffect(() => {
    if (!sonido.current || !tema) return;
    sonido.current.activo = tema.sonido;
    sonido.current.volumen = tema.volumen;
  }, [tema]);

  // Música de fondo opcional (se baja durante el sorteo)
  useEffect(() => {
    const a = musica.current;
    if (!a) return;
    const debe = !!(tema?.musica && d?.evento.musica && audioListo);
    if (!debe) {
      a.pause();
      return;
    }
    a.volume = (tema?.volumen ?? 0.7) * (fase === 'espera' ? 0.45 : fase === 'ganador' ? 0.25 : 0.08);
    if (a.paused) a.play().catch(() => {});
  }, [tema, d?.evento.musica, audioListo, fase]);

  const lanzarConfeti = useCallback(() => {
    const colores = [tema?.colorAcento ?? '#D4AF37', '#FFFFFF', tema?.colorDetalle ?? '#B3202A', tema?.colorPrimario ?? '#0F6B52', '#F1D98A'];
    const fin = Date.now() + 3500;
    confetti({ particleCount: 220, spread: 110, startVelocity: 55, origin: { y: 0.55 }, colors: colores, scalar: 1.3 });
    const cuadro = () => {
      confetti({ particleCount: 7, angle: 60, spread: 60, origin: { x: 0, y: 0.7 }, colors: colores, scalar: 1.2 });
      confetti({ particleCount: 7, angle: 120, spread: 60, origin: { x: 1, y: 0.7 }, colors: colores, scalar: 1.2 });
      if (Date.now() < fin) requestAnimationFrame(cuadro);
    };
    cuadro();
    setTimeout(() => confetti({ particleCount: 160, spread: 160, startVelocity: 35, origin: { y: 0.3 }, colors: colores, shapes: ['star'], scalar: 1.4 }), 900);
  }, [tema]);

  // Animación de sorteo: SOLO visual. El ganador ya fue elegido y guardado por el servidor.
  useEffect(() => {
    if (!d) return;
    const g = d.ganador;
    if (!g) {
      if (!animando.current) {
        mostradoId.current = null;
        setFase('espera');
      }
      return;
    }
    if (mostradoId.current === g.sorteoId) return;
    mostradoId.current = g.sorteoId;

    const duracion = (d.evento.tema.duracionAnimacion ?? 5) * 1000;
    const transcurrido = Date.now() + desfase.current - g.creadoMs;
    if (transcurrido >= duracion + 1500) {
      // Al recargar la página: mostrar directamente al ganador
      setFase('ganador');
      return;
    }
    animando.current = true;
    const nombres = d.nombresAnimacion.length ? d.nombresAnimacion : ['· · ·'];
    const inicio = performance.now() - Math.max(0, transcurrido);
    const tCuenta = PASO_CUENTA * 3;
    let ultimoCambio = 0;
    let ultimaCuenta = -1;
    let raf = 0;
    let redobleIniciado = false;
    let i = Math.floor(Math.random() * nombres.length);

    const cuadro = (ahora: number) => {
      const t = ahora - inicio;
      if (t < tCuenta) {
        const n = 3 - Math.floor(t / PASO_CUENTA);
        if (n !== ultimaCuenta) {
          ultimaCuenta = n;
          setFase('cuenta');
          setCuenta(n);
          sonido.current?.cuenta(n);
        }
      } else if (t < Math.max(duracion, tCuenta + 1500)) {
        const total = Math.max(duracion, tCuenta + 1500) - tCuenta;
        const p = (t - tCuenta) / total;
        if (!redobleIniciado) {
          redobleIniciado = true;
          setFase('girando');
          sonido.current?.redoble(total / 1000);
        }
        const intervalo = 45 + Math.pow(p, 2.2) * 380; // se va frenando
        if (ahora - ultimoCambio > intervalo) {
          ultimoCambio = ahora;
          i = (i + 1 + Math.floor(Math.random() * 3)) % nombres.length;
          setNombreGiro(nombres[i]);
          sonido.current?.tic(p);
        }
      } else {
        animando.current = false;
        setFase('ganador');
        sonido.current?.fanfarria();
        lanzarConfeti();
        return;
      }
      raf = requestAnimationFrame(cuadro);
    };
    raf = requestAnimationFrame(cuadro);
    return () => {
      cancelAnimationFrame(raf);
      animando.current = false;
    };
    // Solo debe reaccionar a un nuevo sorteo
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d?.ganador?.sorteoId, d === null]);

  const pantallaCompleta = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen?.();
  };
  const activarSonido = () => {
    const ok = sonido.current?.desbloquear();
    setAudioListo(!!ok);
    musica.current?.play().catch(() => {});
  };

  if (error)
    return (
      <div className="flex min-h-dvh items-center justify-center bg-esm-950 text-2xl text-white/70">{error}</div>
    );

  const ev = d?.evento;
  return (
    <div className="fixed inset-0 overflow-hidden bg-esm-950 text-white" style={{ cursor: controles ? 'default' : 'none' }}>
      <FondoFestivo
        fondo={tema?.colorFondo}
        primario={tema?.colorPrimario}
        acento={tema?.colorAcento}
        detalle={tema?.colorDetalle}
        decoracion={tema?.decoracion ?? 'navidad'}
        imagen={ev?.fondo}
        particulas={55}
      />
      <div
        className="absolute left-1/2 top-1/2"
        style={{ width: ANCHO, height: ALTO, transform: `translate(-50%, -50%) scale(${escala})`, transformOrigin: 'center' }}
      >
        {!d ? (
          <div className="flex h-full items-center justify-center">
            <div className="h-20 w-20 animate-spin rounded-full border-8 border-white/15 border-t-oro" />
          </div>
        ) : (
          <Escenario d={d} fase={fase} cuenta={cuenta} nombreGiro={nombreGiro} token={token} />
        )}
      </div>

      {ev?.musica && <audio ref={musica} src={ev.musica} loop preload="auto" />}

      <div
        className={`absolute right-5 top-5 flex gap-2 transition-opacity duration-500 ${controles || !audioListo ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
      >
        {!audioListo && tema?.sonido && (
          <button onClick={activarSonido} className="rounded-full border border-white/20 bg-black/40 px-4 py-2 text-sm font-semibold backdrop-blur hover:bg-black/60">
            🔊 Activar sonido
          </button>
        )}
        <button onClick={pantallaCompleta} className="rounded-full border border-white/20 bg-black/40 px-4 py-2 text-sm font-semibold backdrop-blur hover:bg-black/60">
          ⛶ Pantalla completa
        </button>
      </div>
      {conexion === 'reconectando' && (
        <div className="absolute bottom-4 right-4 flex items-center gap-2 rounded-full bg-black/50 px-3 py-1.5 text-xs text-white/80">
          <span className="h-2 w-2 animate-pulse rounded-full bg-amber-400" /> Reconectando…
        </div>
      )}
    </div>
  );
}

function Contador({ valor, etiqueta }: { valor: number; etiqueta: string }) {
  return (
    <div className="min-w-[260px] rounded-3xl border border-white/15 bg-white/[0.07] px-10 py-6 text-center backdrop-blur-md">
      <div className="font-display text-[88px] font-bold leading-none tabular-nums text-oro-claro">{valor}</div>
      <div className="mt-2 text-[22px] font-semibold uppercase tracking-[0.2em] text-white/70">{etiqueta}</div>
    </div>
  );
}

function Escenario({ d, fase, cuenta, nombreGiro, token }: { d: EstadoPantalla; fase: Fase; cuenta: number; nombreGiro: string; token: string }) {
  const ev = d.evento;
  const t = ev.tema;

  if (fase === 'cuenta')
    return (
      <div className="flex h-full flex-col items-center justify-center">
        <p className="text-[40px] font-semibold uppercase tracking-[0.35em] text-white/80">Sorteo #{d.ganador?.numero}</p>
        <div key={cuenta} className="font-display texto-oro mt-6 text-[360px] font-bold leading-none" style={{ animation: `cuenta ${PASO_CUENTA}ms ease-out both` }}>
          {cuenta}
        </div>
      </div>
    );

  if (fase === 'girando')
    return (
      <div className="flex h-full flex-col items-center justify-center">
        <p className="text-[40px] font-semibold uppercase tracking-[0.35em] text-white/80">Y el ganador es…</p>
        <div className="relative mt-12 flex h-[260px] w-[1500px] items-center justify-center overflow-hidden rounded-[48px] border-2 border-oro/50 bg-black/30 shadow-[0_0_120px_rgba(212,175,55,0.35)] backdrop-blur">
          <div className="absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-black/50 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/50 to-transparent" />
          <span className="font-display px-10 text-center text-[120px] font-bold leading-none text-white" style={{ filter: 'blur(0.3px)' }}>
            {nombreGiro}
          </span>
        </div>
        <div className="mt-14 flex gap-8">
          {[0, 1, 2].map((i) => (
            <CajaRegalo key={i} className="h-28 w-28 anim-latido" caja={i === 1 ? t.colorDetalle : t.colorPrimario} lazo={t.colorAcento} style={{ animationDelay: `${i * 0.25}s`, animationDuration: '0.6s' }} />
          ))}
        </div>
      </div>
    );

  if (fase === 'ganador' && d.ganador)
    return (
      <div className="relative flex h-full flex-col items-center justify-center text-center">
        <div
          className="absolute left-1/2 top-1/2 h-[2200px] w-[2200px] opacity-30"
          style={{
            background: `repeating-conic-gradient(from 0deg, ${t.colorAcento}55 0deg 6deg, transparent 6deg 18deg)`,
            maskImage: 'radial-gradient(circle, black 0%, transparent 60%)',
            WebkitMaskImage: 'radial-gradient(circle, black 0%, transparent 60%)',
            animation: 'rayos 40s linear infinite',
          }}
        />
        <div className="relative anim-entrar">
          <Marca logo={ev.logo} tamaño="xl" />
          <h1 className="font-display texto-oro mt-8 text-[124px] font-extrabold leading-none tracking-tight drop-shadow-[0_6px_30px_rgba(212,175,55,0.35)]">
            {t.tituloGanador}
          </h1>
          <div className="mx-auto mt-14 max-w-[1700px] rounded-[48px] border-2 border-oro/60 bg-white/[0.08] px-20 py-12 shadow-[0_0_140px_rgba(212,175,55,0.35)] backdrop-blur-md">
            <p className="font-display text-[118px] font-bold leading-[1.05] text-white">{d.ganador.nombre}</p>
            {d.ganador.establecimiento && <p className="mt-6 text-[56px] font-semibold text-oro-claro">{d.ganador.establecimiento}</p>}
            {d.ganador.departamento && <p className="mt-2 text-[38px] text-white/70">{d.ganador.departamento}</p>}
          </div>
          <p className="mt-14 text-[54px] font-semibold text-white">{t.mensajeGanador}</p>
          <p className="mt-4 text-[26px] uppercase tracking-[0.3em] text-white/50">Ganador #{d.ganador.numero}</p>
        </div>
      </div>
    );

  // ---- Pantallas de espera según el estado del evento ----
  const cabecera = (
    <div className="flex flex-col items-center text-center">
      <Marca logo={ev.logo} tamaño="xl" />
      <h1 className="font-display texto-oro mt-8 text-[96px] font-bold leading-[1.05]">{ev.nombre}</h1>
    </div>
  );

  if (ev.estado === 'inscripcion_abierta')
    return (
      <div className="grid h-full grid-cols-[1fr_640px] items-center gap-20 px-28">
        <div className="anim-entrar">
          <Marca logo={ev.logo} tamaño="xl" izquierda />
          <h1 className="font-display texto-oro mt-10 text-[92px] font-bold leading-[1.02]">{ev.nombre}</h1>
          <p className="mt-8 text-[46px] font-semibold leading-tight text-white">
            Escanea el código con tu celular
            <br />
            <span className="text-oro-claro">y participa en la rifa</span>
          </p>
          <div className="mt-14 flex gap-8">
            <Contador valor={d.contadores.registrados} etiqueta="Participantes" />
          </div>
        </div>
        <div className="anim-entrar rounded-[44px] bg-white p-10 text-center shadow-[0_30px_120px_rgba(0,0,0,0.45)]" style={{ animationDelay: '0.15s' }}>
          <img src={`/api/pantalla/${token}/qr?s=${ev.slug}`} alt="Código QR de registro" className="h-[540px] w-[540px]" />
          <p className="mt-4 text-[26px] font-bold uppercase tracking-[0.25em] text-esm-900">Regístrate aquí</p>
        </div>
      </div>
    );

  if (ev.estado === 'configurado')
    return (
      <div className="flex h-full flex-col items-center justify-center anim-entrar">
        {cabecera}
        <p className="mt-10 text-[48px] text-white/85">Muy pronto comenzamos</p>
        <Regalos t={t} />
      </div>
    );

  if (ev.estado === 'finalizado')
    return (
      <div className="flex h-full flex-col items-center justify-center anim-entrar">
        {cabecera}
        <p className="mt-10 text-[64px] font-semibold text-white">¡Gracias por participar!</p>
        <div className="mt-14 flex gap-10">
          <Contador valor={d.contadores.registrados} etiqueta="Participantes" />
          <Contador valor={d.contadores.ganadores} etiqueta="Ganadores" />
        </div>
      </div>
    );

  return (
    <div className="flex h-full flex-col items-center justify-center anim-entrar">
      {cabecera}
      <p className="mt-8 text-[52px] font-semibold text-white">{t.mensajeEspera}</p>
      <div className="mt-14 flex gap-10">
        <Contador valor={d.contadores.registrados} etiqueta="Participantes" />
        <Contador valor={d.contadores.ganadores} etiqueta="Ganadores" />
      </div>
      <Regalos t={t} />
    </div>
  );
}

function Regalos({ t }: { t: EstadoPantalla['evento']['tema'] }) {
  const colores = [t.colorPrimario, t.colorDetalle, '#F4EFE3', t.colorPrimario, t.colorDetalle];
  return (
    <div className="mt-16 flex items-end gap-10">
      {colores.map((c, i) => (
        <CajaRegalo
          key={i}
          caja={c}
          lazo={t.colorAcento}
          className="anim-balanceo"
          style={{ width: i === 2 ? 150 : i % 2 ? 120 : 100, height: i === 2 ? 150 : i % 2 ? 120 : 100, animationDelay: `${i * 0.4}s` }}
        />
      ))}
    </div>
  );
}
