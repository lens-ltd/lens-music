import type { IconType } from 'react-icons';
import {
  SiApplemusic,
  SiAudiomack,
  SiDeezer,
  SiSpotify,
  SiTidal,
  SiYoutubemusic,
} from 'react-icons/si';

export interface Store {
  name: string;
  icon: IconType;
}

/** Official brand marks, rendered in ink to stay inside the palette. */
export const stores: Store[] = [
  { name: 'Spotify', icon: SiSpotify },
  { name: 'Apple Music', icon: SiApplemusic },
  { name: 'YouTube Music', icon: SiYoutubemusic },
  { name: 'Tidal', icon: SiTidal },
  { name: 'Deezer', icon: SiDeezer },
  { name: 'Audiomack', icon: SiAudiomack },
];

/** Vertical rhythm shared by every landing section. */
export const landingSectionClassName = 'py-20 md:py-28';

/** Marks a feature the product does not have yet. */
export const comingTagClassName =
  'inline-flex h-5.5 shrink-0 items-center rounded-md bg-(--surface) px-2 type-body-sm text-(--muted)';

export const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
