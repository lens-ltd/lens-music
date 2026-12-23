import Button from '@/components/inputs/Button';
import { API_URL } from '@/constants/environments.constants';
import { useI18n } from '@/i18n/i18n';
import { useLazyGetAudioLinkQuery } from '@/state/api/apiQuerySlice';
import { apiErrorMessage } from '@/utils/api-error';
import { useCallback, useEffect, useRef, useState } from 'react';
import { LuPlay } from 'react-icons/lu';

interface AudioPlayerProps {
  trackId: string;
  audioFileId: string;
  /** What is playing, for screen readers. */
  title: string;
  /**
   * Show the player at once. Otherwise a button asks for the audio, so a page
   * with many tracks opens none of them by itself.
   */
  ready?: boolean;
  audioRef?: (node: HTMLAudioElement | null) => void;
  onPlay?: (player: HTMLAudioElement) => void;
}

/** The player often sits in a grey row, where a grey button would not show. */
const ON_GREY = 'border border-(--line) bg-(--paper)';

/** A failure this soon after a new link is not an expired link. */
const NEW_LINK_MS = 5000;

/**
 * Plays one private audio file. Its link works for 10 minutes; when it has
 * expired the player asks for another and goes on from the same place.
 */
const AudioPlayer = ({ trackId, audioFileId, title, ready = false, audioRef, onPlay }: AudioPlayerProps) => {
  const { t } = useI18n();
  const [getLink, { isFetching }] = useLazyGetAudioLinkQuery();
  const [src, setSrc] = useState<string>();
  const [problem, setProblem] = useState<string | null>(null);
  const loadedAt = useRef(0);
  const position = useRef({ time: 0, playing: false });
  const resume = useRef<{ time: number; playing: boolean } | null>(null);

  const load = useCallback(async () => {
    setProblem(null);
    try {
      const { data } = await getLink({ trackId, audioFileId }).unwrap();
      loadedAt.current = Date.now();
      setSrc(`${API_URL}${data.path}`);
    } catch (error) {
      setProblem(apiErrorMessage(error, t('audio.failed')));
    }
  }, [audioFileId, getLink, t, trackId]);

  useEffect(() => {
    if (ready) void load();
    // Another file, another link; a change of language is not a reason to load again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, trackId, audioFileId]);

  const onError = (player: HTMLAudioElement) => {
    if (Date.now() - loadedAt.current < NEW_LINK_MS) {
      setProblem(t('audio.failed'));
      return;
    }
    resume.current = { time: player.currentTime || position.current.time, playing: position.current.playing };
    void load();
  };

  const onLoaded = (player: HTMLAudioElement) => {
    const from = resume.current;
    resume.current = null;
    if (!from) return;
    player.currentTime = from.time;
    if (from.playing) void player.play().catch(() => undefined);
  };

  return (
    <div className="flex flex-col items-start gap-2">
      {ready || src ? (
        <audio
          ref={audioRef}
          src={src}
          controls
          autoPlay={!ready}
          preload="metadata"
          aria-label={t('audio.player', { title })}
          className="w-full"
          onPlay={(event) => {
            position.current.playing = true;
            onPlay?.(event.currentTarget);
          }}
          onPause={(event) => {
            // A player that breaks down also pauses; that is not the listener's choice.
            if (!event.currentTarget.error) position.current.playing = false;
          }}
          onTimeUpdate={(event) => {
            position.current.time = event.currentTarget.currentTime;
          }}
          onLoadedMetadata={(event) => onLoaded(event.currentTarget)}
          onError={(event) => onError(event.currentTarget)}
        />
      ) : (
        !problem && (
          <Button size="sm" className={ON_GREY} icon={LuPlay} isLoading={isFetching} onClick={() => void load()}>
            <span aria-hidden="true">{t('audio.listen')}</span>
            <span className="sr-only">{t('audio.player', { title })}</span>
          </Button>
        )
      )}
      {problem && (
        <p role="alert" className="flex flex-wrap items-center gap-x-3 gap-y-2 type-caption text-(--danger)">
          {problem}
          <Button size="sm" className={ON_GREY} isLoading={isFetching} onClick={() => void load()}>
            {t('audio.retry')}
          </Button>
        </p>
      )}
    </div>
  );
};

export default AudioPlayer;
