import Modal from '@/components/modals/Modal';
import { setLyricsGuideLinesModal } from '@/state/features/lyricSlice';
import { AppDispatch, RootState } from '@/state/store';
import { useDispatch, useSelector } from 'react-redux';
import ReactMarkdown from 'react-markdown';
import { lyricsGuidelines } from '@/constants/lyrics.constants';
import remarkGfm from 'remark-gfm';
import rehypeRaw from 'rehype-raw';
import { useI18n } from '@/i18n/i18n';

const LyricsGuidelines = () => {
  const { t } = useI18n();
  // STATE VARIABLES
  const dispatch: AppDispatch = useDispatch();
  const { lyricsGuideLinesModal } = useSelector(
    (state: RootState) => state.lyric
  );

  return (
    <Modal
      isOpen={lyricsGuideLinesModal}
      onClose={() => dispatch(setLyricsGuideLinesModal(false))}
      heading={t('pages.lyrics.guidelines')}
      className="max-w-[720px]"
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeRaw]}
        components={{
          h2: ({ children }) => (
            <h2 className="mb-2 mt-5 pb-1 type-body text-(--ink) first:mt-0">
              {children}
            </h2>
          ),
          h3: ({ children }) => (
            <h3 className="mb-1 mt-4 type-body text-(--ink)">
              {children}
            </h3>
          ),
          p: ({ children }) => (
            <p className="mb-2 type-body leading-relaxed text-(--muted)">
              {children}
            </p>
          ),
          ul: ({ children }) => (
            <ul className="mb-3 mt-1 list-disc space-y-1 pl-4">
              {children}
            </ul>
          ),
          li: ({ children }) => (
            <li className="type-body leading-relaxed text-(--muted)">
              {children}
            </li>
          ),
        }}
      >
        {lyricsGuidelines}
      </ReactMarkdown>
    </Modal>
  );
};

export default LyricsGuidelines;
