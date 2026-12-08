import { createHash, randomBytes } from 'node:crypto';
import { cookies } from 'next/headers';
import { z } from 'zod';
import { ApiError, ipCliente, json, leerJson, rutaPublica } from '@/lib/api';
import { firmar, verificar } from '@/lib/auth';
import { q, q1 } from '@/lib/db';
import { eventoPorSlug, registrarParticipante } from '@/lib/eventos';
import { temaCompleto } from '@/lib/tema';
import { claveNombre, normalizarCodigo } from '@/lib/texto';

export const dynamic = 'force-dynamic';

const COOKIE_DISP = 'cvv_dev';

async function dispositivo(crear: boolean) {
  const jar = await cookies();
  let d = jar.get(COOKIE_DISP)?.value;
  if (!d && crear) {
    d = randomBytes(16).toString('base64url');
    jar.set(COOKIE_DISP, d, { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 * 365, secure: process.env.NODE_ENV === 'production' && process.env.COOKIE_INSECURE !== 'true' });
  }
  return d ?? null;
}

function hashIp(ip: string) {
  return createHash('sha256').update(`${ip}|${process.env.SESSION_SECRET}`).digest('hex').slice(0, 32);
}

async function cargar(slug: string) {
  const ev = await eventoPorSlug(slug);
  if (!ev) throw new ApiError(404, 'Este código QR no corresponde a ningún evento.');
  return ev;
}

/** Información del evento para el formulario de registro. */
export const GET = rutaPublica<{ slug: string }>(async (_req, { slug }) => {
  const ev = await cargar(slug);
  const disp = await dispositivo(true);
  const [establecimientos, departamentos] = await Promise.all([
    q<{ id: number; nombre: string }>('SELECT id, nombre FROM establecimientos WHERE activo ORDER BY orden, nombre'),
    q<{ id: number; nombre: string }>('SELECT id, nombre FROM departamentos WHERE activo ORDER BY orden, nombre'),
  ]);
  const misRegistros = disp
    ? await q<{ nombres: string; apellidos: string }>(
        'SELECT nombres, apellidos FROM participantes WHERE evento_id = $1 AND dispositivo = $2 AND NOT anulado ORDER BY id',
        [ev.id, disp],
      )
    : [];
  const tema = temaCompleto(ev.tema);
  return {
    evento: {
      nombre: ev.nombre,
      fecha: ev.fecha,
      ubicacion: ev.ubicacion,
      estado: ev.estado,
      modo: ev.modo_registro,
      demo: ev.es_demo,
      logo: ev.logo_media_id ? `/api/media/${ev.logo_media_id}` : null,
      tema: {
        colorPrimario: tema.colorPrimario,
        colorFondo: tema.colorFondo,
        colorAcento: tema.colorAcento,
        colorDetalle: tema.colorDetalle,
        decoracion: tema.decoracion,
        tituloConfirmacion: tema.tituloConfirmacion,
        mensajeConfirmacion: tema.mensajeConfirmacion,
      },
    },
    establecimientos,
    departamentos,
    misRegistros,
    ft: await firmar({ e: ev.id, t: Date.now() }, '6h'),
  };
});

const Libre = z.object({
  paso: z.literal('registrar'),
  nombres: z.string().min(1, 'Escriba sus nombres').max(80),
  apellidos: z.string().min(1, 'Escriba sus apellidos').max(80),
  establecimientoId: z.coerce.number().int().positive('Seleccione su establecimiento'),
  departamentoId: z.coerce.number().int().positive('Seleccione su departamento'),
  codigo: z.string().max(30).optional().nullable(),
  ft: z.string(),
  sitio_web: z.string().optional(), // trampa para robots: debe venir vacío
});

const Validado = z.object({
  paso: z.enum(['verificar', 'confirmar']),
  codigo: z.string().min(1, 'Escriba su código de colaborador').max(30),
  verificacion: z.string().min(2, 'Escriba su primer nombre o uno de sus apellidos').max(60),
  establecimientoId: z.coerce.number().int().positive().optional().nullable(),
  departamentoId: z.coerce.number().int().positive().optional().nullable(),
  ft: z.string(),
  sitio_web: z.string().optional(),
});

