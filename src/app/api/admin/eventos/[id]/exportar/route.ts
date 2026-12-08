import { idNum, rutaAdmin } from '@/lib/api';
import { registrarBitacora, pool } from '@/lib/db';
import { excelEvento } from '@/lib/reportes';

export const dynamic = 'force-dynamic';

export const GET = rutaAdmin<{ id: string }>(async (_req, { id }, admin) => {
  const { buffer, evento } = await excelEvento(idNum(id));
  await registrarBitacora(pool, evento.id, admin.usuario, 'reporte.excel', {});
  const archivo = `Reporte - ${evento.nombre}`.replace(/[^\p{L}\p{N} ._-]/gu, '').slice(0, 80) + '.xlsx';
  return new Response(new Uint8Array(buffer), {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="reporte.xlsx"; filename*=UTF-8''${encodeURIComponent(archivo)}`,
      'Cache-Control': 'no-store',
    },
  });
});
