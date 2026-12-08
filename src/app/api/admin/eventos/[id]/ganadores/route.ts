import { idNum, rutaAdmin } from '@/lib/api';
import { listarGanadores } from '@/lib/reportes';

export const dynamic = 'force-dynamic';

export const GET = rutaAdmin<{ id: string }>(async (_req, { id }) => ({ ganadores: await listarGanadores(idNum(id)) }));
