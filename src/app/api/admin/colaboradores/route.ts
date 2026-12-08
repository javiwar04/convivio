import ExcelJS from 'exceljs';
import { ApiError, rutaAdmin } from '@/lib/api';
import { q, q1, registrarBitacora, tx } from '@/lib/db';
import { claveNombre, limpiar, nombrePropio, normalizarCodigo } from '@/lib/texto';

export const dynamic = 'force-dynamic';

export const GET = rutaAdmin(async (req) => {
  const buscar = claveNombre(new URL(req.url).searchParams.get('q') ?? '');
  const colaboradores = await q(
    `SELECT c.id, c.codigo, c.nombres, c.apellidos, c.activo, e.nombre AS establecimiento, d.nombre AS departamento
       FROM colaboradores c
       LEFT JOIN establecimientos e ON e.id = c.establecimiento_id
       LEFT JOIN departamentos d ON d.id = c.departamento_id
      WHERE ($1 = '' OR c.nombre_clave LIKE '%' || $1 || '%' OR c.codigo LIKE '%' || upper($1) || '%')
      ORDER BY c.apellidos, c.nombres LIMIT 1000`,
    [buscar],
  );
  const total = (await q1<{ n: number }>('SELECT count(*)::int AS n FROM colaboradores WHERE activo'))!.n;
  return { colaboradores, total };
});

function texto(v: ExcelJS.CellValue): string {
  if (v == null) return '';
  if (typeof v === 'object') {
    if ('richText' in v) return v.richText.map((r) => r.text).join('');
    if ('text' in v) return String(v.text);
    if ('result' in v) return String(v.result ?? '');
  }
  return String(v);
}

const ALIAS: Record<string, string[]> = {
  codigo: ['codigo', 'codigo de colaborador', 'codigo colaborador', 'cod', 'id', 'carne', 'carnet', 'no empleado', 'numero de empleado', 'empleado'],
  nombres: ['nombres', 'nombre'],
  apellidos: ['apellidos', 'apellido'],
  completo: ['nombre completo', 'nombres y apellidos', 'colaborador'],
  establecimiento: ['establecimiento', 'hotel', 'empresa', 'sede', 'unidad'],
  departamento: ['departamento', 'area', 'area de trabajo', 'depto'],
};

/**
 * Importa el listado de colaboradores desde Excel (.xlsx).
 * Columnas reconocidas: Código, Nombres, Apellidos (o "Nombre completo"), Establecimiento, Departamento.
 * Si el código ya existe, se actualiza. Con modo=reemplazar, los que no vienen en el archivo se desactivan.
 */
