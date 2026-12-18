import 'server-only';
import { createHash, randomInt } from 'node:crypto';
import { ApiError } from './api';
import { notificar, q1, registrarBitacora, tx } from './db';

/**
 * MOTOR DE SORTEO
 * - Se ejecuta solo en el servidor, dentro de una transacción.
 * - Bloquea la fila del evento (SELECT ... FOR UPDATE): dos sorteos al mismo tiempo
 *   se ejecutan uno detrás del otro, nunca en paralelo.
 * - Toma TODOS los participantes elegibles (no anulados y que no han ganado / no están ausentes),
 *   ordenados por id, y elige uno con crypto.randomInt (generador criptográficamente seguro,
 *   distribución uniforme: todos tienen exactamente la misma probabilidad).
 * - Guarda el resultado y marca al ganador como no elegible ANTES de que la pantalla lo muestre.
 * - Índices únicos en la base de datos impiden que una persona gane dos veces.
 */
export async function realizarSorteo(eventoId: number, usuario: string, solicitudId: string) {
  return tx(async (c) => {
    const ev = await q1<{ estado: string }>('SELECT estado FROM eventos WHERE id = $1 FOR UPDATE', [eventoId], c);
    if (!ev) throw new ApiError(404, 'Evento no encontrado');

    // Idempotencia: si el mismo clic llega dos veces, devolver el mismo resultado.
    const previo = await q1<{ id: number }>('SELECT id FROM sorteos WHERE solicitud_id = $1', [solicitudId], c);
    if (previo) return { sorteoId: previo.id, repetido: true };

    if (ev.estado !== 'sorteo_activo')
      throw new ApiError(409, 'El sorteo no está activo. Cierre las inscripciones e inicie el sorteo.');

    const pendiente = await q1('SELECT id FROM sorteos WHERE evento_id = $1 AND estado = $2', [eventoId, 'seleccionado'], c);
    if (pendiente)
      throw new ApiError(409, 'Primero indique qué pasó con el ganador actual (entregado, pendiente o no está presente).');

    const { rows } = await c.query<{ id: number }>(
      'SELECT id FROM participantes WHERE evento_id = $1 AND elegible AND NOT anulado ORDER BY id',
      [eventoId],
    );
    if (rows.length === 0) throw new ApiError(409, 'No quedan participantes elegibles para sortear.');

    const ids = rows.map((r) => r.id);
    const indice = randomInt(ids.length); // uniforme en [0, n)
    const ganadorId = ids[indice];
    const huella = createHash('sha256').update(ids.join(',')).digest('hex');

    const { numero } = (await q1<{ numero: number }>(
      'SELECT COALESCE(MAX(numero), 0) + 1 AS numero FROM sorteos WHERE evento_id = $1',
      [eventoId],
      c,
    ))!;

    const s = (await q1<{ id: number }>(
      `INSERT INTO sorteos (evento_id, numero, participante_id, total_elegibles, indice, huella, solicitud_id, realizado_por)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
      [eventoId, numero, ganadorId, ids.length, indice, huella, solicitudId, usuario],
      c,
    ))!;
    await c.query('UPDATE participantes SET elegible = FALSE, updated_at = now() WHERE id = $1', [ganadorId]);
    await c.query('UPDATE eventos SET pantalla_sorteo_id = $2, pantalla_actividad_id = NULL, pantalla_vista = NULL, updated_at = now() WHERE id = $1', [eventoId, s.id]);
    await registrarBitacora(c, eventoId, usuario, 'sorteo.realizado', {
      sorteoId: s.id,
      numero,
      participanteId: ganadorId,
      totalElegibles: ids.length,
      indice,
      huella,
    });
    await notificar(eventoId, 'sorteo', c);
    return { sorteoId: s.id, repetido: false };
  });
}

export type AccionSorteo = 'entregado' | 'pendiente' | 'ausente';

const TRANSICIONES: Record<string, AccionSorteo[]> = {
  seleccionado: ['entregado', 'pendiente', 'ausente'],
  pendiente: ['entregado', 'ausente'],
  entregado: ['pendiente'], // corrección administrativa (queda en bitácora)
  ausente: [],
};

export async function resolverSorteo(sorteoId: number, accion: AccionSorteo, usuario: string, motivo?: string) {
  return tx(async (c) => {
    const s = await q1<{ id: number; evento_id: number; estado: string; participante_id: number; numero: number }>(
      'SELECT id, evento_id, estado, participante_id, numero FROM sorteos WHERE id = $1',
      [sorteoId],
      c,
    );
    if (!s) throw new ApiError(404, 'Sorteo no encontrado');
    await c.query('SELECT 1 FROM eventos WHERE id = $1 FOR UPDATE', [s.evento_id]);
    const actual = (await q1<{ estado: string }>('SELECT estado FROM sorteos WHERE id = $1', [sorteoId], c))!.estado;
    if (!TRANSICIONES[actual]?.includes(accion))
      throw new ApiError(409, `No se puede cambiar de "${actual}" a "${accion}".`);

    await c.query(
      `UPDATE sorteos SET estado = $2,
         resuelto_at = COALESCE(resuelto_at, now()),
         entregado_at = CASE WHEN $2 = 'entregado' THEN now() WHEN $2 = 'pendiente' THEN NULL ELSE entregado_at END
       WHERE id = $1`,
      [sorteoId, accion],
    );
    if (accion === 'ausente') {
      // Anula su condición de ganador; queda excluido de los siguientes sorteos por defecto.
      await c.query('UPDATE participantes SET elegible = FALSE, updated_at = now() WHERE id = $1', [s.participante_id]);
      await c.query('UPDATE eventos SET pantalla_sorteo_id = NULL WHERE id = $1 AND pantalla_sorteo_id = $2', [
        s.evento_id,
        sorteoId,
      ]);
    }
    await registrarBitacora(c, s.evento_id, usuario, `sorteo.${accion}`, {
      sorteoId,
      numero: s.numero,
      participanteId: s.participante_id,
      estadoAnterior: actual,
      ...(motivo ? { motivo } : {}),
    });
    await notificar(s.evento_id, 'sorteo', c);
    return { ok: true };
  });
}
