import { useEffect, useId, useState } from 'react';
import { useReducedMotion, useSpring } from 'framer-motion';
import { landingSectionClassName } from './landingShared';
import { useI18n } from '@/i18n/i18n';

const ARTIST_SHARE = 0.85;

const formatUsd = (value: number, locale: string) =>
  value.toLocaleString(locale, {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: value < 10 ? 2 : 0,
    maximumFractionDigits: value < 10 ? 2 : 0,
  });

/** A dollar amount that eases to its new value when the slider moves. */
function Amount({ value, locale }: { value: number; locale: string }) {
  const reduced = useReducedMotion();
  const spring = useSpring(value, { stiffness: 260, damping: 32 });
  const [shown, setShown] = useState(value);

  useEffect(() => {
    if (reduced) {
      setShown(value);
      return;
    }
    spring.set(value);
  }, [reduced, spring, value]);

  useEffect(() => spring.on('change', setShown), [spring]);

  return <>{formatUsd(reduced ? value : shown, locale)}</>;
}

export default function PricingSection() {
  const { t, locale } = useI18n();
  const [earned, setEarned] = useState(100);
  const sliderId = useId();

  const yours = earned * ARTIST_SHARE;
  const lens = earned - yours;

  return (
    <section
      id="pricing"
      className={landingSectionClassName}
      aria-labelledby="pricing-heading"
    >
      <div className="app-container">
        <h2 id="pricing-heading" className="type-display">
          {t('landing.pricing.title')}
        </h2>
        <p className="mt-4 max-w-[52ch] type-body-lg text-(--muted)">
          {t('landing.pricing.description')}
        </p>

        <figure className="mt-14" aria-label={t('landing.pricing.figureLabel')}>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-8">
            <label htmlFor={sliderId} className="type-body-lg">
              {t('landing.pricing.whenEarns')}{' '}
              <span className="type-emphasis tabular">{formatUsd(earned, locale)}</span>
            </label>
            <input
              id={sliderId}
              type="range"
              min={10}
              max={5000}
              step={10}
              value={earned}
              onChange={(event) => setEarned(Number(event.target.value))}
              aria-valuetext={t('landing.pricing.earned', { amount: formatUsd(earned, locale) })}
              className="h-10 w-full cursor-pointer accent-(--signal) sm:max-w-80"
            />
          </div>

          <div
            className="mt-4 flex h-20 overflow-hidden rounded-md bg-(--surface)"
            role="img"
            aria-label={t('landing.pricing.splitLabel', {
              artist: formatUsd(yours, locale),
              lens: formatUsd(lens, locale),
            })}
          >
            <div
              className="flex items-center overflow-hidden bg-(--ink) text-white"
              style={{ width: `${ARTIST_SHARE * 100}%` }}
            >
              <span className="pl-5 type-h3 type-emphasis whitespace-nowrap tabular">
                <Amount value={yours} locale={locale} />
              </span>
            </div>
            <div className="flex flex-1 items-center justify-center overflow-hidden bg-(--signal) text-white">
              <span className="type-h3 type-emphasis whitespace-nowrap tabular max-sm:type-body">
                <Amount value={lens} locale={locale} />
              </span>
            </div>
          </div>
          <figcaption className="mt-3 flex justify-between gap-4 type-body">
            <span>{t('landing.pricing.paidToYou')}</span>
            <span className="text-(--signal)">Lens</span>
          </figcaption>
        </figure>
      </div>
    </section>
  );
}
