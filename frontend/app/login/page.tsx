import type { Metadata } from 'next';
import Link from 'next/link';

import { StaffLoginForm } from './StaffLoginForm';

export const metadata: Metadata = { title: 'Iniciar sesión' };

// Códigos de error que llegan en ?error= (backend de Google o sesión vencida).
const ERROR_MESSAGES: Record<string, string> = {
  google_failed: 'No se pudo completar el inicio de sesión con Google. Inténtalo de nuevo.',
  email_not_verified: 'Tu correo de Google no está verificado.',
  account_inactive: 'Tu cuenta no está activa. Comunícate con la administración del CEPRE.',
  session_expired: 'Tu sesión expiró. Vuelve a iniciar sesión.',
};

export default async function LoginPage({ searchParams }: PageProps<'/login'>) {
  const { error, next } = await searchParams;
  const message = typeof error === 'string' ? (ERROR_MESSAGES[error] ?? ERROR_MESSAGES.google_failed) : null;

  return (
    <main className="flex flex-1 items-center justify-center bg-slate-50 px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <Link href="/" className="text-2xl font-semibold text-slate-900">
            SIGO-CEPRE
          </Link>
          <p className="mt-1 text-sm text-slate-600">CEPRE UNAJMA</p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
          {message && (
            <p role="alert" className="mb-4 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800">
              {message}
            </p>
          )}

          <h1 className="text-base font-semibold text-slate-900">Estudiantes</h1>
          <p className="mt-1 text-sm text-slate-600">Ingresa con tu cuenta de Google.</p>
          {/* <a> y no <Link>: es una redirección del servidor hacia Google. */}
          <a
            href="/auth/google"
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-md bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800"
          >
            Ingresar con Google
          </a>

          <div className="my-6 border-t border-slate-200" />

          <h2 className="text-base font-semibold text-slate-900">Personal del CEPRE</h2>
          <p className="mt-1 mb-4 text-sm text-slate-600">Administración, coordinación y docentes.</p>
          <StaffLoginForm next={typeof next === 'string' ? next : undefined} />
        </div>
      </div>
    </main>
  );
}
