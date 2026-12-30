import Link from 'next/link';

import { NavLinks } from '@/components/NavLinks';
import { requireUser } from '@/lib/api';
import { NAVIGATION } from '@/lib/navigation';
import { ROLE_LABELS } from '@/lib/types';

/**
 * Panel de usuarios con sesión. requireUser() confirma con Laravel que el
 * token sigue vigente; el menú depende del rol.
 */
export default async function PanelLayout({ children }: LayoutProps<'/panel'>) {
  const user = await requireUser();
  const items = NAVIGATION[user.role];

  const logout = (
    <form action="/auth/logout" method="post">
      <button type="submit" className="rounded-md px-3 py-2 text-sm text-slate-600 hover:bg-slate-100 hover:text-slate-900">
        Cerrar sesión
      </button>
    </form>
  );

  return (
    <div className="flex min-h-full flex-1 flex-col bg-slate-50">
      <header className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3">
        <Link href="/panel" className="font-semibold text-slate-900">
          SIGO-CEPRE
        </Link>
        <div className="flex items-center gap-3">
          <div className="hidden text-right sm:block">
            <p className="text-sm font-medium text-slate-900">{user.name}</p>
            <p className="text-xs text-slate-500">{ROLE_LABELS[user.role]}</p>
          </div>
          {logout}
        </div>
      </header>

      <div className="flex flex-1 flex-col md:flex-row">
        {/* Móvil: menú plegable sin JavaScript. Escritorio: barra lateral fija. */}
        <details className="border-b border-slate-200 bg-white md:hidden">
          <summary className="cursor-pointer px-4 py-3 text-sm font-medium text-slate-700">Menú</summary>
          <nav className="px-2 pb-3" aria-label="Menú del panel">
            <NavLinks items={items} />
          </nav>
        </details>
        <nav className="hidden w-60 shrink-0 border-r border-slate-200 bg-white p-3 md:block" aria-label="Menú del panel">
          <NavLinks items={items} />
        </nav>

        <main className="flex-1 p-4 md:p-8">{children}</main>
      </div>
    </div>
  );
}
