import Button from "@/components/inputs/Button";
import { BackButton, PageFooter } from "@/components/layout/PageFooter";
import { useI18n } from "@/i18n/i18n";

type SyncLyricsFooterProps = {
  isBusy: boolean;
  /** Without anything to save the page has no primary action. */
  canSave: boolean;
  onBack: () => void;
  onSave: () => void;
};

const SyncLyricsFooter = ({
  isBusy,
  canSave,
  onBack,
  onSave,
}: SyncLyricsFooterProps) => {
  const { t } = useI18n();
  return (
    <PageFooter
      back={
        <BackButton
          size="lg"
          onClick={(event) => {
            event.preventDefault();
            onBack();
          }}
        >
          {t("action.back")}
        </BackButton>
      }
      actions={
        canSave ? (
          <Button
            primary
            onClick={(event) => {
              event.preventDefault();
              onSave();
            }}
            isLoading={isBusy}
          >
            {t("pages.lyrics.sync.save")}
          </Button>
        ) : undefined
      }
    />
  );
};

export default SyncLyricsFooter;
