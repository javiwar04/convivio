import Link from 'next/link';
import { redirect } from 'next/navigation';
import { obtenerAdmin } from '@/lib/auth';
import { BotonSalir } from './BotonSalir';
import { Silueta, SIMBOLO_HP } from '@/components/Decoracion';

export const dynamic = 'force-dynamic';

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const admin = await obtenerAdmin();
  if (!admin) redirect('/admin/login');
  return (
    <div className="min-h-dvh">
      <header className="no-imprimir sticky top-0 z-30 border-b border-esm-900/40 bg-esm-950 text-white">
        <div className="mx-auto flex h-14 max-w-7xl items-center gap-3 px-4 sm:px-6">
          <Link href="/admin" className="flex items-center gap-2.5">
            <Silueta src={SIMBOLO_HP} color="#ffffff" etiqueta="Hoteles de Petén" className="h-8 w-8" />
            <span className="font-display text-lg font-semibold tracking-wide">Convivio</span>
          </Link>
          <nav className="ml-4 hidden items-center gap-1 text-sm sm:flex">
            <Link href="/admin" className="rounded-lg px-3 py-1.5 text-white/80 hover:bg-white/10 hover:text-white">Eventos</Link>
            <Link href="/admin/colaboradores" className="rounded-lg px-3 py-1.5 text-white/80 hover:bg-white/10 hover:text-white">Colaboradores</Link>
            <Link href="/admin/catalogos" className="rounded-lg px-3 py-1.5 text-white/80 hover:bg-white/10 hover:text-white">Catálogos</Link>
            <Link href="/admin/cuenta" className="rounded-lg px-3 py-1.5 text-white/80 hover:bg-white/10 hover:text-white">Cuenta y respaldos</Link>
          </nav>
          <div className="ml-auto flex items-center gap-2 text-sm">
            <span className="hidden text-white/60 sm:inline">{admin.usuario}</span>
            <BotonSalir />
          </div>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-3 pb-2 text-sm sm:hidden">
          <Link href="/admin" className="shrink-0 rounded-lg px-3 py-1.5 text-white/80 hover:bg-white/10">Eventos</Link>
          <Link href="/admin/colaboradores" className="shrink-0 rounded-lg px-3 py-1.5 text-white/80 hover:bg-white/10">Colaboradores</Link>
          <Link href="/admin/catalogos" className="shrink-0 rounded-lg px-3 py-1.5 text-white/80 hover:bg-white/10">Catálogos</Link>
          <Link href="/admin/cuenta" className="shrink-0 rounded-lg px-3 py-1.5 text-white/80 hover:bg-white/10">Cuenta</Link>
        </nav>
      </header>
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">{children}</div>
    </div>
  );
}
