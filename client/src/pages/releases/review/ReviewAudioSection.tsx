import SectionCard from '@/components/layout/SectionCard';
import { useI18n } from '@/i18n/i18n';
import { Track } from '@/types/models/track.types';
import { useRef } from 'react';

/** A player per track, so the reviewer can listen without leaving the page. */
const ReviewAudioSection = ({ tracks }: { tracks: Track[] }) => {
  const { t } = useI18n();
  const list = useRef<HTMLOListElement>(null);

  // Starting one track stops the others.
  const stopOthers = (playing: HTMLAudioElement) => {
    list.current?.querySelectorAll('audio').forEach((player) => {
      if (player !== playing) player.pause();
    });
  };

  return (
    <SectionCard title={t('pages.review.listen.title')} description={t('pages.review.listen.description')}>
      {tracks.length === 0 ? (
        <p className="type-body text-(--muted)">{t('pages.review.listen.empty')}</p>
      ) : (
        <ol ref={list} className="flex flex-col gap-4">
          {tracks.map((track) => {
            const file =
              track.audioFiles?.find((audio) => audio.isPrimary) ?? track.audioFiles?.[0];
            const title = track.titleVersion ? `${track.title} (${track.titleVersion})` : track.title;
            return (
              <li key={track.id} className="flex flex-col gap-1.5">
                <span className="type-body text-(--ink) [overflow-wrap:anywhere]">
                  {track.trackNumber}. {title}
                </span>
                {file ? (
                  <audio
                    controls
                    preload="none"
                    src={file.storagePath}
                    aria-label={t('pages.review.listen.player', { title })}
                    className="w-full"
                    onPlay={(event) => stopOthers(event.currentTarget)}
                  />
                ) : (
                  <span className="type-caption text-(--danger)">{t('pages.review.listen.missing')}</span>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </SectionCard>
  );
};

export default ReviewAudioSection;
