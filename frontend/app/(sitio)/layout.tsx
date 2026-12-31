import Link from 'next/link';

import { SiteNav } from '@/components/site/SiteNav';
import { publicFetch } from '@/lib/public-api';
import { getToken } from '@/lib/session';
import type { PublicHome } from '@/lib/types';

/** Contacto del pie de página. Si el backend no responde, el sitio igual se muestra sin él. */
async function getContact(): Promise<PublicHome['contact'] | null> {
  try {
    return (await publicFetch<PublicHome>('/home')).contact;
  } catch {
    return null;
  }
}

export default async function SiteLayout({ children }: LayoutProps<'/'>) {
  const [contact, token] = await Promise.all([getContact(), getToken()]);

  // Solo mira si hay cookie: la validez del token se comprueba al entrar al panel.
  const account = token ? (
    <Link href="/panel" className="rounded-md bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800">
      Mi panel
    </Link>
  ) : (
    <Link href="/login" className="rounded-md bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800">
      Ingresar
    </Link>
  );

  return (
    <div className="flex flex-1 flex-col bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
          <Link href="/" className="leading-tight">
            <span className="block font-semibold text-slate-900">CEPRE UNAJMA</span>
            <span className="block text-xs text-slate-500">Centro Preuniversitario</span>
          </Link>
          <SiteNav className="hidden items-center gap-1 lg:flex" />
          <div className="flex items-center gap-2">
            {account}
            {/* Móvil: menú plegable sin JavaScript. */}
            <details className="relative lg:hidden">
              <summary className="cursor-pointer list-none rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-700">Menú</summary>
              <SiteNav className="absolute right-0 z-10 mt-2 flex w-56 flex-col rounded-lg border border-slate-200 bg-white p-2 shadow-lg" />
            </details>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-12">{children}</main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto grid max-w-6xl gap-6 px-4 py-8 text-sm text-slate-600 md:grid-cols-3">
          <div>
            <p className="font-medium text-slate-900">CEPRE UNAJMA</p>
            <p className="mt-1">Centro Preuniversitario de la Universidad Nacional José María Arguedas.</p>
          </div>
          {contact && (
            <>
              <div>
                <p className="font-medium text-slate-900">Oficina</p>
                {contact.office && <p className="mt-1">{contact.office}</p>}
                {contact.office_hours && <p>{contact.office_hours}</p>}
              </div>
              <div>
                <p className="font-medium text-slate-900">Contacto</p>
                {contact.phones.map((phone) => (
                  <p key={phone} className="mt-1">
                    <a href={`tel:${phone.replace(/\s/g, '')}`} className="hover:underline">
                      {phone}
                    </a>
                  </p>
                ))}
                {contact.email && (
                  <p>
                    <a href={`mailto:${contact.email}`} className="hover:underline">
                      {contact.email}
                    </a>
                  </p>
                )}
              </div>
            </>
          )}
        </div>
      </footer>
    </div>
  );
}
