import CoverThumb from '@/components/layout/CoverThumb';
import Modal from '@/components/modals/Modal';
import ExternalLink from '@/components/ui/ExternalLink';
import { useI18n } from '@/i18n/i18n';
import { Release } from '@/types/models/release.types';
import { useState } from 'react';

/** The cover, which opens large so small text and edges can be checked. */
const ReviewCover = ({ release }: { release: Release }) => {
  const { t } = useI18n();
  const [isOpen, setIsOpen] = useState(false);
  const url = release.coverArtUrl;
  if (!url) return <CoverThumb className="size-20" />;

  return (
    <>
      <button
        type="button"
        className="shrink-0 cursor-zoom-in rounded-md focus-visible:shadow-(--ring-signal) focus-visible:outline-hidden"
        aria-label={t('pages.review.cover.open')}
        onClick={() => setIsOpen(true)}
      >
        <CoverThumb url={url} className="size-20" />
      </button>
      <Modal
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        heading={t('pages.review.cover.title')}
        className="sm:max-w-[880px]"
      >
        <figure className="flex w-full flex-col gap-3">
          <img
            src={url}
            alt={t('pages.review.cover.alt', { title: release.title })}
            className="max-h-[70vh] w-full rounded-md object-contain"
          />
          <figcaption className="flex flex-wrap items-center justify-between gap-2 type-caption text-(--muted)">
            <span>
              {release.coverArtWidth && release.coverArtHeight
                ? t('pages.review.cover.size', {
                    width: release.coverArtWidth,
                    height: release.coverArtHeight,
                  })
                : ''}
            </span>
            <ExternalLink href={url}>{t('pages.review.cover.original')}</ExternalLink>
          </figcaption>
        </figure>
      </Modal>
    </>
  );
};

export default ReviewCover;
