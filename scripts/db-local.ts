/**
 * Levanta un servidor PostgreSQL local para desarrollo y pruebas, sin instalar nada más.
 * Los datos se guardan FUERA de OneDrive (en %LOCALAPPDATA%\convivio-pgdata) para que
 * la sincronización no dañe los archivos de la base de datos.
 *
 *   npm run db:local     (déjelo abierto mientras usa la aplicación)
 */
import EmbeddedPostgres from 'embedded-postgres';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';
import { Client } from 'pg';

const port = Number(process.env.PGLOCAL_PORT ?? 5433);
const base = process.env.LOCALAPPDATA ?? path.join(os.homedir(), '.local', 'share');
const dir = process.env.PGLOCAL_DIR ?? path.join(base, 'convivio-pgdata');

async function main() {
  const pg = new EmbeddedPostgres({
    databaseDir: dir,
    user: 'postgres',
    password: 'postgres',
    port,
    persistent: true,
    autoRehydrateSymlinks: true,
    onLog: () => {},
    onError: (e) => console.error('[postgres]', String(e).trim()),
  } as ConstructorParameters<typeof EmbeddedPostgres>[0]);

  if (!fs.existsSync(path.join(dir, 'PG_VERSION'))) {
    console.log('Creando cluster en', dir);
    await pg.initialise();
  }
  await pg.start();

  const c = new Client({ connectionString: `postgres://postgres:postgres@localhost:${port}/postgres` });
  await c.connect();
  const r = await c.query("SELECT 1 FROM pg_database WHERE datname = 'convivio'");
  if (r.rowCount === 0) await c.query('CREATE DATABASE convivio');
  await c.end();

  console.log(`PostgreSQL listo en postgres://postgres:postgres@localhost:${port}/convivio`);
  console.log('Datos en:', dir, '\nPresione Ctrl+C para detenerlo.');

  const stop = async () => {
    await pg.stop().catch(() => {});
    process.exit(0);
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
  setInterval(() => {}, 1 << 30);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
