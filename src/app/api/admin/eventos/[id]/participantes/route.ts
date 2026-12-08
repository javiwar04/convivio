import { z } from 'zod';
import { idNum, leerJson, rutaAdmin } from '@/lib/api';
import { q } from '@/lib/db';
import { obtenerEvento, registrarParticipante } from '@/lib/eventos';
import { claveNombre } from '@/lib/texto';

export const dynamic = 'force-dynamic';

export const GET = rutaAdmin<{ id: string }>(async (req, { id }) => {
  const eventoId = idNum(id);
  const u = new URL(req.url);
  const buscar = claveNombre(u.searchParams.get('q') ?? '');
  const est = Number(u.searchParams.get('establecimiento') || 0);
  const dep = Number(u.searchParams.get('departamento') || 0);
  const filtro = u.searchParams.get('filtro') ?? 'todos';
  const cond: string[] = ['p.evento_id = $1'];
  const params: unknown[] = [eventoId];
  if (buscar) {
    params.push(`%${buscar}%`, `%${buscar.toUpperCase()}%`);
    cond.push(`(p.nombre_clave LIKE $${params.length - 1} OR COALESCE(p.codigo_colaborador,'') LIKE $${params.length})`);
  }
  if (est) {
    params.push(est);
    cond.push(`p.establecimiento_id = $${params.length}`);
  }
  if (dep) {
    params.push(dep);
    cond.push(`p.departamento_id = $${params.length}`);
  }
  const filtros: Record<string, string> = {
    todos: 'NOT p.anulado',
    elegibles: 'NOT p.anulado AND p.elegible',
    ganadores: "NOT p.anulado AND s.estado IN ('seleccionado','pendiente','entregado')",
    ausentes: "s_aus.id IS NOT NULL",
    duplicados: 'NOT p.anulado AND p.posible_duplicado_de IS NOT NULL AND NOT p.duplicado_revisado',
    anulados: 'p.anulado',
  };
  cond.push(filtros[filtro] ?? filtros.todos);

  const participantes = await q(
    `SELECT p.id, p.nombres, p.apellidos, p.codigo_colaborador, p.establecimiento_id, p.departamento_id,
            e.nombre AS establecimiento, d.nombre AS departamento, p.origen, p.elegible, p.anulado,
            p.posible_duplicado_de, p.duplicado_revisado, p.created_at,
            dup.nombres || ' ' || dup.apellidos AS duplicado_nombre,
            de.nombre AS duplicado_establecimiento,
            s.id AS sorteo_id, s.numero AS sorteo_numero, s.estado AS sorteo_estado,
            (s_aus.id IS NOT NULL) AS fue_ausente
       FROM participantes p
       LEFT JOIN establecimientos e ON e.id = p.establecimiento_id
       LEFT JOIN departamentos d ON d.id = p.departamento_id
       LEFT JOIN participantes dup ON dup.id = p.posible_duplicado_de
       LEFT JOIN establecimientos de ON de.id = dup.establecimiento_id
       LEFT JOIN sorteos s ON s.participante_id = p.id AND s.estado <> 'ausente'
       LEFT JOIN LATERAL (SELECT id FROM sorteos x WHERE x.participante_id = p.id AND x.estado = 'ausente' LIMIT 1) s_aus ON TRUE
      WHERE ${cond.join(' AND ')}
      ORDER BY p.created_at DESC, p.id DESC
      LIMIT 2000`,
    params,
  );
  return { participantes };
});

export const POST = rutaAdmin<{ id: string }>(async (req, { id }, admin) => {
  const ev = await obtenerEvento(idNum(id));
  const d = await leerJson(
    req,
    z.object({
      nombres: z.string().min(1, 'Escriba los nombres').max(80),
      apellidos: z.string().min(1, 'Escriba los apellidos').max(80),
      establecimientoId: z.coerce.number().int().positive('Seleccione el establecimiento'),
      departamentoId: z.coerce.number().int().positive('Seleccione el departamento'),
      codigo: z.string().max(30).optional().nullable(),
    }),
  );
  const r = await registrarParticipante(ev.id, d, { origen: 'manual', usuario: admin.usuario });
  return r;
});
