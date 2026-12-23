import { useEffect, useId, useRef, useState } from 'react';
import {
  motion,
  useAnimationFrame,
  useMotionValue,
  type MotionValue,
} from 'framer-motion';
import { LuRotateCcw } from 'react-icons/lu';
import Button from '@/components/inputs/Button';
import { stores, prefersReducedMotion } from './landingShared';
import { useI18n } from '@/i18n/i18n';

type DeliveryState = 'queued' | 'sending' | 'live';

const deliveryStores = stores.slice(0, 5);

/**
 * Featured release: "The Greatest" by Skid, a Lens artist
 * (https://open.spotify.com/album/5YiyXQl0htFHCDNL0EAuLw). Cover is self-hosted.
 */
const featuredRelease = {
  title: 'The Greatest',
  artist: 'Skid',
  coverUrl: '/images/releases/skid-the-greatest.jpg',
};
const START_DELAY_MS = 900;
const STEP_MS = 620;
/** 33⅓ rpm, in degrees per second. */
const RECORD_SPEED = 200;
const glide = [0.22, 1, 0.36, 1] as const;

/**
 * Plays once on load: the record leaves its sleeve, then each store moves from
 * queued to sending to live, one after another. With reduced motion, every
 * store starts live. `liveCount` is -1 until the delivery starts.
 */
function useDeliverySequence(count: number) {
  const [reduced] = useState(prefersReducedMotion);
  const [liveCount, setLiveCount] = useState(() => (reduced ? count : -1));

  useEffect(() => {
    if (liveCount >= count) return;
    const timer = window.setTimeout(
      () => setLiveCount((n) => n + 1),
      liveCount < 0 ? START_DELAY_MS : STEP_MS,
    );
    return () => window.clearTimeout(timer);
  }, [count, liveCount]);

  return {
    reduced,
    started: liveCount >= 0,
    done: liveCount >= count,
    replay: () => setLiveCount(-1),
    stateFor: (index: number): DeliveryState =>
      index < liveCount ? 'live' : index === liveCount ? 'sending' : 'queued',
  };
}

/** Spins up and down like a turntable platter instead of snapping on and off. */
function useTurntable(playing: boolean): MotionValue<number> {
  const rotate = useMotionValue(0);
  const speed = useRef(0);

  useAnimationFrame((_, delta) => {
    const target = playing ? RECORD_SPEED : 0;
    speed.current += (target - speed.current) * Math.min(1, delta / 700);
    if (!playing && speed.current < 1) {
      speed.current = 0;
      return;
    }
    rotate.set((rotate.get() + (speed.current * delta) / 1000) % 360);
  });

  return rotate;
}

const grooves = [47, 43, 39, 35, 31, 27, 23];

function Record({ rotate }: { rotate: MotionValue<number> }) {
  const clipId = useId();
  return (
    <motion.svg viewBox="0 0 100 100" className="size-full" style={{ rotate }} aria-hidden="true">
      <circle cx="50" cy="50" r="50" fill="var(--ink)" />
      {grooves.map((r) => (
        <circle key={r} cx="50" cy="50" r={r} fill="none" stroke="var(--paper)" strokeOpacity="0.09" strokeWidth="0.6" />
      ))}
      <clipPath id={clipId}>
        <circle cx="50" cy="50" r="17" />
      </clipPath>
      <image
        href={featuredRelease.coverUrl}
        x="33"
        y="33"
        width="34"
        height="34"
        preserveAspectRatio="xMidYMid slice"
        clipPath={`url(#${clipId})`}
      />
      <circle cx="50" cy="50" r="1.8" fill="var(--paper)" />
    </motion.svg>
  );
}

