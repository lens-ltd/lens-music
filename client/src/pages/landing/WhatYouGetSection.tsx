import { LuCheck } from 'react-icons/lu';
import DashboardChart from '@/components/graphs/DashboardChart';
import { comingTagClassName, landingSectionClassName, sampleChartData } from './landingShared';
import { useI18n } from '@/i18n/i18n';

export default function WhatYouGetSection() {
  const { t } = useI18n();
  // What exists today first; earnings and payouts are not built yet.
  const included = [
    { label: t('landing.value.codes'), coming: false },
    { label: t('landing.value.artists'), coming: false },
    { label: t('landing.value.status'), coming: false },
    { label: t('landing.value.earnings'), coming: true },
    { label: t('landing.value.payouts'), coming: true },
  ];

  return (
    <section
      id="what-you-get"
      className={landingSectionClassName}
      aria-labelledby="what-you-get-heading"
    >
      <div className="app-container grid items-center gap-14 lg:grid-cols-2 lg:gap-20">
        <div>
          <h2 id="what-you-get-heading" className="type-display max-w-[18ch]">
            {t('landing.value.title')}
          </h2>
          <p className="mt-4 max-w-[46ch] type-body-lg text-(--muted)">
            {t('landing.value.description')}
          </p>

          <ul className="mt-10 flex list-none flex-col gap-4 p-0" role="list">
            {included.map(({ label, coming }) => (
              <li key={label} className="flex items-start gap-3 type-body-lg">
                <LuCheck
                  className={`mt-0.5 size-5 shrink-0 ${coming ? 'text-(--disabled-fg)' : 'text-(--signal)'}`}
                  aria-hidden="true"
                />
                <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className={coming ? 'text-(--muted)' : undefined}>{label}</span>
                  {coming && <span className={comingTagClassName}>{t('landing.coming')}</span>}
                </span>
              </li>
            ))}
          </ul>
        </div>

        <figure
          className="rounded-md bg-(--surface) p-6 sm:p-8"
          aria-label={t('landing.value.statementLabel')}
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="type-meta">{t('landing.value.statement')}</p>
              <p className="mt-2 type-price tabular">$2,055</p>
            </div>
            <span className={`${comingTagClassName} bg-(--paper)`}>{t('landing.coming')}</span>
          </div>

          <div className="-mx-2 mt-6 min-h-[180px]">
            <DashboardChart data={sampleChartData} dataKey="month" height={180} showGrid />
          </div>

          <dl className="mt-6 grid grid-cols-2 gap-4">
            <div>
              <dt className="type-meta">{t('landing.value.topStore')}</dt>
              <dd className="mt-1 type-body">Spotify</dd>
            </div>
            <div>
              <dt className="type-meta">{t('landing.value.sinceJanuary')}</dt>
              <dd className="mt-1 type-body text-(--signal) tabular">+11.7%</dd>
            </div>
          </dl>
        </figure>
      </div>
    </section>
  );
}
