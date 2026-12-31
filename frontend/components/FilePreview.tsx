import Image from 'next/image';

/**
 * Documento o comprobante privado: se sirve por el proxy /api (con la sesión).
 * Las imágenes se ven en miniatura; los PDF se abren en otra pestaña.
 */
export function FilePreview({ href, name, mime }: { href: string; name: string; mime?: string | null }) {
  const isImage = mime ? mime.startsWith('image/') : /\.(jpe?g|png)$/i.test(name);

  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="group block rounded-md border border-slate-200 bg-white p-2 hover:border-teal-700">
      {isImage ? (
        <div className="relative aspect-[4/3] overflow-hidden rounded bg-slate-100">
          {/* Archivo privado servido por el proxy: sin el optimizador de imágenes de Next. */}
          <Image src={href} alt={name} fill unoptimized className="object-contain" />
        </div>
      ) : (
        <div className="flex aspect-[4/3] items-center justify-center rounded bg-slate-100 text-sm font-medium text-slate-500">PDF</div>
      )}
      <p className="mt-1 truncate text-xs text-slate-600 group-hover:text-teal-800">{name}</p>
    </a>
  );
}