export default function HeroSection() {
  const { t } = useI18n();
  const stateLabel: Record<DeliveryState, string> = {
    queued: t('landing.hero.queued'),
    sending: t('landing.hero.sending'),
    live: t('landing.hero.live'),
  };
  const { reduced, started, done, replay, stateFor } =
    useDeliverySequence(deliveryStores.length);
  const rotate = useTurntable(started && !done && !reduced);

  return (
    <section
      id="hero"
      // On a desktop the whole hero, under the fixed header, fits one screen with a
      // little room left, so the card's measures follow the screen's height.
      className={[
        'pt-28 pb-12 [--gap:1.25rem] [--pad:1.5rem] [--row:3.25rem] [--sleeve:11rem]',
        'sm:[--pad:2rem] sm:[--sleeve:15rem]',
        'lg:flex lg:h-svh lg:max-h-[60rem] lg:min-h-[35rem] lg:flex-col lg:pt-16 lg:pb-6',
        'lg:[--gap:clamp(0.625rem,2svh,1.5rem)] lg:[--pad:clamp(1rem,2.8svh,2rem)]',
        'lg:[--row:clamp(2rem,5svh,3.25rem)] lg:[--sleeve:clamp(7.5rem,23svh,15rem)]',
      ].join(' ')}
      aria-labelledby="hero-heading"
    >
      <div className="app-container grid items-center gap-14 lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,560px)] lg:gap-16 lg:pt-(--gap)">
        <header>
          <h1
            id="hero-heading"
            className="type-hero max-w-[15ch] text-balance text-(--ink)"
          >
            {t('landing.hero.title')}
          </h1>
          <p className="mt-(--gap) max-w-[46ch] type-lead text-(--muted)">
            {t('landing.hero.description')}
          </p>

          <div className="mt-8 lg:mt-[calc(var(--gap)*1.5)]">
            <Button route="/auth/signup" primary size="lg">
              {t('nav.createAccount')}
            </Button>
          </div>
        </header>

        <figure
          className="rounded-md bg-(--surface) p-(--pad)"
          aria-label={t('landing.hero.deliveryLabel', {
            title: featuredRelease.title,
            artist: featuredRelease.artist,
          })}
        >
          <div className="relative h-(--sleeve) w-[calc(var(--sleeve)*1.5)]">
            <motion.div
              className="absolute top-[calc(var(--sleeve)*0.025)] left-[calc(var(--sleeve)*0.025)] size-[calc(var(--sleeve)*0.95)]"
              initial={false}
              animate={{ x: started ? '50%' : 0 }}
              transition={{ duration: reduced ? 0 : 1.1, ease: glide }}
            >
              <Record rotate={rotate} />
            </motion.div>
            <img
              src={featuredRelease.coverUrl}
              alt={t('landing.hero.coverAlt', { title: featuredRelease.title })}
              width={240}
              height={240}
              className="relative size-(--sleeve) rounded-md object-cover"
            />
          </div>

          <div className="mt-(--gap) min-w-0">
            <p className="type-h2 truncate">{featuredRelease.title}</p>
            <p className="flex flex-wrap items-baseline gap-x-3">
              <span className="type-body-lg text-(--ink)">{featuredRelease.artist}</span>
              <span className="type-meta">{t('landing.hero.albumDetails')}</span>
            </p>
          </div>

          <ul className="mt-(--gap) flex list-none flex-col divide-y divide-(--line) p-0" role="list">
            {deliveryStores.map(({ name, icon: StoreMark }, index) => {
              const state = stateFor(index);
              return (
                <li
                  key={name}
                  className="relative flex h-(--row) items-center gap-3 overflow-hidden"
                >
                  <StoreMark className="size-5 shrink-0 text-(--ink)" aria-hidden="true" />
                  <span className="flex-1 type-body-lg text-(--ink)">{name}</span>
                  <span
                    className={
                      state === 'live'
                        ? 'inline-flex items-center gap-1.5 type-body-lg text-(--signal)'
                        : 'type-body-lg text-(--muted)'
                    }
                  >
                    {state === 'live' && (
                      <motion.span
                        className="size-1.5 rounded-full bg-(--signal)"
                        initial={reduced ? false : { scale: 0 }}
                        animate={{ scale: 1 }}
                        transition={{ type: 'spring', stiffness: 600, damping: 18 }}
                        aria-hidden="true"
                      />
                    )}
                    {stateLabel[state]}
                  </span>
                  {state === 'sending' && (
                    <motion.span
                      className="absolute inset-x-0 bottom-0 h-px origin-left bg-(--signal)"
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: 1 }}
                      transition={{ duration: STEP_MS / 1000, ease: 'linear' }}
                      aria-hidden="true"
                    />
                  )}
                </li>
              );
            })}
          </ul>

          <figcaption className="mt-(--gap) flex items-start justify-between gap-4">
            <span className="type-meta">
              {t('landing.hero.caption')}
            </span>
            {done && !reduced && (
              <motion.button
                type="button"
                onClick={replay}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-md type-body-sm text-(--signal) hover:text-(--signal-hover)"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.6, duration: 0.4 }}
              >
                <LuRotateCcw className="size-3.5" aria-hidden="true" />
                {t('landing.hero.replay')}
              </motion.button>
            )}
          </figcaption>
        </figure>
      </div>

      <div className="app-container mt-14 lg:mt-(--gap)">
        <h2 className="sr-only">{t('landing.hero.storesHeading')}</h2>
        <ul className="flex list-none flex-wrap items-center gap-x-10 gap-y-4 p-0" role="list">
          {stores.map(({ name, icon: StoreMark }) => (
            <li key={name} className="flex items-center gap-2 text-(--ink)">
              <StoreMark className="size-5" aria-hidden="true" />
              <span className="type-body">{name}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
