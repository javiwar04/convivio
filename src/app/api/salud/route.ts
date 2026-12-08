import { q1 } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await q1('SELECT 1');
    return Response.json({ ok: true, db: 'ok', hora: new Date().toISOString() });
  } catch {
    return Response.json({ ok: false, db: 'sin conexión' }, { status: 503 });
  }
}
