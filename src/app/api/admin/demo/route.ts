import { rutaAdmin } from '@/lib/api';
import { crearEventoDemo } from '@/lib/demo';

export const POST = rutaAdmin(async (_req, _p, admin) => ({ id: await crearEventoDemo(admin.usuario) }));
