import 'server-only';
import { randomInt } from 'node:crypto';
import { q, registrarBitacora, tx } from './db';
import { crearEvento } from './eventos';
import { claveNombre } from './texto';

const NOMBRES = [
  'Ana', 'María José', 'Luis', 'Carlos', 'Sofía', 'Fernanda', 'José Pablo', 'Andrea', 'Diego', 'Gabriela', 'Kevin',
  'Jennifer', 'Marvin', 'Lucía', 'Oscar', 'Daniela', 'Byron', 'Karla', 'Edgar', 'Rosa', 'Juan Carlos', 'Mónica',
  'Erick', 'Paola', 'Selvin', 'Claudia', 'Henry', 'Wendy', 'Mario', 'Ingrid', 'Rodrigo', 'Brenda', 'Alex', 'Heidy',
  'Fredy', 'Yesenia', 'Walter', 'Glenda', 'Julio', 'Ximena', 'Esteban', 'Dulce', 'Manuel', 'Sindy', 'Josué', 'Evelyn',
];
const APELLIDOS = [
  'García', 'López', 'Pérez', 'Hernández', 'Morales', 'Ramírez', 'Castillo', 'Méndez', 'Cifuentes', 'Juárez', 'Chen',
  'Ochaeta', 'Tzul', 'Barrios', 'Zetina', 'Guzmán', 'Pinelo', 'Sandoval', 'Cardona', 'Monterroso', 'Paz', 'Quixchán',
  'Reyes', 'Salazar', 'Tut', 'Valdez', 'Xol', 'Yat', 'Arana', 'De León', 'Del Cid', 'Escobar', 'Figueroa', 'Gómez',
];

const pick = <T,>(a: T[]) => a[randomInt(a.length)];

/** Crea un evento de demostración con participantes ficticios, independiente de los eventos reales. */
export async function crearEventoDemo(usuario: string, cantidad = 120) {
  const id = await crearEvento(
    {
      nombre: 'Convivio Navideño (DEMOSTRACIÓN)',
      fecha: new Date().toISOString().slice(0, 10),
      ubicacion: 'Salón de eventos · datos ficticios',
      es_demo: true,
    },
    usuario,
  );
  const ests = await q<{ id: number }>('SELECT id FROM establecimientos WHERE activo');
  const deps = await q<{ id: number }>('SELECT id FROM departamentos WHERE activo');
  await tx(async (c) => {
    const usados = new Set<string>();
    let n = 0;
    while (n < cantidad) {
      const nombres = pick(NOMBRES);
      const apellidos = `${pick(APELLIDOS)} ${pick(APELLIDOS)}`;
      const clave = claveNombre(`${nombres} ${apellidos}`);
      if (usados.has(clave)) continue;
      usados.add(clave);
      await c.query(
        `INSERT INTO participantes (evento_id, nombres, apellidos, nombre_clave, establecimiento_id, departamento_id, codigo_colaborador, origen, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,'demo', now() - ($8 || ' seconds')::interval)`,
        [id, nombres, apellidos, clave, ests.length ? pick(ests).id : null, deps.length ? pick(deps).id : null, `D${1000 + n}`, String(randomInt(3600))],
      );
      n++;
    }
    await c.query("UPDATE eventos SET estado = 'inscripcion_abierta' WHERE id = $1", [id]);
    await registrarBitacora(c, id, usuario, 'demo.participantes', { cantidad });
  });
  return id;
}
