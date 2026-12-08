import { idNum, rutaAdmin } from '@/lib/api';
import { q } from '@/lib/db';

export const dynamic = 'force-dynamic';

export const GET = rutaAdmin<{ id: string }>(async (_req, { id }) => ({
  bitacora: await q(
    'SELECT id, created_at, usuario, accion, detalle FROM bitacora WHERE evento_id = $1 ORDER BY created_at DESC, id DESC LIMIT 500',
    [idNum(id)],
  ),
}));
