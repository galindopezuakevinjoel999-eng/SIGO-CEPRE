'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

export const SITE_LINKS = [
  { href: '/', label: 'Inicio' },
  { href: '/carreras', label: 'Carreras' },
  { href: '/noticias', label: 'Noticias' },
  { href: '/comunicados', label: 'Comunicados' },
  { href: '/preguntas-frecuentes', label: 'Preguntas frecuentes' },
];

/** Enlaces del sitio con el actual resaltado. */
export function SiteNav({ className = '' }: { className?: string }) {
  const pathname = usePathname();

  return (
    <nav className={className}>
      {SITE_LINKS.map(({ href, label }) => {
        const active = href === '/' ? pathname === '/' : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? 'page' : undefined}
            className={`rounded-md px-3 py-2 text-sm ${active ? 'font-medium text-teal-800' : 'text-slate-600 hover:text-slate-900'}`}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
