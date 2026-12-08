import { z } from 'zod';
import { ApiError, idNum, leerJson, rutaAdmin } from '@/lib/api';
import { notificar, q1, registrarBitacora, tx } from '@/lib/db';
import { claveNombre, nombrePropio, normalizarCodigo } from '@/lib/texto';

const Accion = z.discriminatedUnion('accion', [
  z.object({
    accion: z.literal('editar'),
    nombres: z.string().min(1).max(80),
    apellidos: z.string().min(1).max(80),
    establecimientoId: z.number().int().positive().nullable(),
    departamentoId: z.number().int().positive().nullable(),
    codigo: z.string().max(30).nullable().optional(),
  }),
  z.object({ accion: z.literal('anular'), motivo: z.string().max(200).optional() }),
  z.object({ accion: z.literal('restaurar') }),
  z.object({ accion: z.literal('no_duplicado') }),
  z.object({ accion: z.literal('reintegrar'), motivo: z.string().max(200).optional() }),
]);

export const PATCH = rutaAdmin<{ id: string }>(async (req, { id }, admin) => {
  const pid = idNum(id);
  const d = await leerJson(req, Accion);
  return tx(async (c) => {
    const p = await q1<{ id: number; evento_id: number; nombres: string; apellidos: string; anulado: boolean; elegible: boolean; codigo_colaborador: string | null }>(
      'SELECT id, evento_id, nombres, apellidos, anulado, elegible, codigo_colaborador FROM participantes WHERE id = $1',
      [pid],
      c,
    );
    if (!p) throw new ApiError(404, 'Participante no encontrado');
    const ev = (await q1<{ estado: string }>('SELECT estado FROM eventos WHERE id = $1 FOR UPDATE', [p.evento_id], c))!;
    if (ev.estado === 'finalizado') throw new ApiError(409, 'El evento ya finalizó.');
    const ganador = await q1<{ estado: string }>(
      "SELECT estado FROM sorteos WHERE participante_id = $1 AND estado <> 'ausente'",
      [pid],
      c,
    );
    const ausente = await q1("SELECT 1 FROM sorteos WHERE participante_id = $1 AND estado = 'ausente'", [pid], c);
    const nombreAntes = `${p.nombres} ${p.apellidos}`;

    switch (d.accion) {
      case 'editar': {
        const nombres = nombrePropio(d.nombres);
        const apellidos = nombrePropio(d.apellidos);
        await c.query(
          `UPDATE participantes SET nombres = $2, apellidos = $3, nombre_clave = $4, establecimiento_id = $5,
             departamento_id = $6, codigo_colaborador = $7, updated_at = now() WHERE id = $1`,
          [pid, nombres, apellidos, claveNombre(`${nombres} ${apellidos}`), d.establecimientoId, d.departamentoId, normalizarCodigo(d.codigo)],
        );
        await registrarBitacora(c, p.evento_id, admin.usuario, 'participante.editado', {
          participanteId: pid,
          antes: { nombre: nombreAntes, codigo: p.codigo_colaborador },
          despues: { nombre: `${nombres} ${apellidos}`, codigo: normalizarCodigo(d.codigo) },
        });
        break;
      }
      case 'anular':
        if (ganador) throw new ApiError(409, 'No se puede eliminar a un ganador. Use las opciones del sorteo.');
        await c.query('UPDATE participantes SET anulado = TRUE, updated_at = now() WHERE id = $1', [pid]);
        await registrarBitacora(c, p.evento_id, admin.usuario, 'participante.anulado', { participanteId: pid, nombre: nombreAntes, motivo: d.motivo });
        break;
      case 'restaurar':
        await c.query('UPDATE participantes SET anulado = FALSE, updated_at = now() WHERE id = $1', [pid]);
        await registrarBitacora(c, p.evento_id, admin.usuario, 'participante.restaurado', { participanteId: pid, nombre: nombreAntes });
        break;
      case 'no_duplicado':
        await c.query('UPDATE participantes SET duplicado_revisado = TRUE, updated_at = now() WHERE id = $1', [pid]);
        await registrarBitacora(c, p.evento_id, admin.usuario, 'participante.duplicado_descartado', { participanteId: pid, nombre: nombreAntes });
        break;
      case 'reintegrar':
        // Un participante marcado "no está presente" vuelve a participar en los siguientes sorteos.
        if (ganador) throw new ApiError(409, 'Este participante ya es ganador.');
        if (!ausente) throw new ApiError(409, 'Solo se puede reintegrar a quien fue marcado como ausente.');
        await c.query('UPDATE participantes SET elegible = TRUE, updated_at = now() WHERE id = $1', [pid]);
        await registrarBitacora(c, p.evento_id, admin.usuario, 'participante.reintegrado', { participanteId: pid, nombre: nombreAntes, motivo: d.motivo });
        break;
    }
    await notificar(p.evento_id, 'participante', c);
    return { ok: true };
  });
});
