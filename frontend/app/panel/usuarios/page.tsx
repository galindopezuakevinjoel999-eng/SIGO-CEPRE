import type { Metadata } from 'next';
import Link from 'next/link';

import { Pagination, param } from '@/components/Pagination';
import { Badge, Card, PageHeader, ROLE_LABEL, Tabs, inputClass } from '@/components/ui';
import { apiFetch, requireUser } from '@/lib/api';
import type { Paginated, UserRow } from '@/lib/types';

export const metadata: Metadata = { title: 'Usuarios' };

const ROLE_TABS = [
  { value: '', label: 'Todos' },
  { value: 'admin', label: 'Administración' },
  { value: 'coordinador', label: 'Coordinación' },
  { value: 'docente', label: 'Docentes' },
  { value: 'estudiante', label: 'Estudiantes' },
];

/** Cuentas del sistema. Los estudiantes se registran solos con Google; el personal lo crea administración. */
export default async function UsersPage({ searchParams }: PageProps<'/panel/usuarios'>) {
  const me = await requireUser(['admin']);
  const sp = await searchParams;
  const role = ROLE_TABS.some((t) => t.value === param(sp.rol)) ? (param(sp.rol) ?? '') : '';
  const q = param(sp.q);
  const status = param(sp.estado) === 'inactive' ? 'inactive' : param(sp.estado) === 'active' ? 'active' : undefined;
  const page = Math.max(1, Number(param(sp.page)) || 1);

  const query = new URLSearchParams({ page: String(page) });
  if (role) query.set('role', role);
  if (q) query.set('q', q);
  if (status) query.set('status', status);
  const users = await apiFetch<Paginated<UserRow>>(`/users?${query}`);

  const tabHref = (value: string) => {
    const qs = new URLSearchParams();
    if (value) qs.set('rol', value);
    if (q) qs.set('q', q);
    if (status) qs.set('estado', status);
    const s = qs.toString();
    return s ? `/panel/usuarios?${s}` : '/panel/usuarios';
  };

  return (
    <div className="max-w-5xl">
      <PageHeader title="Usuarios" description="Los estudiantes crean su cuenta al ingresar con Google. Aquí se crean las cuentas del personal y se desactivan las que ya no deben entrar.">
        <Link href="/panel/usuarios/nuevo" className="rounded-md bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800">
          Nuevo usuario
        </Link>
      </PageHeader>

      <Tabs items={ROLE_TABS.map((t) => ({ href: tabHref(t.value), label: t.label, active: t.value === role }))} />

      <form action="/panel/usuarios" className="mb-4 flex flex-wrap gap-2">
        {role && <input type="hidden" name="rol" value={role} />}
        <label htmlFor="q" className="sr-only">
          Buscar
        </label>
        <input id="q" name="q" defaultValue={q} placeholder="Nombre, correo o DNI" className={`${inputClass} mt-0 max-w-xs`} />
        <label htmlFor="estado" className="sr-only">
          Estado
        </label>
        <select id="estado" name="estado" defaultValue={status ?? ''} className={`${inputClass} mt-0 max-w-[12rem]`}>
          <option value="">Activos e inactivos</option>
          <option value="active">Solo activos</option>
          <option value="inactive">Solo inactivos</option>
        </select>
        <button type="submit" className="rounded-md border border-slate-300 bg-white px-4 text-sm text-slate-700 hover:bg-slate-50">
          Filtrar
        </button>
      </form>

      <Card className="p-0 md:p-0">
        {users.data.length === 0 ? (
          <p className="p-4 text-sm text-slate-600">No hay usuarios con estos filtros.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Nombre</th>
                  <th className="px-4 py-3 font-medium">Rol</th>
                  <th className="px-4 py-3 font-medium">DNI</th>
                  <th className="px-4 py-3 font-medium">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.data.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <Link href={`/panel/usuarios/${u.id}`} className="font-medium text-teal-800 hover:underline">
                        {u.name}
                      </Link>
                      {u.id === me.id && <span className="ml-2 text-xs text-slate-500">(tú)</span>}
                      <p className="text-xs text-slate-500">{u.email}</p>
                    </td>
                    <td className="px-4 py-3">{ROLE_LABEL[u.role] ?? u.role}</td>
                    <td className="px-4 py-3 tabular-nums">{u.dni ?? '—'}</td>
                    <td className="px-4 py-3">{u.status === 'active' ? <Badge tone="success">Activo</Badge> : <Badge tone="danger">Inactivo</Badge>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Pagination basePath="/panel/usuarios" params={{ rol: role || undefined, q, estado: status }} page={users.current_page} lastPage={users.last_page} />
    </div>
  );
}
