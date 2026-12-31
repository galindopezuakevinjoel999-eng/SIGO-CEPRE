import Link from 'next/link';

import { CycleDates, CyclePlans, EnrollmentBadge } from '@/components/site/CycleInfo';
import { AnnouncementItem, NewsCard, SiteSection } from '@/components/site/content';
import { Card } from '@/components/ui';
import { publicFetch } from '@/lib/public-api';
import type { HomeBlock, PublicHome } from '@/lib/types';

/** Solo enlaces a páginas del sitio o webs http(s) (la API ya lo valida; doble resguardo). */
function safeHref(href: string | undefined): string | null {
  return href && /^(\/(?![/\\])|https?:\/\/)/i.test(href) ? href : null;
}

/**
 * Portada. Los textos del banner y del llamado final salen de los bloques que
 * edita el administrador (MongoDB); fechas, montos y vacantes salen siempre
 * del ciclo activo para que coincidan con lo que aplica el sistema.
 */
export default async function HomePage() {
  const home = await publicFetch<PublicHome>('/home');
  const block = (type: HomeBlock['type']) => home.blocks.find((b) => b.type === type);
  const banner = block('banner')?.data;
  const cta = block('cta')?.data;
  const bannerHref = safeHref(banner?.cta?.href);
  const ctaHref = safeHref(cta?.cta?.href);
  const showDates = Boolean(block('fechas')) && home.cycle;
  const showCareers = Boolean(block('carreras')) && home.career_groups.length > 0;
  const { cycle } = home;

  return (
    <>
      <section className="-mx-4 bg-teal-800 px-4 py-14 text-white md:py-20">
        <div className="mx-auto max-w-6xl">
          {cycle && (
            <p className="mb-4 text-sm text-teal-100">
              {cycle.name} · <span className="font-medium text-white">{cycle.enrollment_open ? 'Inscripción abierta' : 'Inscripción cerrada'}</span>
            </p>
          )}
          <h1 className="max-w-3xl text-3xl font-semibold md:text-5xl">{banner?.title ?? 'CEPRE UNAJMA'}</h1>
          {banner?.subtitle && <p className="mt-3 max-w-2xl text-lg text-teal-50">{banner.subtitle}</p>}
          {banner?.text && <p className="mt-4 max-w-2xl text-teal-100">{banner.text}</p>}
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href={bannerHref ?? '/login'} className="rounded-md bg-white px-5 py-2.5 text-sm font-medium text-teal-900 hover:bg-teal-50">
              {(bannerHref && banner?.cta?.label) || 'Inscríbete'}
            </Link>
            <Link href="/carreras" className="rounded-md border border-teal-300 px-5 py-2.5 text-sm font-medium text-white hover:bg-teal-700">
              Ver carreras
            </Link>
          </div>
        </div>
      </section>

      {home.announcements.length > 0 && (
        <SiteSection
          title="Comunicados vigentes"
          action={
            <Link href="/comunicados" className="text-sm text-teal-800 hover:underline">
              Ver todos
            </Link>
          }
        >
          <div className="grid gap-3 md:grid-cols-2">
            {home.announcements.map((a) => (
              <AnnouncementItem key={a.id} announcement={a} />
            ))}
          </div>
        </SiteSection>
      )}

      {showDates && cycle && (
        <SiteSection title={`${cycle.name}`} action={<EnrollmentBadge cycle={cycle} />}>
          <div className="grid gap-4 md:grid-cols-2">
            <Card title="Fechas">
              <CycleDates cycle={cycle} />
            </Card>
            <Card title="Costo del ciclo">
              <CyclePlans cycle={cycle} />
              <p className="mt-4 text-xs text-slate-500">
                {home.contact.payment_place ? `Pagas en la ${home.contact.payment_place}. ` : ''}Eliges la modalidad con tu primer pago.
              </p>
            </Card>
          </div>
        </SiteSection>
      )}

      {showCareers && (
        <SiteSection
          title="Nuestras carreras"
          action={
            <Link href="/carreras" className="text-sm text-teal-800 hover:underline">
              Ver detalle y vacantes
            </Link>
          }
        >
          <div className="grid gap-4 md:grid-cols-3">
            {home.career_groups.map((group) => (
              <Card key={group.group} title={`Grupo ${group.group} · ${group.label}`}>
                <ul className="space-y-1 text-sm text-slate-700">
                  {group.careers.map((career) => (
                    <li key={career.code}>{career.name}</li>
                  ))}
                </ul>
              </Card>
            ))}
          </div>
        </SiteSection>
      )}

      {home.latest_news.length > 0 && (
        <SiteSection
          title="Últimas noticias"
          action={
            <Link href="/noticias" className="text-sm text-teal-800 hover:underline">
              Ver todas
            </Link>
          }
        >
          <div className="grid gap-4 md:grid-cols-3">
            {home.latest_news.map((news) => (
              <NewsCard key={news.id} news={news} />
            ))}
          </div>
        </SiteSection>
      )}

      {cta && (
        <section className="my-10 rounded-lg border border-slate-200 bg-white p-6 md:flex md:items-center md:justify-between md:gap-6">
          <div>
            {cta.title && <h2 className="text-lg font-semibold text-slate-900">{cta.title}</h2>}
            {cta.text && <p className="mt-1 text-slate-600">{cta.text}</p>}
          </div>
          {cta.cta && ctaHref && (
            <Link href={ctaHref} className="mt-4 inline-block shrink-0 rounded-md bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 md:mt-0">
              {cta.cta.label}
            </Link>
          )}
        </section>
      )}
    </>
  );
}
