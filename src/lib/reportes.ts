import 'server-only';
import ExcelJS from 'exceljs';
import { q } from './db';
import { obtenerEvento, resumenEvento, type EventoFila } from './eventos';

export const ETIQUETA_ESTADO_SORTEO: Record<string, string> = {
  seleccionado: 'Seleccionado (sin confirmar)',
  pendiente: 'Pendiente de entrega',
  entregado: 'Regalo entregado',
  ausente: 'No estaba presente (anulado)',
};

export const ETIQUETA_ESTADO_EVENTO: Record<string, string> = {
  configurado: 'Configurado',
  inscripcion_abierta: 'Inscripción abierta',
  inscripcion_cerrada: 'Inscripción cerrada',
  sorteo_activo: 'Sorteo activo',
  finalizado: 'Finalizado',
};

export async function listarGanadores(eventoId: number) {
  return q<{
    id: number;
    numero: number;
    estado: string;
    created_at: Date;
    resuelto_at: Date | null;
    entregado_at: Date | null;
    total_elegibles: number;
    indice: number;
    huella: string;
    realizado_por: string;
    participante_id: number;
    nombres: string;
    apellidos: string;
    codigo_colaborador: string | null;
    elegible: boolean;
    establecimiento: string | null;
    departamento: string | null;
  }>(
    `SELECT s.id, s.numero, s.estado, s.created_at, s.resuelto_at, s.entregado_at, s.total_elegibles, s.indice, s.huella,
            s.realizado_por, p.id AS participante_id, p.nombres, p.apellidos, p.codigo_colaborador, p.elegible,
            e.nombre AS establecimiento, d.nombre AS departamento
       FROM sorteos s JOIN participantes p ON p.id = s.participante_id
       LEFT JOIN establecimientos e ON e.id = p.establecimiento_id
       LEFT JOIN departamentos d ON d.id = p.departamento_id
      WHERE s.evento_id = $1 ORDER BY s.numero DESC`,
    [eventoId],
  );
}

export async function listarAsistentes(eventoId: number) {
  return q<{
    id: number;
    nombres: string;
    apellidos: string;
    codigo_colaborador: string | null;
    establecimiento: string | null;
    departamento: string | null;
    origen: string;
    created_at: Date;
    resultado: string | null;
    numero: number | null;
    ausente: boolean;
  }>(
    `SELECT p.id, p.nombres, p.apellidos, p.codigo_colaborador, e.nombre AS establecimiento, d.nombre AS departamento,
            p.origen, p.created_at, s.estado AS resultado, s.numero,
            EXISTS (SELECT 1 FROM sorteos x WHERE x.participante_id = p.id AND x.estado = 'ausente') AS ausente
       FROM participantes p
       LEFT JOIN establecimientos e ON e.id = p.establecimiento_id
       LEFT JOIN departamentos d ON d.id = p.departamento_id
       LEFT JOIN sorteos s ON s.participante_id = p.id AND s.estado <> 'ausente'
      WHERE p.evento_id = $1 AND NOT p.anulado
      ORDER BY p.apellidos, p.nombres`,
    [eventoId],
  );
}

export async function datosReporte(eventoId: number) {
  const evento = await obtenerEvento(eventoId);
  const [resumen, ganadores, asistentes, bitacora] = await Promise.all([
    resumenEvento(eventoId),
    listarGanadores(eventoId),
    listarAsistentes(eventoId),
    q<{ created_at: Date; usuario: string; accion: string; detalle: unknown }>(
      'SELECT created_at, usuario, accion, detalle FROM bitacora WHERE evento_id = $1 ORDER BY created_at',
      [eventoId],
    ),
  ]);
  const premiados = resumen.ganadores;
  const porcentaje = resumen.registrados ? (premiados / resumen.registrados) * 100 : 0;
  return { evento, resumen, ganadores: [...ganadores].reverse(), asistentes, bitacora, porcentaje };
}

const ZONA = process.env.TZ_EVENTOS ?? 'America/Guatemala';
export function fechaHora(d: Date | string | null | undefined) {
  if (!d) return '';
  return new Date(d).toLocaleString('es-GT', { timeZone: ZONA, dateStyle: 'short', timeStyle: 'medium' });
}

function hoja(wb: ExcelJS.Workbook, nombre: string, columnas: { h: string; k: string; w?: number }[], filas: Record<string, unknown>[]) {
  const ws = wb.addWorksheet(nombre, { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.columns = columnas.map((c) => ({ header: c.h, key: c.k, width: c.w ?? 22 }));
  ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F6B52' } };
  filas.forEach((f) => ws.addRow(f));
  if (filas.length) ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: columnas.length } };
  return ws;
}