export const POST = rutaPublica<{ slug: string }>(async (req, { slug }) => {
  const ev = await cargar(slug);
  const ipHash = hashIp(ipCliente(req));

  // Limitación de velocidad por IP (muchos teléfonos comparten el wifi del salón: límite generoso).
  await q('INSERT INTO intentos_registro (ip_hash) VALUES ($1)', [ipHash]);
  const intentos = (await q1<{ n: number }>(
    "SELECT count(*)::int AS n FROM intentos_registro WHERE ip_hash = $1 AND created_at > now() - interval '5 minutes'",
    [ipHash],
  ))!.n;
  if (Math.random() < 0.02) await q("DELETE FROM intentos_registro WHERE created_at < now() - interval '1 day'");
  if (intentos > 120) throw new ApiError(429, 'Demasiados intentos. Espere un momento e intente de nuevo.');

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object') throw new ApiError(400, 'Datos inválidos');

  // Protección contra registros automatizados: token firmado + tiempo mínimo + campo trampa.
  const ft = await verificar<{ e: number; t: number }>((body as { ft?: string }).ft);
  if (!ft || ft.e !== ev.id) throw new ApiError(400, 'El formulario expiró. Recargue la página.');
  if (Date.now() - ft.t < 2000) throw new ApiError(429, 'Espere un momento antes de enviar.');
  if ((body as { sitio_web?: string }).sitio_web) throw new ApiError(400, 'Datos inválidos');

  const disp = await dispositivo(true);

  if (ev.modo_registro === 'libre') {
    const d = Libre.parse(body);
    const r = await registrarParticipante(
      ev.id,
      { nombres: d.nombres, apellidos: d.apellidos, establecimientoId: d.establecimientoId, departamentoId: d.departamentoId, codigo: d.codigo },
      { origen: 'qr', dispositivo: disp, ipHash },
    );
    return { ok: true, nombres: r.nombres, apellidos: r.apellidos, yaRegistrado: r.yaRegistrado };
  }

  // Registro validado con el listado de colaboradores importado
  const d = Validado.parse(body);
  const codigo = normalizarCodigo(d.codigo)!;
  const col = await q1<{
    id: number;
    nombres: string;
    apellidos: string;
    nombre_clave: string;
    establecimiento_id: number | null;
    departamento_id: number | null;
    establecimiento: string | null;
    departamento: string | null;
  }>(
    `SELECT c.id, c.nombres, c.apellidos, c.nombre_clave, c.establecimiento_id, c.departamento_id,
            e.nombre AS establecimiento, d.nombre AS departamento
       FROM colaboradores c
       LEFT JOIN establecimientos e ON e.id = c.establecimiento_id
       LEFT JOIN departamentos d ON d.id = c.departamento_id
      WHERE c.codigo = $1 AND c.activo`,
    [codigo],
  );
  const palabra = claveNombre(d.verificacion);
  const coincide = !!col && palabra.split(' ').every((w) => w.length >= 2 && col.nombre_clave.split(' ').includes(w));
  if (!col || !coincide)
    throw new ApiError(404, 'No encontramos un colaborador con ese código y nombre. Revise los datos o acérquese al organizador.');

  if (d.paso === 'verificar') {
    return {
      ok: true,
      colaborador: {
        nombre: `${col.nombres} ${col.apellidos}`.trim(),
        establecimiento: col.establecimiento,
        departamento: col.departamento,
        faltaEstablecimiento: !col.establecimiento_id,
        faltaDepartamento: !col.departamento_id,
      },
    };
  }
  const estId = col.establecimiento_id ?? d.establecimientoId ?? null;
  const depId = col.departamento_id ?? d.departamentoId ?? null;
  if (!estId) throw new ApiError(400, 'Seleccione su establecimiento');
  if (!depId) throw new ApiError(400, 'Seleccione su departamento');
  const r = await registrarParticipante(
    ev.id,
    { nombres: col.nombres, apellidos: col.apellidos || '—', establecimientoId: estId, departamentoId: depId, codigo, colaboradorId: col.id },
    { origen: 'qr', dispositivo: disp, ipHash },
  );
  return json({ ok: true, nombres: r.nombres, apellidos: r.apellidos, yaRegistrado: r.yaRegistrado });
});
