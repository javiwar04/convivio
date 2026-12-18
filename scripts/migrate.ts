/**
 * Crea/actualiza la estructura de la base de datos, carga los catálogos iniciales
 * y crea el usuario administrador definido en ADMIN_USER / ADMIN_PASSWORD.
 *
 *   npm run db:migrate
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { Client } from 'pg';
import bcrypt from 'bcryptjs';
import { ESTABLECIMIENTOS_INICIALES, DEPARTAMENTOS_INICIALES } from '../src/lib/catalogos-iniciales';

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('Falta DATABASE_URL en .env');
  const c = new Client({
    connectionString: url,
    ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: false } : undefined,
  });
  await c.connect();

  const sql = fs.readFileSync(path.join(__dirname, '..', 'db', 'schema.sql'), 'utf8');
  await c.query(sql);
  console.log('✔ Estructura aplicada');

  // La animación del sorteo pasó de 5 s a 14 s (y el mínimo elegible es 6 s): los eventos que
  // conservaban la duración anterior de 5 s pasan a la nueva. No toca eventos finalizados.
  const { rowCount: animaciones } = await c.query(
    `UPDATE eventos SET tema = jsonb_set(tema, '{duracionAnimacion}', '14')
      WHERE estado <> 'finalizado' AND jsonb_typeof(tema->'duracionAnimacion') = 'number'
        AND (tema->>'duracionAnimacion')::numeric < 6`,
  );
  if (animaciones) console.log(`✔ Animación del sorteo actualizada a 14 s en ${animaciones} evento(s)`);

  // El registro con código de colaborador se retiró: todos los eventos usan el formulario libre.
  await c.query(`UPDATE eventos SET modo_registro = 'libre' WHERE modo_registro <> 'libre'`);

  const { rows: e } = await c.query('SELECT count(*)::int AS n FROM establecimientos');
  if (e[0].n === 0) {
    for (const [i, n] of ESTABLECIMIENTOS_INICIALES.entries())
      await c.query('INSERT INTO establecimientos (nombre, orden) VALUES ($1,$2) ON CONFLICT DO NOTHING', [n, i]);
    console.log('✔ Establecimientos cargados');
  }
  const { rows: d } = await c.query('SELECT count(*)::int AS n FROM departamentos');
  if (d[0].n === 0) {
    for (const [i, n] of DEPARTAMENTOS_INICIALES.entries())
      await c.query('INSERT INTO departamentos (nombre, orden) VALUES ($1,$2) ON CONFLICT DO NOTHING', [n, i]);
    console.log('✔ Departamentos cargados');
  }

  const usuario = process.env.ADMIN_USER;
  const pass = process.env.ADMIN_PASSWORD;
  if (usuario && pass) {
    const { rows } = await c.query('SELECT id FROM usuarios_admin WHERE usuario = $1', [usuario]);
    if (rows.length === 0) {
      if (pass.length < 10) throw new Error('ADMIN_PASSWORD debe tener al menos 10 caracteres');
      await c.query('INSERT INTO usuarios_admin (usuario, nombre, password_hash) VALUES ($1,$2,$3)', [
        usuario,
        'Administrador',
        await bcrypt.hash(pass, 12),
      ]);
      console.log(`✔ Usuario administrador "${usuario}" creado`);
    } else if (process.env.ADMIN_RESET_PASSWORD === 'true') {
      await c.query('UPDATE usuarios_admin SET password_hash = $2 WHERE usuario = $1', [usuario, await bcrypt.hash(pass, 12)]);
      console.log(`✔ Contraseña de "${usuario}" actualizada`);
    }
  }
  await c.end();
}

main().catch((e) => {
  console.error('✖', e.message);
  process.exit(1);
});
