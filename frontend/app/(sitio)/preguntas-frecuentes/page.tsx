import type { Metadata } from 'next';

import { EmptyState, PageIntro, PlainText } from '@/components/site/content';
import { publicFetch } from '@/lib/public-api';
import type { Faq } from '@/lib/types';

export const metadata: Metadata = { title: 'Preguntas frecuentes' };

const CATEGORIES: Record<Faq['category'], string> = {
  matricula: 'Inscripción',
  pagos: 'Pagos',
  examen: 'Exámenes',
  horarios: 'Horarios',
  general: 'Información general',
};

export default async function FaqPage() {
  const faqs = await publicFetch<Faq[]>('/faqs');
  const groups = (Object.keys(CATEGORIES) as Faq['category'][])
    .map((category) => ({ category, items: faqs.filter((f) => f.category === category) }))
    .filter((g) => g.items.length > 0);

  return (
    <>
      <PageIntro title="Preguntas frecuentes">
        <p>Inscripción, pagos, exámenes y más. Si no encuentras tu respuesta, comunícate con la oficina del CEPRE.</p>
      </PageIntro>

      <div className="py-8">
        {groups.length === 0 && <EmptyState>Aún no hay preguntas publicadas.</EmptyState>}

        {groups.length > 1 && (
          <nav aria-label="Categorías" className="mb-6 flex flex-wrap gap-2 text-sm">
            {groups.map((g) => (
              <a key={g.category} href={`#${g.category}`} className="rounded-full border border-slate-300 bg-white px-3 py-1 text-slate-700 hover:bg-slate-100">
                {CATEGORIES[g.category]}
              </a>
            ))}
          </nav>
        )}

        <div className="space-y-8">
          {groups.map((g) => (
            <section key={g.category} id={g.category} className="scroll-mt-4">
              <h2 className="mb-3 text-lg font-semibold text-slate-900">{CATEGORIES[g.category]}</h2>
              <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
                {g.items.map((faq) => (
                  <details key={faq.question} className="group px-4 py-3">
                    <summary className="flex cursor-pointer list-none items-start justify-between gap-4 font-medium text-slate-900">
                      {faq.question}
                      <span aria-hidden className="text-slate-400 transition group-open:rotate-45">+</span>
                    </summary>
                    <PlainText text={faq.answer} className="mt-2 text-sm text-slate-700" />
                  </details>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    </>
  );
}