export async function excelEvento(eventoId: number): Promise<{ buffer: Buffer; evento: EventoFila }> {
  const d = await datosReporte(eventoId);
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Convivio · Rifas digitales';
  wb.created = new Date();

  const r = wb.addWorksheet('Resumen');
  r.columns = [{ width: 38 }, { width: 40 }];
  const filasResumen: [string, string | number][] = [
    ['Evento', d.evento.nombre],
    ['Fecha', d.evento.fecha ?? ''],
    ['Ubicación', d.evento.ubicacion],
    ['Estado', ETIQUETA_ESTADO_EVENTO[d.evento.estado]],
    ['Modo de registro', d.evento.modo_registro === 'validado' ? 'Validado con listado de colaboradores' : 'Libre'],
    ['', ''],
    ['Participantes registrados', d.resumen.registrados],
    ['Participantes elegibles (aún pueden ganar)', d.resumen.elegibles],
    ['Ganadores', d.resumen.ganadores],
    ['Regalos entregados', d.resumen.entregados],
    ['Pendientes de recoger', d.resumen.pendientes],
    ['Ausentes al ser sorteados', d.resumen.ausentes],
    ['Sorteos realizados', d.resumen.sorteos],
    ['Porcentaje de participantes premiados', `${d.porcentaje.toFixed(1)} %`],
    ['Reporte generado', fechaHora(new Date())],
  ];
  filasResumen.forEach((f) => r.addRow(f));
  r.getColumn(1).font = { bold: true };
  if (d.evento.es_demo) r.addRow(['EVENTO DE DEMOSTRACIÓN — datos ficticios', '']);

  hoja(
    wb,
    'Asistentes',
    [
      { h: 'Apellidos', k: 'apellidos', w: 26 },
      { h: 'Nombres', k: 'nombres', w: 26 },
      { h: 'Código', k: 'codigo', w: 12 },
      { h: 'Establecimiento', k: 'establecimiento', w: 30 },
      { h: 'Departamento', k: 'departamento', w: 20 },
      { h: 'Hora de registro', k: 'hora', w: 22 },
      { h: 'Registro', k: 'origen', w: 12 },
      { h: 'Resultado', k: 'resultado', w: 28 },
    ],
    d.asistentes.map((a) => ({
      apellidos: a.apellidos,
      nombres: a.nombres,
      codigo: a.codigo_colaborador ?? '',
      establecimiento: a.establecimiento ?? '',
      departamento: a.departamento ?? '',
      hora: fechaHora(a.created_at),
      origen: a.origen === 'qr' ? 'Código QR' : a.origen === 'manual' ? 'Manual' : 'Demo',
      resultado: a.resultado ? `Ganador #${a.numero} · ${ETIQUETA_ESTADO_SORTEO[a.resultado]}` : a.ausente ? 'Ausente al ser sorteado' : 'No resultó ganador',
    })),
  );

  hoja(
    wb,
    'Ganadores',
    [
      { h: 'Orden', k: 'numero', w: 8 },
      { h: 'Fecha y hora del sorteo', k: 'hora', w: 22 },
      { h: 'Nombre', k: 'nombre', w: 34 },
      { h: 'Código', k: 'codigo', w: 12 },
      { h: 'Establecimiento', k: 'establecimiento', w: 30 },
      { h: 'Departamento', k: 'departamento', w: 20 },
      { h: 'Estado', k: 'estado', w: 28 },
      { h: 'Entregado', k: 'entregado', w: 22 },
      { h: 'Elegibles en el sorteo', k: 'total', w: 12 },
      { h: 'Realizado por', k: 'por', w: 14 },
      { h: 'Huella SHA-256 (auditoría)', k: 'huella', w: 70 },
    ],
    d.ganadores.map((g) => ({
      numero: g.numero,
      hora: fechaHora(g.created_at),
      nombre: `${g.nombres} ${g.apellidos}`,
      codigo: g.codigo_colaborador ?? '',
      establecimiento: g.establecimiento ?? '',
      departamento: g.departamento ?? '',
      estado: ETIQUETA_ESTADO_SORTEO[g.estado],
      entregado: fechaHora(g.entregado_at),
      total: g.total_elegibles,
      por: g.realizado_por,
      huella: g.huella,
    })),
  );

  hoja(wb, 'Por establecimiento', [{ h: 'Establecimiento', k: 'nombre', w: 34 }, { h: 'Participantes', k: 'total', w: 14 }], d.resumen.porEstablecimiento);
  hoja(wb, 'Por departamento', [{ h: 'Departamento', k: 'nombre', w: 34 }, { h: 'Participantes', k: 'total', w: 14 }], d.resumen.porDepartamento);
  hoja(
    wb,
    'Ausentes',
    [
      { h: 'Orden del sorteo', k: 'numero', w: 10 },
      { h: 'Hora', k: 'hora', w: 22 },
      { h: 'Nombre', k: 'nombre', w: 34 },
      { h: 'Establecimiento', k: 'establecimiento', w: 30 },
      { h: 'Departamento', k: 'departamento', w: 20 },
    ],
    d.ganadores
      .filter((g) => g.estado === 'ausente')
      .map((g) => ({ numero: g.numero, hora: fechaHora(g.created_at), nombre: `${g.nombres} ${g.apellidos}`, establecimiento: g.establecimiento ?? '', departamento: g.departamento ?? '' })),
  );
  hoja(
    wb,
    'No ganadores',
    [
      { h: 'Apellidos', k: 'apellidos', w: 26 },
      { h: 'Nombres', k: 'nombres', w: 26 },
      { h: 'Establecimiento', k: 'establecimiento', w: 30 },
      { h: 'Departamento', k: 'departamento', w: 20 },
    ],
    d.asistentes.filter((a) => !a.resultado).map((a) => ({ apellidos: a.apellidos, nombres: a.nombres, establecimiento: a.establecimiento ?? '', departamento: a.departamento ?? '' })),
  );
  hoja(
    wb,
    'Bitácora',
    [
      { h: 'Fecha y hora', k: 'hora', w: 22 },
      { h: 'Usuario', k: 'usuario', w: 14 },
      { h: 'Acción', k: 'accion', w: 30 },
      { h: 'Detalle', k: 'detalle', w: 90 },
    ],
    d.bitacora.map((b) => ({ hora: fechaHora(b.created_at), usuario: b.usuario, accion: b.accion, detalle: JSON.stringify(b.detalle) })),
  );

  const buffer = Buffer.from(await wb.xlsx.writeBuffer());
  return { buffer, evento: d.evento };
}
