import ExcelJS from 'exceljs';
import { rutaAdmin } from '@/lib/api';
import { q } from '@/lib/db';

export const dynamic = 'force-dynamic';

/** Plantilla de Excel para importar colaboradores. */
export const GET = rutaAdmin(async () => {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Colaboradores');
  ws.columns = [
    { header: 'Código', key: 'c', width: 14 },
    { header: 'Nombres', key: 'n', width: 26 },
    { header: 'Apellidos', key: 'a', width: 26 },
    { header: 'Establecimiento', key: 'e', width: 32 },
    { header: 'Departamento', key: 'd', width: 22 },
  ];
  ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F6B52' } };
  ws.addRow({ c: '1001', n: 'María José', a: 'García López', e: 'Hotel Petén', d: 'Recepción' });
  const listas = wb.addWorksheet('Listas válidas');
  const ests = await q<{ nombre: string }>('SELECT nombre FROM establecimientos WHERE activo ORDER BY orden, nombre');
  const deps = await q<{ nombre: string }>('SELECT nombre FROM departamentos WHERE activo ORDER BY orden, nombre');
  listas.columns = [
    { header: 'Establecimientos', key: 'e', width: 34 },
    { header: 'Departamentos', key: 'd', width: 24 },
  ];
  listas.getRow(1).font = { bold: true };
  for (let i = 0; i < Math.max(ests.length, deps.length); i++) listas.addRow({ e: ests[i]?.nombre ?? '', d: deps[i]?.nombre ?? '' });
  const buf = Buffer.from(await wb.xlsx.writeBuffer());
  return new Response(new Uint8Array(buf), {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': 'attachment; filename="plantilla-colaboradores.xlsx"',
    },
  });
});
