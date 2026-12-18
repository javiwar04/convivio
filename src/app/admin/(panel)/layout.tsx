import Link from 'next/link';
import { redirect } from 'next/navigation';
import { obtenerAdmin } from '@/lib/auth';
import { BotonSalir } from './BotonSalir';
import { Silueta, SIMBOLO_HP } from '@/components/Decoracion';

export const dynamic = 'force-dynamic';

const ENLACES = [
  ['/admin', 'Eventos'],
  ['/admin/catalogos', 'Catálogos'],
  ['/admin/cuenta', 'Cuenta'],
] as const;

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const admin = await obtenerAdmin();
  if (!admin) redirect('/admin/login');
  return (
    <div className="min-h-dvh">
      <header className="no-imprimir sticky top-0 z-30 border-b border-esm-900/40 bg-esm-950 text-white">
        <div className="mx-auto flex h-14 max-w-7xl items-center gap-2 px-3 sm:gap-3 sm:px-6">
          <Link href="/admin" className="flex shrink-0 items-center gap-2.5" aria-label="Inicio">
            <Silueta src={SIMBOLO_HP} color="#ffffff" etiqueta="Hoteles de Petén" className="h-8 w-8" />
            <span className="font-display hidden text-lg font-semibold tracking-wide sm:inline">Convivio</span>
          </Link>
          <nav className="no-scrollbar flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto text-sm sm:ml-4 sm:gap-1">
            {ENLACES.map(([href, texto]) => (
              <Link key={href} href={href} className="shrink-0 rounded-lg px-2.5 py-1.5 text-white/80 hover:bg-white/10 hover:text-white sm:px-3">
                {texto}
              </Link>
            ))}
          </nav>
          <div className="flex shrink-0 items-center gap-2 text-sm">
            <span className="hidden text-white/60 sm:inline">{admin.usuario}</span>
            <BotonSalir />
          </div>
        </div>
      </header>
      <div className="mx-auto max-w-7xl px-4 pb-16 pt-5 sm:px-6 sm:py-6">{children}</div>
    </div>
  );
}
