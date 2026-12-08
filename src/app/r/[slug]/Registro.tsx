'use client';
import { useEffect, useState } from 'react';
import { api } from '@/components/cliente';
import { CajaRegalo, FondoFestivo, Marca } from '@/components/Decoracion';
import { iniciales } from '@/lib/texto';

type Opcion = { id: number; nombre: string };
type Info = {
  evento: {
    nombre: string;
    fecha: string | null;
    ubicacion: string;
    estado: string;
    modo: 'libre' | 'validado';
    demo: boolean;
    logo: string | null;
    tema: {
      colorPrimario: string;
      colorFondo: string;
      colorAcento: string;
      colorDetalle: string;
      decoracion: 'navidad' | 'elegante' | 'ninguna';
      tituloConfirmacion: string;
      mensajeConfirmacion: string;
    };
  };
  establecimientos: Opcion[];
  departamentos: Opcion[];
  misRegistros: { nombres: string; apellidos: string }[];
  ft: string;
};

function fechaLarga(f: string | null) {
  if (!f) return '';
  const [y, m, d] = f.split('-').map(Number);
  const t = new Date(y, m - 1, d).toLocaleDateString('es-GT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  return t.charAt(0).toUpperCase() + t.slice(1);
}

export default function Registro({ slug }: { slug: string }) {
  const [info, setInfo] = useState<Info | null>(null);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [listo, setListo] = useState<{ nombres: string; apellidos: string; ya: boolean } | null>(null);
  const [otra, setOtra] = useState(false);

  const cargar = () =>
    api<Info>(`/api/publico/${slug}`)
      .then((d) => {
        setInfo(d);
        setErrorCarga(null);
      })
      .catch((e) => setErrorCarga(e.message));

  useEffect(() => {
    cargar();
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') api<Info>(`/api/publico/${slug}`).then((d) => setInfo((v) => (v ? { ...v, evento: d.evento, ft: v.ft } : d))).catch(() => {});
    }, 30_000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  const tema = info?.evento.tema;
  return (
    <main className="relative min-h-dvh overflow-hidden text-white">
      <FondoFestivo
        fondo={tema?.colorFondo}
        primario={tema?.colorPrimario}
        acento={tema?.colorAcento}
        detalle={tema?.colorDetalle}
        decoracion={tema?.decoracion ?? 'navidad'}
        particulas={18}
      />
      <div className="relative mx-auto flex min-h-dvh max-w-md flex-col px-5 pb-10 pt-8">
        <header className="mb-6 flex flex-col items-center text-center">
          <Marca logo={info?.evento.logo} tamaño="md" />
          {info && (
            <>
              <h1 className="font-display texto-oro mt-5 text-[30px] font-bold leading-tight">{info.evento.nombre}</h1>
              <p className="mt-1.5 text-sm text-white/70">
                {[fechaLarga(info.evento.fecha), info.evento.ubicacion].filter(Boolean).join(' · ')}
              </p>
              {info.evento.demo && (
                <span className="mt-3 rounded-full border border-oro/40 bg-oro/10 px-3 py-1 text-xs font-semibold text-oro-claro">
                  Evento de demostración
                </span>
              )}
            </>
          )}
        </header>

        {errorCarga && !info && <Aviso titulo="No pudimos abrir el registro" texto={errorCarga} accion={<button className="btn-oro mt-4" onClick={cargar}>Reintentar</button>} />}
        {!info && !errorCarga && <div className="mx-auto mt-16 h-10 w-10 animate-spin rounded-full border-4 border-white/20 border-t-oro" />}

        {info && listo && (
          <Confirmacion
            titulo={info.evento.tema.tituloConfirmacion}
            mensaje={info.evento.tema.mensajeConfirmacion}
            nombre={`${listo.nombres} ${listo.apellidos}`}
            ya={listo.ya}
            ini={iniciales(listo.nombres, listo.apellidos)}
            acento={info.evento.tema.colorAcento}
            primario={info.evento.tema.colorPrimario}
            onOtra={() => {
              setListo(null);
              setOtra(true);
              cargar();
            }}
          />
        )}

        {info && !listo && info.misRegistros.length > 0 && !otra && (
          <Confirmacion
            titulo={info.evento.tema.tituloConfirmacion}
            mensaje="Ya tienes un registro en este evento desde este teléfono. ¡Mucha suerte!"
            nombre={info.misRegistros.map((r) => `${r.nombres} ${r.apellidos}`).join(', ')}
            ya
            ini={iniciales(info.misRegistros[0].nombres, info.misRegistros[0].apellidos)}
            acento={info.evento.tema.colorAcento}
            primario={info.evento.tema.colorPrimario}
            onOtra={info.evento.estado === 'inscripcion_abierta' ? () => setOtra(true) : undefined}
          />
        )}

        {info && !listo && (info.misRegistros.length === 0 || otra) && (
          <>
            {info.evento.estado === 'inscripcion_abierta' ? (
              info.evento.modo === 'validado' ? (
                <FormValidado slug={slug} info={info} onListo={setListo} />
              ) : (
                <FormLibre slug={slug} info={info} onListo={setListo} />
              )
            ) : (
              <Aviso
                titulo={
                  info.evento.estado === 'configurado'
                    ? 'Las inscripciones aún no están abiertas'
                    : info.evento.estado === 'finalizado'
                      ? 'Este evento ya finalizó'
                      : 'Las inscripciones están cerradas'
                }
                texto={
                  info.evento.estado === 'configurado'
                    ? 'En unos momentos se abrirá el registro. Esta página se actualizará automáticamente.'
                    : info.evento.estado === 'finalizado'
                      ? '¡Gracias por acompañarnos!'
                      : 'Si no lograste registrarte, acércate a la mesa del organizador.'
                }
              />
            )}
          </>
        )}
        <p className="mt-auto pt-10 text-center text-[11px] text-white/40">Tus datos se usan solo para el sorteo de este evento.</p>
      </div>
    </main>
  );
}

function Aviso({ titulo, texto, accion }: { titulo: string; texto: string; accion?: React.ReactNode }) {
  return (
    <div className="anim-entrar rounded-3xl border border-white/15 bg-white/10 p-7 text-center backdrop-blur-md">
      <CajaRegalo className="mx-auto h-20 w-20 anim-balanceo" />
      <h2 className="font-display mt-4 text-2xl font-semibold">{titulo}</h2>
      <p className="mt-2 text-white/75">{texto}</p>
      {accion}
    </div>
  );
}

function Confirmacion(p: {
  titulo: string;
  mensaje: string;
  nombre: string;
  ini: string;
  ya: boolean;
  acento: string;
  primario: string;
  onOtra?: () => void;
}) {
  return (
    <div className="anim-entrar rounded-3xl border border-oro/30 bg-white p-7 text-center text-neutral-900 shadow-2xl">
      <div
        className="mx-auto flex h-20 w-20 items-center justify-center rounded-full text-2xl font-bold text-white ring-4 ring-oro/40"
        style={{ background: `linear-gradient(135deg, ${p.primario}, #04261E)` }}
      >
        {p.ini}
      </div>
      <h2 className="font-display mt-5 text-[28px] font-bold leading-tight text-esm-900">{p.titulo}</h2>
      <p className="mt-1 text-lg font-semibold text-esm-700">{p.nombre}</p>
      <p className="mt-3 text-[15px] leading-relaxed text-neutral-600">{p.mensaje}</p>
      <div className="mt-6 flex items-end justify-center gap-3">
        <CajaRegalo className="h-12 w-12" caja="#B3202A" lazo={p.acento} />
        <CajaRegalo className="h-16 w-16 anim-latido" caja={p.primario} lazo={p.acento} />
        <CajaRegalo className="h-12 w-12" caja="#0B1626" lazo={p.acento} />
      </div>
      <p className="mt-5 text-sm text-neutral-500">Mantente atento a la pantalla principal.</p>
      {p.onOtra && (
        <button onClick={p.onOtra} className="mt-5 text-sm font-semibold text-esm-700 underline underline-offset-4">
          Registrar a otra persona en este teléfono
        </button>
      )}
    </div>
  );
}

function Seleccion({ etiqueta, opciones, valor, onChange, nombre }: { etiqueta: string; opciones: Opcion[]; valor: string; onChange: (v: string) => void; nombre: string }) {
  return (
    <div>
      <label className="etiqueta" htmlFor={nombre}>
        {etiqueta}
      </label>
      <select id={nombre} className="campo appearance-none bg-[length:18px] bg-[right_12px_center] bg-no-repeat pr-10" style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23525252' stroke-width='2'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")" }} value={valor} onChange={(e) => onChange(e.target.value)} required>
        <option value="">Seleccione…</option>
        {opciones.map((o) => (
          <option key={o.id} value={o.id}>
            {o.nombre}
          </option>
        ))}
      </select>
    </div>
  );
}

function FormLibre({ slug, info, onListo }: { slug: string; info: Info; onListo: (r: { nombres: string; apellidos: string; ya: boolean }) => void }) {
  const [f, setF] = useState({ nombres: '', apellidos: '', establecimientoId: '', departamentoId: '', codigo: '', sitio_web: '' });
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setEnviando(true);
    try {
      const r = await api(`/api/publico/${slug}`, { method: 'POST', json: { paso: 'registrar', ...f, ft: info.ft } });
      onListo({ nombres: r.nombres, apellidos: r.apellidos, ya: r.yaRegistrado });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={enviar} className="anim-entrar space-y-4 rounded-3xl bg-white p-6 text-neutral-900 shadow-2xl">
      <div className="text-center">
        <h2 className="font-display text-2xl font-bold text-esm-900">Regístrate para la rifa</h2>
        <p className="mt-1 text-sm text-neutral-500">Completa tus datos y participa automáticamente.</p>
      </div>
      <div>
        <label className="etiqueta" htmlFor="nombres">Nombres</label>
        <input id="nombres" className="campo" autoComplete="given-name" autoCapitalize="words" value={f.nombres} onChange={(e) => set('nombres')(e.target.value)} placeholder="Ej. María José" required maxLength={80} />
      </div>
      <div>
        <label className="etiqueta" htmlFor="apellidos">Apellidos</label>
        <input id="apellidos" className="campo" autoComplete="family-name" autoCapitalize="words" value={f.apellidos} onChange={(e) => set('apellidos')(e.target.value)} placeholder="Ej. García López" required maxLength={80} />
      </div>
      <Seleccion nombre="est" etiqueta="Establecimiento" opciones={info.establecimientos} valor={f.establecimientoId} onChange={set('establecimientoId')} />
      <Seleccion nombre="dep" etiqueta="Departamento o área" opciones={info.departamentos} valor={f.departamentoId} onChange={set('departamentoId')} />
      <div>
        <label className="etiqueta" htmlFor="codigo">
          Código de colaborador <span className="font-normal text-neutral-400">(si lo tienes)</span>
        </label>
        <input id="codigo" className="campo" inputMode="text" autoCapitalize="characters" value={f.codigo} onChange={(e) => set('codigo')(e.target.value)} maxLength={30} />
      </div>
      <input type="text" name="sitio_web" tabIndex={-1} autoComplete="off" className="absolute -left-[9999px] h-0 w-0 opacity-0" value={f.sitio_web} onChange={(e) => set('sitio_web')(e.target.value)} aria-hidden />
      {error && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-rojo">{error}</p>}
      <button type="submit" disabled={enviando} className="btn-oro w-full py-3.5 text-base">
        {enviando ? 'Registrando…' : '¡Quiero participar!'}
      </button>
    </form>
  );
}

function FormValidado({ slug, info, onListo }: { slug: string; info: Info; onListo: (r: { nombres: string; apellidos: string; ya: boolean }) => void }) {
  const [codigo, setCodigo] = useState('');
  const [verificacion, setVerificacion] = useState('');
  const [hp, setHp] = useState('');
  const [col, setCol] = useState<null | { nombre: string; establecimiento: string | null; departamento: string | null; faltaEstablecimiento: boolean; faltaDepartamento: boolean }>(null);
  const [est, setEst] = useState('');
  const [dep, setDep] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setEnviando(true);
    try {
      if (!col) {
        const r = await api(`/api/publico/${slug}`, { method: 'POST', json: { paso: 'verificar', codigo, verificacion, ft: info.ft, sitio_web: hp } });
        setCol(r.colaborador);
      } else {
        const r = await api(`/api/publico/${slug}`, {
          method: 'POST',
          json: { paso: 'confirmar', codigo, verificacion, establecimientoId: est || null, departamentoId: dep || null, ft: info.ft, sitio_web: hp },
        });
        onListo({ nombres: r.nombres, apellidos: r.apellidos, ya: r.yaRegistrado });
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={enviar} className="anim-entrar space-y-4 rounded-3xl bg-white p-6 text-neutral-900 shadow-2xl">
      <div className="text-center">
        <h2 className="font-display text-2xl font-bold text-esm-900">{col ? '¿Eres tú?' : 'Regístrate para la rifa'}</h2>
        <p className="mt-1 text-sm text-neutral-500">{col ? 'Confirma tus datos para participar.' : 'Ingresa tu código de colaborador.'}</p>
      </div>
      {!col ? (
        <>
          <div>
            <label className="etiqueta" htmlFor="codigo">Código de colaborador</label>
            <input id="codigo" className="campo text-lg tracking-wider" autoCapitalize="characters" value={codigo} onChange={(e) => setCodigo(e.target.value)} required maxLength={30} />
          </div>
          <div>
            <label className="etiqueta" htmlFor="verif">Tu primer nombre o uno de tus apellidos</label>
            <input id="verif" className="campo" value={verificacion} onChange={(e) => setVerificacion(e.target.value)} required maxLength={60} placeholder="Para confirmar que eres tú" />
          </div>
        </>
      ) : (
        <div className="rounded-2xl border border-esm-100 bg-esm-50 p-4">
          <p className="text-lg font-bold text-esm-900">{col.nombre}</p>
          {col.establecimiento && <p className="text-sm text-esm-800">{col.establecimiento}</p>}
          {col.departamento && <p className="text-sm text-esm-800">{col.departamento}</p>}
        </div>
      )}
      {col?.faltaEstablecimiento && <Seleccion nombre="est" etiqueta="Establecimiento" opciones={info.establecimientos} valor={est} onChange={setEst} />}
      {col?.faltaDepartamento && <Seleccion nombre="dep" etiqueta="Departamento o área" opciones={info.departamentos} valor={dep} onChange={setDep} />}
      <input type="text" tabIndex={-1} autoComplete="off" className="absolute -left-[9999px] h-0 w-0 opacity-0" value={hp} onChange={(e) => setHp(e.target.value)} aria-hidden />
      {error && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-rojo">{error}</p>}
      <button type="submit" disabled={enviando} className="btn-oro w-full py-3.5 text-base">
        {enviando ? 'Un momento…' : col ? 'Sí, quiero participar' : 'Continuar'}
      </button>
      {col && (
        <button type="button" className="btn-fantasma w-full" onClick={() => setCol(null)}>
          No soy yo
        </button>
      )}
      <p className="text-center text-xs text-neutral-500">¿No tienes código? Acércate a la mesa del organizador.</p>
    </form>
  );
}
