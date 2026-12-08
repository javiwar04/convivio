import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { obtenerAdmin } from '@/lib/auth';
import { obtenerEvento } from '@/lib/eventos';
import { qrSvg, urlRegistro } from '@/lib/qr';
import { datosReporte, ETIQUETA_ESTADO_EVENTO, ETIQUETA_ESTADO_SORTEO, fechaHora } from '@/lib/reportes';
import { BotonImprimir } from './BotonImprimir';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Reporte del evento' };

export default async function Reporte({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ qr?: string }> }) {
  if (!(await obtenerAdmin())) redirect('/admin/login');
  const id = Number((await params).id);
  if ((await searchParams).qr) return <CartelQr id={id} />;
  const d = await datosReporte(id);
  const r = d.resumen;

  return (
    <main className="mx-auto max-w-4xl bg-white px-8 py-10 text-[13px] text-neutral-900 print:max-w-none print:px-0 print:py-0">
      <BotonImprimir />
      <header className="flex items-end justify-between gap-6 border-b-2 border-esm-800 pb-4">
        <img src="/marca/hoteles-de-peten.png" alt="Hoteles de Petén" className="h-20 w-auto shrink-0" />
        <div className="mr-auto">
          <p className="text-xs font-bold uppercase tracking-[0.25em] text-oro-oscuro">Reporte de resultados</p>
          <h1 className="font-display mt-1 text-3xl font-bold text-esm-900">{d.evento.nombre}</h1>
          <p className="text-neutral-600">
            {[d.evento.fecha, d.evento.ubicacion, ETIQUETA_ESTADO_EVENTO[d.evento.estado]].filter(Boolean).join(' · ')}
            {d.evento.es_demo && ' · DEMOSTRACIÓN (datos ficticios)'}
          </p>
        </div>
        <p className="text-right text-xs text-neutral-500">Generado<br />{fechaHora(new Date())}</p>
      </header>

      <section className="mt-6 grid grid-cols-4 gap-3">
        {(
          [
            ['Registrados', r.registrados],
            ['Ganadores', r.ganadores],
            ['Entregados', r.entregados],
            ['Pendientes', r.pendientes],
            ['Ausentes', r.ausentes],
            ['No ganadores', d.asistentes.filter((a) => !a.resultado).length],
            ['Sorteos realizados', r.sorteos],
            ['% premiados', `${d.porcentaje.toFixed(1)} %`],
          ] as const
        ).map(([k, v]) => (
          <div key={k} className="rounded-lg border border-neutral-200 px-3 py-2">
            <div className="text-[11px] text-neutral-500">{k}</div>
            <div className="text-xl font-bold">{v}</div>
          </div>
        ))}
      </section>

      <section className="mt-6 grid grid-cols-2 gap-6">
        <Tabla titulo="Participantes por establecimiento" filas={r.porEstablecimiento.map((x) => [x.nombre, x.total])} />
        <Tabla titulo="Participantes por departamento" filas={r.porDepartamento.map((x) => [x.nombre, x.total])} />
      </section>

      <h2 className="mt-8 text-base font-bold text-esm-900">Ganadores en orden de selección</h2>
      <table className="mt-2 w-full border-collapse">
        <thead>
          <tr className="border-b border-neutral-300 text-left text-[11px] uppercase text-neutral-500">
            <th className="py-1.5 pr-2">#</th>
            <th className="py-1.5 pr-2">Fecha y hora</th>
            <th className="py-1.5 pr-2">Nombre</th>
            <th className="py-1.5 pr-2">Establecimiento</th>
            <th className="py-1.5 pr-2">Departamento</th>
            <th className="py-1.5">Estado</th>
          </tr>
        </thead>
        <tbody>
          {d.ganadores.map((g) => (
            <tr key={g.id} className="border-b border-neutral-100 break-inside-avoid">
              <td className="py-1.5 pr-2 font-bold">{g.numero}</td>
              <td className="py-1.5 pr-2 tabular-nums">{fechaHora(g.created_at)}</td>
              <td className={`py-1.5 pr-2 font-medium ${g.estado === 'ausente' ? 'line-through text-neutral-400' : ''}`}>{g.nombres} {g.apellidos}</td>
              <td className="py-1.5 pr-2">{g.establecimiento}</td>
              <td className="py-1.5 pr-2">{g.departamento}</td>
              <td className="py-1.5">{ETIQUETA_ESTADO_SORTEO[g.estado]}</td>
            </tr>
          ))}
          {d.ganadores.length === 0 && (
            <tr><td colSpan={6} className="py-4 text-center text-neutral-400">Sin sorteos realizados</td></tr>
          )}
        </tbody>
      </table>

      <h2 className="mt-8 text-base font-bold text-esm-900 print:break-before-page">Listado general de asistentes ({d.asistentes.length})</h2>
      <table className="mt-2 w-full border-collapse">
        <thead>
          <tr className="border-b border-neutral-300 text-left text-[11px] uppercase text-neutral-500">
            <th className="py-1.5 pr-2">Nombre</th>
            <th className="py-1.5 pr-2">Establecimiento</th>
            <th className="py-1.5 pr-2">Departamento</th>
            <th className="py-1.5 pr-2">Registro</th>
            <th className="py-1.5">Resultado</th>
          </tr>
        </thead>
        <tbody>
          {d.asistentes.map((a) => (
            <tr key={a.id} className="border-b border-neutral-100 break-inside-avoid">
              <td className="py-1 pr-2">{a.apellidos}, {a.nombres}</td>
              <td className="py-1 pr-2">{a.establecimiento}</td>
              <td className="py-1 pr-2">{a.departamento}</td>
              <td className="py-1 pr-2 tabular-nums">{fechaHora(a.created_at)}</td>
              <td className="py-1">{a.resultado ? `Ganador #${a.numero} · ${ETIQUETA_ESTADO_SORTEO[a.resultado]}` : a.ausente ? 'Ausente al ser sorteado' : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-8 text-[11px] text-neutral-400">
        Cada ganador fue elegido en el servidor con un generador criptográficamente seguro entre todos los participantes elegibles; los detalles de
        auditoría (posición elegida, cantidad de elegibles y huella SHA-256) están en el reporte de Excel.
      </p>
    </main>
  );
}

function Tabla({ titulo, filas }: { titulo: string; filas: [string, number][] }) {
  return (
    <div>
      <h3 className="mb-1 font-bold text-esm-900">{titulo}</h3>
      <table className="w-full">
        <tbody>
          {filas.map(([k, v]) => (
            <tr key={k} className="border-b border-neutral-100">
              <td className="py-1">{k}</td>
              <td className="py-1 text-right font-semibold tabular-nums">{v}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

async function CartelQr({ id }: { id: number }) {
  const ev = await obtenerEvento(id);
  const h = await headers();
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? 'localhost:3000';
  const base = process.env.PUBLIC_URL?.replace(/\/$/, '') || `${h.get('x-forwarded-proto') ?? (host.startsWith('localhost') ? 'http' : 'https')}://${host}`;
  const url = urlRegistro(base, ev.slug);
  const svg = await qrSvg(url);
  return (
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col items-center justify-center bg-white px-8 py-10 text-center">
      <BotonImprimir />
      <img src="/marca/hoteles-de-peten.png" alt="Hoteles de Petén" className="h-36 w-auto" />
      <h1 className="font-display mt-6 text-4xl font-bold text-esm-900">{ev.nombre}</h1>
      <p className="mt-6 text-2xl font-semibold text-neutral-800">Escanea y participa en la rifa</p>
      <div className="mt-6 w-[420px] max-w-full rounded-3xl border-4 border-oro p-4" dangerouslySetInnerHTML={{ __html: svg }} />
      <p className="mt-4 break-all text-sm text-neutral-500">{url}</p>
    </main>
  );
}
