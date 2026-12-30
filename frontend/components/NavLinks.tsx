'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

import type { NavItem } from '@/lib/navigation';

export function NavLinks({ items }: { items: NavItem[] }) {
  const pathname = usePathname();

  return (
    <ul className="space-y-1">
      {items.map((item) => {
        if (!item.ready) {
          return (
            <li key={item.href}>
              <span className="flex items-center justify-between rounded-md px-3 py-2 text-sm text-slate-400" title="Disponible en un próximo paso">
                {item.label}
                <span className="text-[10px] uppercase tracking-wide">Próximamente</span>
              </span>
            </li>
          );
        }

        const active = item.href === '/panel' ? pathname === '/panel' : pathname.startsWith(item.href);

        return (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={`block rounded-md px-3 py-2 text-sm ${
                active ? 'bg-teal-50 font-medium text-teal-800' : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              {item.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
