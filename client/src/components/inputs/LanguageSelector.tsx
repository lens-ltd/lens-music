import { LuCheck, LuChevronDown, LuGlobe } from 'react-icons/lu';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { useI18n, type Language } from '@/i18n/i18n';

const options: Array<{
  code: Language;
  nativeName: string;
  labelKey: string;
}> = [
  { code: 'en', nativeName: 'English', labelKey: 'language.english' },
  { code: 'fr', nativeName: 'Français', labelKey: 'language.french' },
];

interface LanguageSelectorProps {
  className?: string;
  compact?: boolean;
}

export default function LanguageSelector({
  className,
  compact = false,
}: LanguageSelectorProps) {
  const { language, setLanguage, t } = useI18n();

  return (
    <Dialog>
      <DialogTrigger asChild>
        <button
          type="button"
          className={cn(
            'inline-flex h-(--control-md) min-w-11 items-center justify-center gap-2 rounded-(--radius-control) border border-(--line) bg-(--paper) px-3 text-sm text-(--ink) transition-colors duration-(--dur-state) hover:border-(--line-hover) hover:bg-(--surface)',
            className,
          )}
          aria-label={`${t('language.label')}: ${t(`language.${language === 'fr' ? 'french' : 'english'}`)}`}
        >
          <LuGlobe className="size-4 shrink-0 text-(--muted)" aria-hidden="true" />
          {!compact && <span className="hidden sm:inline">{t('language.label')}</span>}
          <span className="font-medium tracking-wide">{language.toUpperCase()}</span>
          {!compact && <LuChevronDown className="size-4 shrink-0 text-(--muted)" aria-hidden="true" />}
        </button>
      </DialogTrigger>

      <DialogContent className="max-w-[420px]">
        <DialogHeader>
          <DialogTitle>{t('language.label')}</DialogTitle>
          <DialogDescription>{t('language.description')}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-2" role="listbox" aria-label={t('language.label')}>
          {options.map(({ code, nativeName, labelKey }) => {
            const active = language === code;
            return (
              <DialogClose asChild key={code}>
                <button
                  type="button"
                  role="option"
                  aria-selected={active}
                  onClick={() => setLanguage(code)}
                  className={cn(
                    'flex w-full items-center justify-between gap-3 rounded-(--radius-control) border px-4 py-3 text-left transition-colors duration-(--dur-state)',
                    active
                      ? 'border-(--signal) bg-(--signal) text-white'
                      : 'border-(--line) bg-(--paper) text-(--ink) hover:border-(--line-hover) hover:bg-(--surface)',
                  )}
                >
                  <span>
                    <span className="block text-sm font-medium">{t(labelKey)}</span>
                    <span className={cn('mt-0.5 block text-xs', active ? 'text-white/80' : 'text-(--muted)')}>
                      {nativeName}
                    </span>
                  </span>
                  {active ? (
                    <LuCheck className="size-4" aria-hidden="true" />
                  ) : (
                    <span className="text-xs text-(--muted)">{code.toUpperCase()}</span>
                  )}
                </button>
              </DialogClose>
            );
          })}
        </div>
      </DialogContent>
    </Dialog>
  );
}

