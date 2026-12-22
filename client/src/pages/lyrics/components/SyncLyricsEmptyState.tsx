import Button from "@/components/inputs/Button";
import SectionCard from "@/components/layout/SectionCard";

type SyncLyricsEmptyStateProps = {
  /** One sentence saying what is missing. */
  description: string;
  actionLabel: string;
  onAction?: () => void;
  actionRoute?: string;
};

const SyncLyricsEmptyState = ({
  description,
  actionLabel,
  onAction,
  actionRoute,
}: SyncLyricsEmptyStateProps) => {
  return (
    <SectionCard>
      <div className="flex flex-col items-center gap-4 py-10 text-center">
        <p className="max-w-[52ch] type-body text-(--muted)">{description}</p>
        <Button
          route={actionRoute}
          onClick={
            onAction
              ? (event) => {
                  event.preventDefault();
                  onAction();
                }
              : undefined
          }
        >
          {actionLabel}
        </Button>
      </div>
    </SectionCard>
  );
};

export default SyncLyricsEmptyState;
