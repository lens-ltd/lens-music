import SectionCard from '@/components/layout/SectionCard';
import { Checkbox } from '@/components/ui/checkbox';
import { useI18n } from '@/i18n/i18n';

interface ReviewChecklistSectionProps {
  items: string[];
  checked: string[];
  onChange: (checked: string[]) => void;
  disabled: boolean;
}

/** What the reviewer confirms by hand. Approve stays off until all of it is ticked. */
const ReviewChecklistSection = ({ items, checked, onChange, disabled }: ReviewChecklistSectionProps) => {
  const { t } = useI18n();
  return (
    <SectionCard
      title={t('pages.review.checklist.title')}
      description={t('pages.review.checklist.description')}
    >
      <ul className="flex flex-col gap-3">
        {items.map((item) => (
          <li key={item}>
            <label className="flex cursor-pointer items-start gap-3">
              <Checkbox
                className="mt-1"
                checked={checked.includes(item)}
                disabled={disabled}
                onCheckedChange={(value) =>
                  onChange(value === true ? [...checked, item] : checked.filter((other) => other !== item))
                }
              />
              <span className="type-body text-(--ink)">{t(`pages.review.checklist.${item}`)}</span>
            </label>
          </li>
        ))}
      </ul>
    </SectionCard>
  );
};

export default ReviewChecklistSection;