export const POST = rutaAdmin(async (req, _p, admin) => {
  const form = await req.formData();
  const archivo = form.get('archivo');
  const reemplazar = form.get('modo') === 'reemplazar';
  if (!(archivo instanceof File)) throw new ApiError(400, 'Seleccione un archivo de Excel');
  if (archivo.size > 10 * 1024 * 1024) throw new ApiError(400, 'El archivo es demasiado grande (máx. 10 MB)');

  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(Buffer.from(await archivo.arrayBuffer()) as unknown as ArrayBuffer);
  } catch {
    throw new ApiError(400, 'No se pudo leer el archivo. Guárdelo como Excel (.xlsx).');
  }
  const ws = wb.worksheets[0];
  if (!ws) throw new ApiError(400, 'El archivo no tiene hojas');

  // Buscar la fila de encabezados en las primeras 10 filas
  let filaEnc = 0;
  const col: Record<string, number> = {};
  for (let r = 1; r <= Math.min(10, ws.rowCount) && !filaEnc; r++) {
    const fila = ws.getRow(r);
    const encontrados: Record<string, number> = {};
    fila.eachCell((c, i) => {
      const h = claveNombre(texto(c.value));
      for (const [k, alias] of Object.entries(ALIAS)) if (alias.includes(h) && !encontrados[k]) encontrados[k] = i;
    });
    if (encontrados.codigo && (encontrados.nombres || encontrados.completo)) {
      filaEnc = r;
      Object.assign(col, encontrados);
    }
  }
  if (!filaEnc)
    throw new ApiError(400, 'No se encontraron las columnas. El archivo debe tener al menos "Código" y "Nombres" (o "Nombre completo").');

  const [ests, deps] = await Promise.all([
    q<{ id: number; nombre: string }>('SELECT id, nombre FROM establecimientos'),
    q<{ id: number; nombre: string }>('SELECT id, nombre FROM departamentos'),
  ]);
  const buscarCat = (lista: { id: number; nombre: string }[], v: string) => {
    const k = claveNombre(v);
    if (!k) return null;
    return (
      lista.find((x) => claveNombre(x.nombre) === k)?.id ??
      lista.find((x) => claveNombre(x.nombre).includes(k) || k.includes(claveNombre(x.nombre)))?.id ??
      null
    );
  };

  const filas: { codigo: string; nombres: string; apellidos: string; est: number | null; dep: number | null }[] = [];
  const errores: string[] = [];
  const vistos = new Set<string>();
  const sinCatalogo = { est: new Set<string>(), dep: new Set<string>() };
  for (let r = filaEnc + 1; r <= ws.rowCount; r++) {
    const fila = ws.getRow(r);
    const val = (k: string) => (col[k] ? limpiar(texto(fila.getCell(col[k]).value)) : '');
    const codigo = normalizarCodigo(val('codigo'));
    let nombres = val('nombres');
    let apellidos = val('apellidos');
    if (!nombres && col.completo) nombres = val('completo');
    if (!codigo && !nombres) continue;
    if (!codigo) {
      errores.push(`Fila ${r}: falta el código`);
      continue;
    }
    if (!nombres) {
      errores.push(`Fila ${r}: falta el nombre`);
      continue;
    }
    if (vistos.has(codigo)) {
      errores.push(`Fila ${r}: código ${codigo} repetido en el archivo`);
      continue;
    }
    vistos.add(codigo);
    if (!apellidos && !col.apellidos) {
      // "Nombre completo": separar en mitad nombres / mitad apellidos de forma aproximada
      const p = nombres.split(' ');
      const corte = p.length >= 4 ? 2 : p.length >= 2 ? 1 : p.length;
      apellidos = p.slice(corte).join(' ');
      nombres = p.slice(0, corte).join(' ');
    }
    const estTxt = val('establecimiento');
    const depTxt = val('departamento');
    const est = buscarCat(ests, estTxt);
    const dep = buscarCat(deps, depTxt);
    if (estTxt && !est) sinCatalogo.est.add(estTxt);
    if (depTxt && !dep) sinCatalogo.dep.add(depTxt);
    filas.push({ codigo, nombres: nombrePropio(nombres), apellidos: nombrePropio(apellidos), est, dep });
  }
  if (!filas.length) throw new ApiError(400, 'No se encontraron colaboradores en el archivo.');

  const res = await tx(async (c) => {
    let nuevos = 0;
    let actualizados = 0;
    for (const f of filas) {
      const r = await c.query(
        `INSERT INTO colaboradores (codigo, nombres, apellidos, nombre_clave, establecimiento_id, departamento_id, activo)
         VALUES ($1,$2,$3,$4,$5,$6,TRUE)
         ON CONFLICT (codigo) DO UPDATE SET nombres = EXCLUDED.nombres, apellidos = EXCLUDED.apellidos,
           nombre_clave = EXCLUDED.nombre_clave, establecimiento_id = EXCLUDED.establecimiento_id,
           departamento_id = EXCLUDED.departamento_id, activo = TRUE, updated_at = now()
         RETURNING (xmax = 0) AS nuevo`,
        [f.codigo, f.nombres, f.apellidos, claveNombre(`${f.nombres} ${f.apellidos}`), f.est, f.dep],
      );
      if (r.rows[0].nuevo) nuevos++;
      else actualizados++;
    }
    let desactivados = 0;
    if (reemplazar) {
      const r = await c.query('UPDATE colaboradores SET activo = FALSE, updated_at = now() WHERE activo AND NOT (codigo = ANY($1))', [
        [...vistos],
      ]);
      desactivados = r.rowCount ?? 0;
    }
    await registrarBitacora(c, null, admin.usuario, 'colaboradores.importados', { archivo: archivo.name, nuevos, actualizados, desactivados, errores: errores.length });
    return { nuevos, actualizados, desactivados };
  });
  return {
    ...res,
    errores: errores.slice(0, 50),
    totalErrores: errores.length,
    establecimientosNoReconocidos: [...sinCatalogo.est],
    departamentosNoReconocidos: [...sinCatalogo.dep],
  };
});
