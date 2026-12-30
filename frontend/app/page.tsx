import Link from 'next/link';

/** Portada provisional: el sitio público (noticias, comunicados, FAQ) es el paso 3.3. */
export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 bg-slate-50 px-4 text-center">
      <div>
        <h1 className="text-3xl font-semibold text-slate-900">SIGO-CEPRE</h1>
        <p className="mt-2 text-slate-600">Sistema de gestión del Centro Preuniversitario de la UNAJMA</p>
      </div>
      <Link href="/login" className="rounded-md bg-teal-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-teal-800">
        Iniciar sesión
      </Link>
    </main>
  );
}
