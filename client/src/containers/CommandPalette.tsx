import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Icon } from '@/components/ui/icon';
import {
  getQuickCreateForUser,
  getSidebarGroupsForUser,
  QuickCreateEntry,
} from '@/constants/sidebar.constants';
import { useI18n } from '@/i18n/i18n';
import { usePermissions } from '@/hooks/auth/usePermissions';
import PaletteRecords from './PaletteRecords';
import { useWorkspace } from '@/hooks/workspaces/useWorkspace';

interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreate: (entry: QuickCreateEntry) => void;
}

/** Search over the pages and create actions this user may reach. */
const CommandPalette = ({ open, onOpenChange, onCreate }: CommandPaletteProps) => {
  const { t } = useI18n();
  const navigate = useNavigate();
  const permissions = usePermissions();
  const { isLabel, isOwner } = useWorkspace();
  const pages = useMemo(
    () => getSidebarGroupsForUser(permissions, { isLabel, isOwner }).flatMap((group) => group.items),
    [permissions, isLabel, isOwner],
  );
  const createEntries = useMemo(
    () => getQuickCreateForUser(permissions),
    [permissions],
  );

  const [typed, setTyped] = useState('');
  const [search, setSearch] = useState('');
  // The API is asked once typing stops; pages and actions filter at once.
  useEffect(() => {
    const timeout = setTimeout(() => setSearch(typed.trim()), 250);
    return () => clearTimeout(timeout);
  }, [typed]);
  useEffect(() => {
    if (!open) setTyped('');
  }, [open]);

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <DialogTitle className="sr-only">{t('nav.search')}</DialogTitle>
      <DialogDescription className="sr-only">
        {t('palette.description')}
      </DialogDescription>
      <CommandInput
        placeholder={t('palette.placeholder')}
        value={typed}
        onValueChange={setTyped}
      />
      <CommandList>
        <CommandEmpty>{t('palette.empty')}</CommandEmpty>
        <CommandGroup heading={t('palette.goTo')}>
          {pages.map((page) => (
            <CommandItem
              key={page.path}
              value={t(page.labelKey)}
              onSelect={() => {
                onOpenChange(false);
                navigate(page.path);
              }}
            >
              <Icon icon={page.icon} className="text-(--muted)" />
              {t(page.labelKey)}
            </CommandItem>
          ))}
        </CommandGroup>
        {open && search.length >= 2 && (
          <PaletteRecords
            search={search}
            onSelect={(to) => {
              onOpenChange(false);
              navigate(to);
            }}
          />
        )}
        {createEntries.length > 0 && (
          <CommandGroup heading={t('palette.create')}>
            {createEntries.map((entry) => (
              <CommandItem
                key={entry.labelKey}
                value={t(entry.labelKey)}
                onSelect={() => {
                  onOpenChange(false);
                  onCreate(entry);
                }}
              >
                <Icon icon={entry.icon} className="text-(--muted)" />
                {t(entry.labelKey)}
              </CommandItem>
            ))}
          </CommandGroup>
        )}
      </CommandList>
    </CommandDialog>
  );
};

export default CommandPalette;
