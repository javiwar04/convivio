'use client';
import { useId, useMemo } from 'react';

/** Número pseudoaleatorio determinista (evita diferencias entre servidor y navegador). */
function rnd(i: number, s: number) {
  const x = Math.sin(i * 12.9898 + s * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Fondo festivo: degradado cálido, luces desenfocadas (bokeh), partículas doradas que suben
 * y, con decoración navideña, copos suaves que caen.
 */
export function FondoFestivo({
  fondo = '#04261E',
  primario = '#0F6B52',
  acento = '#D4AF37',
  detalle = '#B3202A',
  decoracion = 'navidad',
  imagen,
  particulas = 40,
}: {
  fondo?: string;
  primario?: string;
  acento?: string;
  detalle?: string;
  decoracion?: 'navidad' | 'elegante' | 'ninguna';
  imagen?: string | null;
  particulas?: number;
}) {
  const chispas = useMemo(
    () =>
      Array.from({ length: particulas }, (_, i) => ({
        left: rnd(i, 1) * 100,
        size: 2 + rnd(i, 2) * 5,
        dur: 9 + rnd(i, 3) * 14,
        delay: -rnd(i, 4) * 20,
        dx: (rnd(i, 5) - 0.5) * 120,
        o: 0.35 + rnd(i, 6) * 0.6,
      })),
    [particulas],
  );
  const copos = useMemo(
    () =>
      Array.from({ length: decoracion === 'navidad' ? 28 : 0 }, (_, i) => ({
        left: rnd(i, 7) * 100,
        size: 3 + rnd(i, 8) * 5,
        dur: 12 + rnd(i, 9) * 14,
        delay: -rnd(i, 10) * 25,
        dx: (rnd(i, 11) - 0.5) * 80,
      })),
    [decoracion],
  );
  const luces = useMemo(
    () =>
      Array.from({ length: 9 }, (_, i) => ({
        left: rnd(i, 12) * 100,
        top: rnd(i, 13) * 100,
        size: 120 + rnd(i, 14) * 260,
        color: i % 3 === 0 ? acento : i % 3 === 1 ? primario : decoracion === 'navidad' ? detalle : acento,
        dur: 5 + rnd(i, 15) * 6,
        delay: -rnd(i, 16) * 6,
      })),
    [acento, primario, detalle, decoracion],
  );

  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden" style={{ background: fondo }}>
      {imagen ? (
        <div className="absolute inset-0 bg-cover bg-center" style={{ backgroundImage: `url(${imagen})` }} />
      ) : null}
      <div
        className="absolute inset-0"
        style={{
          background: imagen
            ? `linear-gradient(180deg, ${fondo}cc 0%, ${fondo}99 45%, ${fondo}ee 100%)`
            : `radial-gradient(ellipse 80% 60% at 50% 0%, ${primario}66 0%, transparent 70%),
               radial-gradient(ellipse 60% 50% at 50% 110%, ${acento}26 0%, transparent 70%),
               radial-gradient(ellipse at center, ${primario}33 0%, ${fondo} 75%)`,
        }}
      />
      {luces.map((l, i) => (
        <span
          key={`l${i}`}
          className="absolute rounded-full"
          style={{
            left: `${l.left}%`,
            top: `${l.top}%`,
            width: l.size,
            height: l.size,
            background: `radial-gradient(circle, ${l.color}40 0%, transparent 70%)`,
            filter: 'blur(8px)',
            transform: 'translate(-50%, -50%)',
            animation: `respirar ${l.dur}s ease-in-out ${l.delay}s infinite`,
          }}
        />
      ))}
      {decoracion !== 'ninguna' &&
        chispas.map((c, i) => (
          <span
            key={`c${i}`}
            className="absolute bottom-[-20px] rounded-full"
            style={
              {
                left: `${c.left}%`,
                width: c.size,
                height: c.size,
                background: acento,
                boxShadow: `0 0 ${c.size * 3}px ${acento}`,
                animation: `flotar ${c.dur}s linear ${c.delay}s infinite`,
                '--dx': `${c.dx}px`,
                '--o': c.o,
              } as React.CSSProperties
            }
          />
        ))}
      {copos.map((c, i) => (
        <span
          key={`s${i}`}
          className="absolute top-0 rounded-full bg-white/70"
          style={
            {
              left: `${c.left}%`,
              width: c.size,
              height: c.size,
              filter: 'blur(0.5px)',
              animation: `caer ${c.dur}s linear ${c.delay}s infinite`,
              '--dx': `${c.dx}px`,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}

/** Caja de regalo elegante en SVG. */
export function CajaRegalo({
  caja = '#0F6B52',
  lazo = '#D4AF37',
  className = '',
  style,
}: {
  caja?: string;
  lazo?: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  return (
    <svg viewBox="0 0 120 120" className={className} style={style} aria-hidden>
      <defs>
        <linearGradient id={`g${uid}`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={caja} stopOpacity="1" />
          <stop offset="1" stopColor="#000" stopOpacity="0.35" />
        </linearGradient>
        <linearGradient id={`l${uid}`} x1="0" x2="1">
          <stop offset="0" stopColor="#fff6d5" />
          <stop offset="0.5" stopColor={lazo} />
          <stop offset="1" stopColor="#9c7b22" />
        </linearGradient>
      </defs>
      <rect x="18" y="52" width="84" height="58" rx="4" fill={caja} />
      <rect x="18" y="52" width="84" height="58" rx="4" fill={`url(#g${uid})`} opacity="0.5" />
      <rect x="12" y="40" width="96" height="18" rx="4" fill={caja} />
      <rect x="12" y="40" width="96" height="18" rx="4" fill="#fff" opacity="0.08" />
      <rect x="53" y="40" width="14" height="70" fill={`url(#l${uid})`} />
      <path d="M60 40 C 40 18, 22 28, 34 40 Z" fill={`url(#l${uid})`} />
      <path d="M60 40 C 80 18, 98 28, 86 40 Z" fill={`url(#l${uid})`} />
      <circle cx="60" cy="40" r="6" fill={lazo} />
    </svg>
  );
}

/** Logo del evento (imagen personalizada) o marca tipográfica "Hoteles de Petén". */
export function Marca({ logo, claro = true, tamaño = 'md' }: { logo?: string | null; claro?: boolean; tamaño?: 'sm' | 'md' | 'lg' | 'xl' }) {
  const h = { sm: 'h-9', md: 'h-12', lg: 'h-20', xl: 'h-28' }[tamaño];
  if (logo) return <img src={logo} alt="Logo" className={`${h} w-auto object-contain drop-shadow`} />;
  const t = { sm: 'text-base', md: 'text-xl', lg: 'text-3xl', xl: 'text-5xl' }[tamaño];
  return (
    <div className={`text-center leading-none ${claro ? 'text-white' : 'text-esm-900'}`}>
      <div className={`font-display font-semibold tracking-wide ${t}`}>Hoteles de Petén</div>
      <div className="mx-auto mt-1.5 h-px w-2/3 bg-gradient-to-r from-transparent via-oro to-transparent" />
    </div>
  );
}
