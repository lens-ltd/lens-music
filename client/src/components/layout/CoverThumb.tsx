import { LuDisc3 } from 'react-icons/lu';
import { cn } from '@/lib/utils';

interface CoverThumbProps {
  url?: string | null;
  /** Tailwind size class; 32px by default. */
  className?: string;
}

/** A release cover at thumbnail size, or a neutral tile when there is none. */
const CoverThumb = ({ url, className }: CoverThumbProps) =>
  url ? (
    <img
      src={url}
      alt=""
      loading="lazy"
      className={cn('size-8 shrink-0 rounded-md object-cover', className)}
    />
  ) : (
    <span
      aria-hidden="true"
      className={cn(
        'grid size-8 shrink-0 place-items-center rounded-md bg-(--surface) text-(--muted)',
        className,
      )}
    >
      <LuDisc3 className="size-4" />
    </span>
  );

export default CoverThumb;
