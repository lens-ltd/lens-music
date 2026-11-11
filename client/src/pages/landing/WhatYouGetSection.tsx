import { useRef } from 'react';
import { useInView } from 'framer-motion';
import { LuCheck } from 'react-icons/lu';
import DashboardChart from '@/components/graphs/DashboardChart';
import { landingSectionClassName, reveal, sampleChartData } from './landingShared';
import { useI18n } from '@/i18n/i18n';

export default function WhatYouGetSection() {
  const { t } = useI18n();
  const included = [
    t('landing.value.earnings'),
    t('landing.value.payouts'),
    t('landing.value.codes'),
    t('landing.value.artists'),
    t('landing.value.status'),
  ];
  // Mount the chart on arrival so its line draws while someone is looking.
  const chartRef = useRef<HTMLDivElement>(null);
  const chartInView = useInView(chartRef, { once: true, margin: '0px 0px -20% 0px' });

  return (
    <section
      id="what-you-get"
      className={`${landingSectionClassName} bg-(--canvas)`}
      aria-labelledby="what-you-get-heading"
    >
      <div className="app-container grid items-center gap-14 lg:grid-cols-2 lg:gap-20">
        <div>
          <h2 id="what-you-get-heading" className="type-h2 max-w-[18ch]" {...reveal(0)}>
            {t('landing.value.title')}
          </h2>
          <p className="mt-4 max-w-[46ch] type-body-lg text-(--muted)">
            {t('landing.value.description')}
          </p>

          <ul className="mt-10 flex list-none flex-col gap-4 p-0" role="list">
            {included.map((item) => (
              <li key={item} className="flex items-start gap-3 type-body-lg">
                <LuCheck className="mt-0.5 size-5 shrink-0 text-(--signal)" aria-hidden="true" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <figure
          className="rounded-(--radius-card) bg-(--paper) p-6 sm:p-8"
          aria-label={t('landing.value.statementLabel')}
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="type-meta">{t('landing.value.statement')}</p>
              <p className="mt-2 type-price tabular">$2,055</p>
            </div>
            <span className="inline-flex h-6 items-center rounded-(--radius-pill) bg-(--success-soft) px-2.5 text-xs font-medium text-(--success)">
              {t('landing.value.paid')}
            </span>
          </div>

          <div ref={chartRef} className="-mx-2 mt-6 min-h-[180px]">
            {chartInView && (
              <DashboardChart data={sampleChartData} dataKey="month" height={180} showGrid />
            )}
          </div>

          <dl className="mt-6 grid grid-cols-2 gap-4">
            <div>
              <dt className="type-meta">{t('landing.value.topStore')}</dt>
              <dd className="mt-1 text-sm font-medium">Spotify</dd>
            </div>
            <div>
              <dt className="type-meta">{t('landing.value.sinceJanuary')}</dt>
              <dd className="mt-1 text-sm font-medium text-(--signal) tabular">+11.7%</dd>
            </div>
          </dl>
        </figure>
      </div>
    </section>
  );
}
