import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="mx-auto max-w-md flex-1 px-4 py-20 text-center">
      <h1 className="text-xl font-semibold text-slate-900">Página no encontrada</h1>
      <p className="mt-2 text-slate-600">Puede que el contenido ya no esté publicado.</p>
      <Link href="/" className="mt-6 inline-block rounded-md bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800">
        Volver al inicio
      </Link>
    </main>
  );
}
